package com.fitness.dto;
import java.util.List;
public record WorkoutHistoryPage(List<WorkoutHistoryItem> items, long total, int page, int pageSize) {}
