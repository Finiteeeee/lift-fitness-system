package com.fitness.service;

import com.fitness.dto.PlanCreateRequest;
import com.fitness.dto.PlanDetailResponse;
import com.fitness.entity.PlanEntity;
import java.util.List;

public interface PlanService {
    PlanEntity create(PlanCreateRequest request);

    PlanEntity update(Long planId, PlanCreateRequest request);

    List<PlanEntity> listByUserId(Long userId);

    PlanDetailResponse getDetail(Long planId);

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
