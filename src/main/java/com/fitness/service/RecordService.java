package com.fitness.service;

import com.fitness.dto.LastTrainingRecordResponse;
import com.fitness.dto.RecordBatchRequest;
import com.fitness.dto.RecordBatchSaveResponse;

public interface RecordService {
    LastTrainingRecordResponse getLastRecord(Long userId, Long actionId);

    RecordBatchSaveResponse saveBatch(RecordBatchRequest request);

    class UserNotFoundException extends RuntimeException {
        public UserNotFoundException(String message) {
            super(message);
        }
    }

    class ActionNotFoundException extends RuntimeException {
        public ActionNotFoundException(String message) {
            super(message);
        }
    }
}
