package com.fitness.dto;
import java.math.BigDecimal;
import java.util.List;
public record CoachStatsResponse(TrainingStatsResponse summary, List<MemberActivity> ranking) {
    public record MemberActivity(Long memberId, String username, long trainingDays7,
            long completedSessions7, BigDecimal volume7) {}
}
