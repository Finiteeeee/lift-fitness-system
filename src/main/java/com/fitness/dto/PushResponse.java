package com.fitness.dto;
import java.time.LocalDateTime;
import java.util.List;
public record PushResponse(Long id, Long memberId, String memberName, String coachName,
        Long snapshotPlanId, String planName, String status, String coachNote, String rejectReason,
        Long acceptedPlanId, LocalDateTime sentAt, LocalDateTime readAt, LocalDateTime respondedAt,
        LocalDateTime expiresAt, List<PlanActionDetailResponse> actions) {}
