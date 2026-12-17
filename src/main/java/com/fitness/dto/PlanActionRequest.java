package com.fitness.dto;

public record PlanActionRequest(
        Long actionId,
        Integer sets,
        Integer reps,
        Integer sortOrder) {
}
