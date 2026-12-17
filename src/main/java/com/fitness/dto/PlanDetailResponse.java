package com.fitness.dto;

import com.fitness.entity.PlanEntity;
import java.time.LocalDateTime;
import java.util.List;

public record PlanDetailResponse(
        Long id,
        Long userId,
        String planName,
        LocalDateTime createTime,
        List<PlanActionDetailResponse> actions,
        Boolean isFrozen,
        String source) {
    public static PlanDetailResponse from(
            PlanEntity plan, List<PlanActionDetailResponse> actions) {
        return new PlanDetailResponse(
                plan.getId(), plan.getUserId(), plan.getPlanName(), plan.getCreateTime(), actions, plan.getIsFrozen(), plan.getSource());
    }
}
