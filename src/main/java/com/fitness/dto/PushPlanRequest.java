package com.fitness.dto;
import java.util.List;
public record PushPlanRequest(Long memberId, String planName, String coachNote, List<PlanActionRequest> actions, Long recommendationId) {
    public PushPlanRequest(Long memberId,String planName,String coachNote,List<PlanActionRequest> actions) {
        this(memberId,planName,coachNote,actions,null);
    }
}
