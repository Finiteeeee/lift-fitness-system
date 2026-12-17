package com.fitness.dto;

import java.util.List;

public record RecordBatchRequest(
        Long userId,
        List<RecordEntryRequest> records) {
}
