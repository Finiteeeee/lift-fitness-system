package com.fitness.dto;
import java.util.List;
public record WorkoutDetailResponse(WorkoutHistoryItem session, List<WorkoutRecordResponse> records) {}
