package com.fitness.dto;
import java.util.List;
public record WorkoutCompleteRequest(Long sessionId, List<RecordEntryRequest> records) {}
