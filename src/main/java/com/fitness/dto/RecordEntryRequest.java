package com.fitness.dto;

import java.math.BigDecimal;

public record RecordEntryRequest(
        Long actionId,
        BigDecimal weight,
        Integer reps,
        Integer sets) {
}
