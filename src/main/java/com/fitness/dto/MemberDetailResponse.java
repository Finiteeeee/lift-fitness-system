package com.fitness.dto;
import java.util.List;
public record MemberDetailResponse(UserProfileResponse profile,String fitnessLevel,Integer weeklyTrainingDays,
        String availableEquipment,String trainingLimitations,String trainingPhase,List<RecentTrainingResponse> records) {}
