package com.fitness.service;
import com.fitness.dto.RecommendationResponse;
import com.fitness.dto.TrainingProfile;
import com.fitness.entity.RecommendationEntity;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fitness.mapper.*;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RecommendService {
    private final AuthService auth;
    private final UserMapper users;
    private final ActionMapper actions;
    private final CoachMemberMapper bindings;
    private final RecommendationMapper history;
    private final ObjectMapper json;
    private final RecommendationEngine engine=new RecommendationEngine();
    public RecommendService(AuthService auth,UserMapper users,ActionMapper actions,CoachMemberMapper bindings,RecommendationMapper history,ObjectMapper json) {
        this.auth=auth;this.users=users;this.actions=actions;this.bindings=bindings;this.history=history;this.json=json;
    }
    @Transactional
    public RecommendationResponse recommend(Long memberId) {
        var caller=auth.currentUser();
        long target=memberId==null?caller.getId():memberId;
        if("COACH".equals(caller.getRole())) {
            users.lockUser(target); users.lockUser(caller.getId());
            if(bindings.lockActiveBinding(caller.getId(),target,caller.getGymId())==null) throw new AccessDeniedException("只能为名下会员生成建议");
        } else if(!"MEMBER".equals(caller.getRole()) || target!=caller.getId()) throw new AccessDeniedException("不能读取其他会员画像");
        else users.lockUser(target);
        var user=users.selectLockedUser(target);
        var today=LocalDate.now(java.time.ZoneId.of("Asia/Shanghai"));
        var last=new HashMap<String,LocalDate>();
        for(var row:history.recentMuscles(target)) for(String group:RecommendationEngine.muscles(row.targetMuscle()))
            last.merge(group,row.lastDate(),(a,b)->a.isAfter(b)?a:b);
        var catalog=actions.selectList(null);
        var result=engine.recommend(user,catalog,last,today);
        var audit=new RecommendationEntity();audit.setGymId(user.getGymId());audit.setMemberId(target);
        audit.setRequestedBy(caller.getId());audit.setRuleVersion(result.ruleVersion());audit.setCreateTime(java.time.LocalDateTime.now());
        try {
            // Explicit allowlist: never serialize UserEntity, which contains the password hash and credential version.
            var profile=new TrainingProfile(user.getGoal(),user.getFitnessLevel(),user.getWeeklyTrainingDays(),user.getAvailableEquipment(),user.getTrainingLimitations());
            audit.setInputSnapshot(json.writeValueAsString(Map.of("profile",profile,"lastTrained",last,"date",today,"status",user.getStatus(),"actions",catalog)));
            audit.setResultSnapshot(json.writeValueAsString(result));
        } catch(com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException("推荐快照保存失败",e); }
        history.insert(audit);
        return new RecommendationResponse(result.ruleVersion(),result.planName(),result.reasons(),result.warnings(),result.actions(),audit.getId());
    }
}
