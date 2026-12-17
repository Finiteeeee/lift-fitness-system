package com.fitness.service;
import com.fitness.dto.ActionPerformance;
import com.fitness.dto.ActionPerformance.Option;
import com.fitness.mapper.PerformanceMapper;
import com.fitness.mapper.CoachMemberMapper;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.AccessDeniedException;
@Service
@Transactional(readOnly=true)
public class PerformanceService {
    private final AuthService auth;
    private final PerformanceMapper mapper;
    private final CoachMemberMapper bindings;
    public PerformanceService(AuthService auth,PerformanceMapper mapper,CoachMemberMapper bindings) {
        this.auth=auth;this.mapper=mapper;this.bindings=bindings;
    }
    private Long member(Long id) {
        var caller=auth.currentUser();
        if(id==null && "MEMBER".equals(caller.getRole()))return caller.getId();
        if(id!=null && "COACH".equals(caller.getRole()) && bindings.countActiveBinding(caller.getId(),id,caller.getGymId())>0)return id;
        throw new AccessDeniedException("无权查看该会员训练成绩");
    }
    public List<Option> options(Long id) {
        // Prefer real set records on entry; retain older summary options as an explicit fallback.
        return mapper.options(member(id)).stream()
                .sorted(java.util.Comparator.comparingInt(o -> "SUMMARY".equals(o.mode()) ? 1 : 0)).toList();
    }
    public ActionPerformance detail(Long id,Long action,String mode) {
        Long owner=member(id);
        if(action==null || action<=0 || !Set.of("WEIGHT_REPS","SUMMARY","REPS_ONLY","DURATION").contains(mode))
            throw new IllegalArgumentException("动作或记录方式无效");
        var history=mapper.history(owner,action,mode);
        return new ActionPerformance(history.isEmpty()?null:history.get(0),history.size()<2?null:history.get(1),mapper.best(owner,action,mode),history);
    }
}
