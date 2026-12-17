package com.fitness.dto;
import java.math.BigDecimal;
import java.time.LocalDateTime;
public record WorkoutHistoryItem(Long id, Long planId, String planName, LocalDateTime startedAt,
        LocalDateTime completedAt, Integer actionCount, BigDecimal totalVolume, Boolean snapshotAvailable, String completionType, Integer completedSets, Integer plannedSets, String recordFormat) {}
