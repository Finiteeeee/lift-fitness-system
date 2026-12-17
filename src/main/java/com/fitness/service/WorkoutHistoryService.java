package com.fitness.service;
import com.fitness.dto.*;
import com.fitness.mapper.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Completed sessions are the only history unit; unlinked legacy rows are never invented into sessions. */
@Service
@Transactional(readOnly = true)
public class WorkoutHistoryService {
    private final AuthService auth;
    private final CoachMemberMapper bindings;
    private final WorkoutHistoryMapper history;
    private final ObjectMapper json;
    private final WorkoutSetMapper sets;
    public WorkoutHistoryService(AuthService auth, CoachMemberMapper bindings, WorkoutHistoryMapper history, ObjectMapper json, WorkoutSetMapper sets) {
        this.auth=auth; this.bindings=bindings; this.history=history; this.json=json;this.sets=sets;
    }
    public WorkoutHistoryPage mine(int page,int pageSize) { return list(auth.currentUserId(),page,pageSize); }
    public WorkoutDetailResponse myDetail(Long sessionId) { return detail(auth.currentUserId(),sessionId); }
    public WorkoutHistoryPage member(Long memberId,int page,int pageSize) {
        checkBinding(memberId); return list(memberId,page,pageSize);
    }
    public WorkoutDetailResponse memberDetail(Long memberId,Long sessionId) {
        checkBinding(memberId); return detail(memberId,sessionId);
    }
    private void checkBinding(Long memberId) {
        var coach=auth.currentUser();
        if (memberId==null || memberId<=0 || bindings.countActiveBinding(coach.getId(),memberId,coach.getGymId())==0)
            throw new AccessDeniedException("会员不属于当前教练");
    }
    private WorkoutHistoryPage list(Long member,int page,int size) {
        if (page<1 || page>100000 || size<1 || size>50) throw new IllegalArgumentException("页码须为1至100000，每页1至50条");
        return new WorkoutHistoryPage(history.history(member,(page-1)*size,size),history.count(member),page,size);
    }
    private WorkoutDetailResponse detail(Long member,Long sessionId) {
        if (sessionId==null || sessionId<=0) throw new IllegalArgumentException("训练场次无效");
        var summary=history.summary(member,sessionId);
        if (summary==null) throw new AccessDeniedException("无法查看该训练场次");
        if("SET".equals(summary.recordFormat())) {
            final PlanDetailResponse plan;
            try{plan=json.readValue(history.snapshot(member,sessionId),PlanDetailResponse.class);}
            catch(JsonProcessingException e){throw new IllegalStateException("训练快照读取失败",e);}
            var rows=sets.forSession(sessionId).stream().filter(r->Boolean.TRUE.equals(r.getCompleted())).toList();
            var actual=new ArrayList<WorkoutRecordResponse>();
            for(var a:plan.actions()) {
                var group=rows.stream().filter(r->r.getActionId().equals(a.actionId())).toList();
                if(group.isEmpty())continue;
                var volume=group.stream().map(r->"WEIGHT_REPS".equals(r.getRecordMode())?r.getWeight().multiply(java.math.BigDecimal.valueOf(r.getReps())):java.math.BigDecimal.ZERO).reduce(java.math.BigDecimal.ZERO,java.math.BigDecimal::add);
                actual.add(new WorkoutRecordResponse(a.actionId(),a.actionName(),a.targetMuscle(),a.equipment(),null,null,group.size(),volume,a.sets(),a.reps(),group));
            }
            return new WorkoutDetailResponse(summary,actual);
        }
        var records=history.records(member,sessionId);
        String snapshot=history.snapshot(member,sessionId);
        if (snapshot!=null) {
            // Iterate the start-time snapshot to retain original exercise order and prescription.
            // Actual load/reps/sets and capacity always come from saved record rows.
            final PlanDetailResponse plan;
            try { plan=json.readValue(snapshot,PlanDetailResponse.class); }
            catch (JsonProcessingException ex) { throw new IllegalStateException("训练快照读取失败",ex); }
            var actual=new HashMap<Long,WorkoutRecordResponse>();
            records.forEach(record->actual.put(record.actionId(),record));
            var ordered=new ArrayList<WorkoutRecordResponse>();
            for (var action:plan.actions()) {
                var record=actual.remove(action.actionId());
                if (record!=null) ordered.add(new WorkoutRecordResponse(record.actionId(),action.actionName(),action.targetMuscle(),action.equipment(),
                    record.weight(),record.reps(),record.sets(),record.volume(),action.sets(),action.reps()));
            }
            // Preserve every saved row even for an old or externally amended snapshot.
            records.stream().filter(record->actual.containsKey(record.actionId())).forEach(ordered::add);
            records=ordered;
        }
        return new WorkoutDetailResponse(summary,records);
    }
}
