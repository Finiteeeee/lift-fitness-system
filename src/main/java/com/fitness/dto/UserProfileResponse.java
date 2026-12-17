package com.fitness.dto;

import com.fitness.entity.UserEntity;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public record UserProfileResponse(
        Long id,
        String username,
        String gender,
        Integer age,
        BigDecimal height,
        BigDecimal weight,
        String goal,
        Integer status,
        LocalDateTime createTime,
        String role,
        Long gymId,
        Long activePlanId) {
    public static UserProfileResponse from(UserEntity user) {
        return new UserProfileResponse(
                user.getId(),
                user.getUsername(),
                user.getGender(),
                user.getAge(),
                user.getHeight(),
                user.getWeight(),
                user.getGoal(),
                user.getStatus(),
                user.getCreateTime(), user.getRole(), user.getGymId(), user.getActivePlanId());
    }
}
