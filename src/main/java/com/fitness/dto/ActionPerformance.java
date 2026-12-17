package com.fitness.dto;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
public record ActionPerformance(Point latest, Point previous, Point best, List<Point> history) {
    public record Option(Long actionId, String name, String mode) {}
    public record Point(Long sessionId, LocalDateTime completedAt, BigDecimal weight, Integer reps,
                        Integer durationSeconds, Integer completedSets) {}
}
