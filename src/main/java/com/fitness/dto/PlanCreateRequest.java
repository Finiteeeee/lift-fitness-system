package com.fitness.dto;

import java.util.List;

public record PlanCreateRequest(
        Long userId,
        String planName,
        List<PlanActionRequest> actions) {
}
