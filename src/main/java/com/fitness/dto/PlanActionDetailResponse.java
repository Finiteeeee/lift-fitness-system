package com.fitness.dto;

public record PlanActionDetailResponse(
        Long actionId,
        Integer sets,
        Integer reps,
        Integer sortOrder,
        String actionName,
        String targetMuscle,
        String equipment,
        String difficulty,
        String description, String recordMode) {
 public PlanActionDetailResponse(Long actionId,Integer sets,Integer reps,Integer sortOrder,String actionName,String targetMuscle,String equipment,String difficulty,String description) {
  this(actionId,sets,reps,sortOrder,actionName,targetMuscle,equipment,difficulty,description,null);
 }
}
