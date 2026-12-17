package com.fitness.dto;
/** expectedPlanId prevents a stale detail page from changing a newly selected plan. */
public record PlanAddActionRequest(Long expectedPlanId, Long actionId, Integer sets, Integer reps) {}
