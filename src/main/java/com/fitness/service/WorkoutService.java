package com.fitness.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.common.ConflictException;
import com.fitness.dto.*;
import com.fitness.entity.*;
import com.fitness.mapper.*;
import java.math.BigDecimal;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import java.util.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Server timestamps and a per-member request key make a workout a verifiable unit of statistics. */
@Service
public class WorkoutService {
    private final AuthService auth;
    private final UserMapper users;
    private final PlanMapper plans;
    private final PlanDetailMapper details;
    private final WorkoutMapper sessions;
    private final RecordMapper records;
    private final ObjectMapper json;
    public WorkoutService(AuthService auth, UserMapper users, PlanMapper plans, PlanDetailMapper details,
            WorkoutMapper sessions, RecordMapper records, ObjectMapper json) {
        this.auth=auth; this.users=users; this.plans=plans; this.details=details;
        this.sessions=sessions; this.records=records; this.json=json;
    }

    @Transactional
    public WorkoutSessionEntity start(Long planId, String requestId) {
        if (planId==null || requestId==null || !requestId.matches("[A-Za-z0-9_-]{8,64}"))
            throw new IllegalArgumentException("计划ID和8至64位训练请求标识不能为空");
        long member=auth.currentUserId();
        users.lockUser(member); // Same member-first locking order as plan acceptance.
        var plan=plans.selectById(planId);
        if (plan==null || !plan.getUserId().equals(member) || Boolean.TRUE.equals(plan.getIsFrozen()))
            throw new AccessDeniedException("只能开始自己的非冻结计划");
        var previous=sessions.selectOne(Wrappers.<WorkoutSessionEntity>query().eq("user_id",member).eq("request_id",requestId));
        if (previous!=null) {
            if (!planId.equals(previous.getPlanId())) throw new ConflictException("训练标识已用于其他计划");
            return previous;
        }
        var actions=details.selectActionDetailsByPlanId(planId);
        if (actions.isEmpty()) throw new IllegalArgumentException("空计划不能开始训练");
        var session=new WorkoutSessionEntity();
        session.setUserId(member); session.setPlanId(planId); session.setRequestId(requestId);
        session.setStartedAt(LocalDateTime.now()); session.setStatus("IN_PROGRESS");
        session.setVersion(0);session.setRecordFormat("SUMMARY");session.setPlannedSets(actions.stream().mapToInt(PlanActionDetailResponse::sets).sum());session.setCompletedSets(0);
        try { session.setPlanSnapshot(json.writeValueAsString(PlanDetailResponse.from(plan,actions))); }
        catch (JsonProcessingException ex) { throw new IllegalStateException("训练快照保存失败",ex); }
        sessions.insert(session);
        return session;
    }

    private List<PlanActionDetailResponse> plannedActions(WorkoutSessionEntity session) {
        if (session.getPlanSnapshot()==null) return details.selectActionDetailsByPlanId(session.getPlanId());
        try { return json.readValue(session.getPlanSnapshot(),PlanDetailResponse.class).actions(); }
        catch (JsonProcessingException ex) { throw new IllegalStateException("训练快照读取失败",ex); }
    }

    @Transactional
    public WorkoutSessionEntity complete(WorkoutCompleteRequest request) {
        if (request==null || request.sessionId()==null) throw new IllegalArgumentException("训练场次不能为空");
        var input=request.records();
        if (input==null || input.isEmpty() || input.size()>30) throw new IllegalArgumentException("请提交1至30个动作");
        var actionIds=new HashSet<Long>();
        for (var r:input) {
            if (r==null || r.actionId()==null || !actionIds.add(r.actionId()) || r.weight()==null
                    || r.weight().signum()<0 || r.weight().compareTo(new BigDecimal("99999.99"))>0 || r.weight().scale()>2
                    || r.sets()==null || r.sets()<1 || r.sets()>99 || r.reps()==null || r.reps()<1 || r.reps()>99)
                throw new IllegalArgumentException("动作不可重复，重量最多两位小数，组次须为1至99");
        }
        long member=auth.currentUserId(); users.lockUser(member);
        var session=sessions.lockSession(request.sessionId());
        if (session==null || !session.getUserId().equals(member)) throw new AccessDeniedException("不能操作其他会员的场次");
        if ("COMPLETED".equals(session.getStatus())) {
            // A lost HTTP response can be retried, but different data must not silently overwrite a completed workout.
            var saved=records.selectList(Wrappers.<RecordEntity>query().eq("session_id",session.getId()));
            boolean same=saved.size()==input.size() && saved.stream().allMatch(s->input.stream().anyMatch(r->
                    s.getActionId().equals(r.actionId()) && s.getWeight().compareTo(r.weight())==0
                    && s.getReps().equals(r.reps()) && s.getSets().equals(r.sets())));
            if (!same) throw new ConflictException("此场次已经完成，不能修改已保存记录");
            return session;
        }
        if (!"IN_PROGRESS".equals(session.getStatus())) throw new ConflictException("此训练不能完成");
        if("SET".equals(session.getRecordFormat())) throw new ConflictException("逐组训练请使用逐组保存接口");
        var planned=plannedActions(session).stream().map(PlanActionDetailResponse::actionId).toList();
        if (planned.size()!=actionIds.size() || !actionIds.containsAll(planned)) throw new IllegalArgumentException("请完整提交本计划的动作");
        var now=LocalDateTime.now();
        var rows=input.stream().map(r->{
            var row=new RecordEntity(); row.setUserId(member); row.setSessionId(session.getId()); row.setActionId(r.actionId());
            row.setWeight(r.weight()); row.setSets(r.sets()); row.setReps(r.reps()); row.setTrainDate(now.toLocalDate());
            return row;
        }).toList();
        if (records.insertBatch(rows)!=rows.size()) throw new IllegalStateException("场次记录写入不完整");
        session.setStatus("COMPLETED"); session.setCompletedAt(now);session.setCompletionType("FULL");session.setCompletedSets(input.stream().mapToInt(RecordEntryRequest::sets).sum()); sessions.updateById(session);
        return session;
    }
}
