package com.fitness.dto;

import java.math.BigDecimal;

public record LastTrainingRecordResponse(
        BigDecimal weight,
        Integer reps,
        Integer sets) {
}
