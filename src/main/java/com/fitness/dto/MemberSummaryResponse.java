package com.fitness.dto;
import java.time.*;
public record MemberSummaryResponse(Long id,String username,String realName,String goal,Integer status,
        Long activePlanId,LocalDateTime boundAt,LocalDate lastTrainDate,Integer trainingDays7) {}
