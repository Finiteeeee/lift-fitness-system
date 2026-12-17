package com.fitness.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.common.ConflictException;
import com.fitness.dto.*;
import com.fitness.entity.*;
import com.fitness.mapper.*;
import java.time.LocalDateTime;
import java.util.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PushService {
    private final AuthService auth;
    private final UserMapper users;
    private final PlanMapper plans;
    private final PlanDetailMapper details;
    private final ActionMapper actions;
    private final PushMapper pushes;
    private final CoachMemberMapper bindings;
    private final RecommendationMapper recommendations;
    public PushService(AuthService auth, UserMapper users, PlanMapper plans, PlanDetailMapper details,
            ActionMapper actions, PushMapper pushes, CoachMemberMapper bindings, RecommendationMapper recommendations) {
        this.auth=auth; this.users=users; this.plans=plans; this.details=details;
        this.actions=actions; this.pushes=pushes; this.bindings=bindings;
        this.recommendations=recommendations;
    }

    @Transactional
    public PushResponse send(PushPlanRequest request) {
        if (request == null || request.memberId() == null || request.memberId() <= 0
                || request.planName() == null || request.planName().isBlank() || request.planName().trim().length() > 100
                || request.coachNote() != null && request.coachNote().length() > 1000) {
            throw new IllegalArgumentException("请填写会员、100字以内的计划名称和1000字以内备注");
        }
        long coachId=auth.currentUserId();
        lockPeople(coachId,request.memberId());
        checkBinding(coachId,request.memberId());
        validateActions(request.actions());
        if(request.recommendationId()!=null) {
            var run=recommendations.selectById(request.recommendationId());
            if(run==null || !run.getMemberId().equals(request.memberId()) || !run.getRequestedBy().equals(coachId)
                    || !run.getGymId().equals(users.selectById(coachId).getGymId()))
                throw new AccessDeniedException("不能引用其他会员或教练的推荐记录");
        }
        var snapshot = new PlanEntity();
        snapshot.setUserId(coachId); snapshot.setCreatorId(coachId); snapshot.setSource("COACH");
        snapshot.setPlanName(request.planName().trim()); snapshot.setCreateTime(LocalDateTime.now()); snapshot.setIsFrozen(true);
        snapshot.setRecommendationId(request.recommendationId());
        plans.insert(snapshot);
        writeActions(snapshot.getId(),request.actions());
        var push=new PlanPushEntity();
        push.setGymId(users.selectById(coachId).getGymId()); push.setCoachId(coachId); push.setMemberId(request.memberId());
        push.setSnapshotPlanId(snapshot.getId()); push.setStatus("PENDING");
        push.setCoachNote(request.coachNote()==null ? "" : request.coachNote().trim()); push.setSentAt(LocalDateTime.now());
        pushes.insert(push);
        return view(push,true);
    }

    @Transactional
    public PushResponse accept(Long id) {
        var push=lockOwnedPush(id);
        if ("ACCEPTED".equals(push.getStatus())) return view(push,true);
        requirePending(push);
        checkBinding(push.getCoachId(),push.getMemberId());
        var snapshot=plans.selectById(push.getSnapshotPlanId());
        var copy=new PlanEntity();
        copy.setUserId(push.getMemberId()); copy.setCreatorId(push.getCoachId()); copy.setSource("COACH");
        copy.setOriginPlanId(snapshot.getId()); copy.setIsFrozen(false); copy.setPlanName(snapshot.getPlanName());
        copy.setRecommendationId(snapshot.getRecommendationId());
        copy.setCreateTime(LocalDateTime.now()); plans.insert(copy);
        var entries=details.selectActionDetailsByPlanId(snapshot.getId()).stream()
                .map(a -> new PlanActionRequest(a.actionId(),a.sets(),a.reps(),a.sortOrder())).toList();
        writeActions(copy.getId(),entries);
        users.update(null,Wrappers.<UserEntity>update().eq("id",push.getMemberId()).set("active_plan_id",copy.getId()));
        push.setAcceptedPlanId(copy.getId()); respond(push,"ACCEPTED");
        return view(push,true);
    }

    @Transactional
    public PushResponse reject(Long id,String reason) {
        if(reason!=null && reason.length()>500) throw new IllegalArgumentException("拒绝原因最多500字");
        var push=lockOwnedPush(id);
        if("REJECTED".equals(push.getStatus())) return view(push,true);
        requirePending(push);
        push.setRejectReason(reason==null ? "" : reason.trim()); respond(push,"REJECTED");
        return view(push,true);
    }
    private PlanPushEntity lockOwnedPush(Long id) {
        var first=ownedPush(id);
        // Same member-first order as binding changes; lock the push after the user rows.
        lockPeople(first.getCoachId(),first.getMemberId());
        return pushes.lockPush(id);
    }
    private void respond(PlanPushEntity push,String status) {
        push.setStatus(status); push.setRespondedAt(LocalDateTime.now());
        if(push.getReadAt()==null) push.setReadAt(LocalDateTime.now());
        pushes.updateById(push);
    }
    private void requirePending(PlanPushEntity push) {
        if(!"PENDING".equals(push.getStatus()) || push.getExpiresAt()!=null && !push.getExpiresAt().isAfter(LocalDateTime.now()))
            throw new ConflictException("此计划已处理、撤回或过期，请刷新收件箱");
    }
    private void lockPeople(Long coach,Long member) {
        users.selectLockedUser(member); users.selectLockedUser(coach);
    }
    private void checkBinding(Long coachId,Long memberId) {
        // Locking reads also avoid a stale repeatable-read snapshot after a concurrent role/status change.
        var coach=users.selectLockedUser(coachId); var member=users.selectLockedUser(memberId);
        if(coach==null || member==null || !"COACH".equals(coach.getRole()) || !"MEMBER".equals(member.getRole())
                || !Integer.valueOf(1).equals(coach.getStatus()) || !Integer.valueOf(1).equals(member.getStatus())
                || !coach.getGymId().equals(member.getGymId())
                || bindings.lockActiveBinding(coachId,memberId,coach.getGymId())==null)
            throw new AccessDeniedException("当前教练绑定或账号状态已失效");
    }
    private PlanPushEntity ownedPush(Long id) {
        if(id==null || id<=0) throw new IllegalArgumentException("无效推送ID");
        var push=pushes.selectById(id);
        if(push==null || !push.getMemberId().equals(auth.currentUserId())) throw new AccessDeniedException("不能读取其他会员的推送");
        return push;
    }
    public PushResponse detail(Long id) { return view(ownedPush(id),true); }
    public void read(Long id) { ownedPush(id); pushes.markRead(id,auth.currentUserId()); }
    public long unreadCount() {
        long member=auth.currentUserId(); pushes.expireMemberPushes(member);
        return pushes.selectCount(Wrappers.<PlanPushEntity>query().eq("member_id",member).eq("status","PENDING").isNull("read_at"));
    }
    public PushPageResponse list(int page,boolean coachHistory) {
        if(page<1 || page>10000) throw new IllegalArgumentException("无效页码");
        var person=auth.currentUser();
        if(!coachHistory) pushes.expireMemberPushes(person.getId());
        var query=Wrappers.<PlanPushEntity>query().eq(coachHistory ? "coach_id" : "member_id",person.getId()).eq("gym_id",person.getGymId());
        long total=pushes.selectCount(query);
        var items=pushes.selectList(query.orderByDesc("sent_at","id").last("LIMIT 20 OFFSET "+((page-1)*20))).stream().map(p->view(p,false)).toList();
        return new PushPageResponse(items,total,coachHistory ? 0 : unreadCount(),page,20);
    }
    public PushResponse view(PlanPushEntity push,boolean includeActions) {
        var plan=plans.selectById(push.getSnapshotPlanId());
        var coach=users.selectById(push.getCoachId()); var member=users.selectById(push.getMemberId());
        String status="PENDING".equals(push.getStatus()) && push.getExpiresAt()!=null && !push.getExpiresAt().isAfter(LocalDateTime.now()) ? "EXPIRED" : push.getStatus();
        return new PushResponse(push.getId(),push.getMemberId(),member.getUsername(),coach.getUsername(),push.getSnapshotPlanId(),plan.getPlanName(),
                status,push.getCoachNote(),push.getRejectReason(),push.getAcceptedPlanId(),push.getSentAt(),push.getReadAt(),push.getRespondedAt(),
                push.getExpiresAt(),includeActions ? details.selectActionDetailsByPlanId(plan.getId()) : List.of());
    }
    private void validateActions(List<PlanActionRequest> entries) {
        if(entries==null || entries.isEmpty() || entries.size()>30) throw new IllegalArgumentException("请选择1到30个动作");
        var ids=new HashSet<Long>();
        for(var a:entries) {
            if(a==null || a.actionId()==null || a.sets()==null || a.sets()<1 || a.sets()>99 || a.reps()==null || a.reps()<1 || a.reps()>99
                    || a.sortOrder()==null || a.sortOrder()<0 || !ids.add(a.actionId())) throw new IllegalArgumentException("动作不能重复，组次须为1到99");
        }
        if(actions.selectCount(Wrappers.<ActionEntity>query().in("id",ids))!=ids.size()) throw new IllegalArgumentException("动作不存在");
    }
    private void writeActions(Long planId,List<PlanActionRequest> entries) {
        var rows=entries.stream().map(a->{var row=new PlanDetailEntity(); row.setPlanId(planId); row.setActionId(a.actionId());
            row.setSets(a.sets()); row.setReps(a.reps()); row.setSortOrder(a.sortOrder()); return row;}).toList();
        if(details.insertBatch(rows)!=rows.size()) throw new IllegalStateException("计划详情写入不完整");
    }
}
