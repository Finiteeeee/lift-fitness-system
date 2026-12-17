package com.fitness.dto;
import java.math.BigDecimal;
public record WorkoutRecordResponse(Long actionId, String actionName, String targetMuscle, String equipment,
        BigDecimal weight, Integer reps, Integer sets, BigDecimal volume, Integer plannedSets, Integer plannedReps, java.util.List<com.fitness.entity.WorkoutSetEntity> setRecords) {
 public WorkoutRecordResponse(Long actionId,String actionName,String targetMuscle,String equipment,BigDecimal weight,Integer reps,Integer sets,BigDecimal volume,Integer plannedSets,Integer plannedReps) {
  this(actionId,actionName,targetMuscle,equipment,weight,reps,sets,volume,plannedSets,plannedReps,java.util.List.of());
 }
}
