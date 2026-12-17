package com.fitness.dto;
import java.util.List;
public record CoachDashboardResponse(long totalMembers,long activeMembers7,long pendingPushes,long accepted30,
        long rejected30,List<MemberSummaryResponse> followUps,List<DailyActivityResponse> activity) {}
