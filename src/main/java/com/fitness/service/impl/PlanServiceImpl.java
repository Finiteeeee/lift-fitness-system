package com.fitness.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.dto.PlanActionRequest;
import com.fitness.dto.PlanActionDetailResponse;
import com.fitness.dto.PlanCreateRequest;
import com.fitness.dto.PlanDetailResponse;
import com.fitness.entity.ActionEntity;
import com.fitness.entity.PlanDetailEntity;
import com.fitness.entity.PlanEntity;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.ActionMapper;
import com.fitness.mapper.PlanDetailMapper;
import com.fitness.mapper.PlanMapper;
import com.fitness.mapper.UserMapper;
import com.fitness.service.PlanService;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PlanServiceImpl implements PlanService {
    private final PlanMapper planMapper;
    private final PlanDetailMapper planDetailMapper;
    private final ActionMapper actionMapper;
    private final UserMapper userMapper;

    public PlanServiceImpl(
            PlanMapper planMapper,
            PlanDetailMapper planDetailMapper,
            ActionMapper actionMapper,
            UserMapper userMapper) {
        this.planMapper = planMapper;
        this.planDetailMapper = planDetailMapper;
        this.actionMapper = actionMapper;
        this.userMapper = userMapper;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PlanEntity create(PlanCreateRequest request) {
        validate(request);
        if (userMapper.selectById(request.userId()) == null) {
            throw new UserNotFoundException("用户不存在");
        }

        validateActions(request.actions());

        PlanEntity plan = new PlanEntity();
        plan.setUserId(request.userId());
        plan.setPlanName(request.planName().trim());
        plan.setCreateTime(LocalDateTime.now());
        plan.setSource("DIY");
        plan.setCreatorId(request.userId());
        plan.setIsFrozen(false);
        planMapper.insert(plan);

        insertDetails(plan.getId(), request.actions());
        userMapper.update(null, Wrappers.<UserEntity>update().eq("id", request.userId())
                .set("active_plan_id", plan.getId()));
        return plan;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PlanEntity update(Long planId, PlanCreateRequest request) {
        validate(request);
        if (planId == null || planId <= 0) throw new IllegalArgumentException("训练计划无效");
        if (userMapper.lockUser(request.userId()) == null ||
                !"MEMBER".equals(userMapper.selectById(request.userId()).getRole())) {
            throw new AccessDeniedException("仅会员可以编辑训练计划");
        }
        PlanEntity plan = planMapper.lockPlan(planId);
        if (plan == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "训练计划不存在");
        if (!request.userId().equals(plan.getUserId()) || Boolean.TRUE.equals(plan.getIsFrozen())) {
            throw new AccessDeniedException("只能修改自己的训练计划");
        }
        validateActions(request.actions());
        plan.setPlanName(request.planName().trim());
        planMapper.updateById(plan);
        planDetailMapper.delete(Wrappers.<PlanDetailEntity>lambdaQuery()
                .eq(PlanDetailEntity::getPlanId, planId));
        insertDetails(planId, request.actions());
        return plan;
    }

    private void validateActions(List<PlanActionRequest> actions) {
        Set<Long> requested = actions.stream().map(PlanActionRequest::actionId).collect(Collectors.toSet());
        Set<Long> existing = actionMapper.selectList(Wrappers.<ActionEntity>query().in("id", requested))
                .stream().map(ActionEntity::getId).collect(Collectors.toSet());
        if (!existing.containsAll(requested)) {
            throw new ActionNotFoundException("部分训练动作已不可用");
        }
    }

    private void insertDetails(Long planId, List<PlanActionRequest> actions) {
        List<PlanDetailEntity> details = actions.stream().map(action -> toDetail(planId, action)).toList();
        if (planDetailMapper.insertBatch(details) != details.size()) {
            throw new IllegalStateException("训练计划动作详情写入不完整");
        }
    }

    @Override
    public List<PlanEntity> listByUserId(Long userId) {
        if (userId == null || userId <= 0) {
            throw new IllegalArgumentException("userId 必须为正整数");
        }
        return planMapper.selectList(Wrappers.<PlanEntity>lambdaQuery()
                .eq(PlanEntity::getUserId, userId)
                .eq(PlanEntity::getIsFrozen, false)
                .orderByDesc(PlanEntity::getCreateTime)
                .orderByDesc(PlanEntity::getId));
    }

    @Override
    public PlanDetailResponse getDetail(Long planId) {
        if (planId == null || planId <= 0) {
            throw new IllegalArgumentException("planId 必须为正整数");
        }
        PlanEntity plan = planMapper.selectById(planId);
        if (plan == null) {
            return null;
        }
        List<PlanActionDetailResponse> actions = planDetailMapper.selectActionDetailsByPlanId(planId);
        return PlanDetailResponse.from(plan, actions);
    }

    private void validate(PlanCreateRequest request) {
        if (request == null || request.userId() == null || request.userId() <= 0) {
            throw new IllegalArgumentException("userId 必须为正整数");
        }
        if (request.planName() == null || request.planName().isBlank()
                || request.planName().trim().length() > 100) {
            throw new IllegalArgumentException("planName 不能为空且不能超过 100 个字符");
        }
        if (request.actions() == null || request.actions().isEmpty()) {
            throw new IllegalArgumentException("actions 不能为空");
        }
        for (PlanActionRequest action : request.actions()) {
            if (action == null || action.actionId() == null || action.actionId() <= 0
                    || action.sets() == null || action.sets() <= 0
                    || action.sets() > 65535
                    || action.reps() == null || action.reps() <= 0
                    || action.reps() > 65535
                    || action.sortOrder() == null || action.sortOrder() < 0) {
                throw new IllegalArgumentException(
                        "每个动作都必须包含有效的 actionId、sets、reps 和非负 sortOrder");
            }
        }
    }

    private PlanDetailEntity toDetail(Long planId, PlanActionRequest action) {
        PlanDetailEntity detail = new PlanDetailEntity();
        detail.setPlanId(planId);
        detail.setActionId(action.actionId());
        detail.setSets(action.sets());
        detail.setReps(action.reps());
        detail.setSortOrder(action.sortOrder());
        return detail;
    }
}
