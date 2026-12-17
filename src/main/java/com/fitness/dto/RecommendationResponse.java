package com.fitness.dto;
import java.util.List;
public record RecommendationResponse(String ruleVersion, String planName, List<String> reasons,
        List<String> warnings, List<RecommendedAction> actions, Long recommendationId) {
    public RecommendationResponse(String version,String name,List<String> reasons,List<String> warnings,List<RecommendedAction> actions) {
        this(version,name,reasons,warnings,actions,null);
    }
    public record RecommendedAction(Long actionId, String name, String targetMuscle, String equipment,
            int sets, int reps, int sortOrder, int score, List<String> reasons) {}
}
