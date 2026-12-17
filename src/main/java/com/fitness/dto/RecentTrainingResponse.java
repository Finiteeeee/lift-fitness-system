package com.fitness.dto;
import java.math.BigDecimal;
import java.time.LocalDate;
public record RecentTrainingResponse(Long id,Long actionId,String actionName,BigDecimal weight,Integer reps,Integer sets,LocalDate trainDate,String recordMode,Integer durationSeconds) {}
