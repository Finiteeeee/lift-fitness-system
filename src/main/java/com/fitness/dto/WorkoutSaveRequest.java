package com.fitness.dto;
import java.util.List;
import java.math.BigDecimal;
public record WorkoutSaveRequest(Long sessionId,Integer version,String requestId,Boolean finish,List<SetInput> sets) {
 public record SetInput(String clientSetId,Long actionId,Integer setNumber,String recordMode,BigDecimal weight,Integer reps,Integer durationSeconds,Boolean completed) {}
}
