package com.fitness.dto;

import java.time.LocalDate;

public record RecordBatchSaveResponse(
        int savedCount,
        LocalDate trainDate) {
}
