package com.fitness.dto;
import com.fitness.entity.*;
import java.util.List;
public record WorkoutStateResponse(WorkoutSessionEntity session,PlanDetailResponse plan,List<WorkoutSetEntity> sets) {}
