package com.fitness.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.dto.PlanDetailResponse;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.UserMapper;
import com.fitness.mapper.PlanMapper;
import com.fitness.mapper.PlanDetailMapper;
import com.fitness.mapper.ActionMapper;
import com.fitness.entity.PlanDetailEntity;
import com.fitness.dto.PlanAddActionRequest;
import com.fitness.common.ConflictException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CurrentPlanService {
    private final AuthService auth;
    private final PlanService plans;
    private final UserMapper users;
    private final PlanMapper planMapper;
    private final PlanDetailMapper details;
    private final ActionMapper actions;
    public CurrentPlanService(AuthService auth, PlanService plans, UserMapper users,PlanMapper planMapper,PlanDetailMapper details,ActionMapper actions) {
        this.auth = auth; this.plans = plans; this.users = users;
        this.planMapper=planMapper;this.details=details;this.actions=actions;
    }
    public PlanDetailResponse current() {
        Long id = auth.currentUser().getActivePlanId();
        return id == null ? null : ownedPlan(id);
    }
    @Transactional
    public void select(Long id) {
        users.lockUser(auth.currentUserId());
        ownedPlan(id);
        users.update(null, Wrappers.<UserEntity>update().eq("id", auth.currentUserId()).set("active_plan_id", id));
    }
    public record AddResult(Long planId,boolean added) {}
    @Transactional
    public AddResult addAction(PlanAddActionRequest request) {
        if(request==null || request.expectedPlanId()==null || request.expectedPlanId()<=0 || request.actionId()==null || request.actionId()<=0
            || request.sets()==null || request.sets()<1 || request.sets()>99 || request.reps()==null || request.reps()<1 || request.reps()>999)
            throw new IllegalArgumentException("请确认当前计划、动作与有效组次");
        long member=auth.currentUserId();
        var user=users.selectLockedUser(member);
        if(!"MEMBER".equals(user.getRole())) throw new AccessDeniedException("仅会员可以修改自己的当前计划");
        if(!request.expectedPlanId().equals(user.getActivePlanId())) throw new ConflictException("当前计划已改变，请重新读取后确认");
        var plan=planMapper.lockPlan(request.expectedPlanId());
        if(plan==null || !plan.getUserId().equals(member) || Boolean.TRUE.equals(plan.getIsFrozen()))
            throw new AccessDeniedException("只能修改自己的非冻结计划");
        if(actions.selectById(request.actionId())==null)throw new IllegalArgumentException("动作不存在");
        var existing=details.selectList(Wrappers.<PlanDetailEntity>query().eq("plan_id",plan.getId()));
        if(existing.stream().anyMatch(row->row.getActionId().equals(request.actionId())))return new AddResult(plan.getId(),false);
        if(existing.size()>=30)throw new IllegalArgumentException("单个计划最多30个动作，请先整理计划");
        var row=new PlanDetailEntity();row.setPlanId(plan.getId());row.setActionId(request.actionId());row.setSets(request.sets());row.setReps(request.reps());
        row.setSortOrder(existing.stream().mapToInt(PlanDetailEntity::getSortOrder).max().orElse(-1)+1);
        details.insert(row);
        // Workout and delivery snapshots are independent JSON/copies; never rewrite them here.
        return new AddResult(plan.getId(),true);
    }
    private PlanDetailResponse ownedPlan(Long id) {
        var plan = plans.getDetail(id);
        if (plan == null) throw new IllegalArgumentException("计划不存在");
        auth.checkRequestedUser(plan.userId());
        // Frozen delivery snapshots are never runnable personal plans.
        if (Boolean.TRUE.equals(plan.isFrozen())) throw new IllegalArgumentException("请先采纳推送，冻结快照不能设为当前计划");
        return plan;
    }
}
