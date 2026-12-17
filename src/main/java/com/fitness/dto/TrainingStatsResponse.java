package com.fitness.dto;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
public record TrainingStatsResponse(long trainingDays, long completedSessions, BigDecimal totalVolume,
        long legacyRecords, List<VolumePoint> trend) {
    public record VolumePoint(LocalDate date, BigDecimal volume, long sessions) {
        public VolumePoint(LocalDate date, BigDecimal volume) { this(date,volume,0); }
    }
    public record Totals(long trainingDays, long completedSessions, BigDecimal totalVolume) {}
}
