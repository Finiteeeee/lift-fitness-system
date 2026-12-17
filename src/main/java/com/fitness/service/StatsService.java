package com.fitness.service;

import com.fitness.dto.*;
import com.fitness.dto.TrainingStatsResponse.*;
import com.fitness.mapper.StatsMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StatsService {
    private final AuthService auth;
    private final StatsMapper stats;
    public StatsService(AuthService auth, StatsMapper stats) { this.auth=auth; this.stats=stats; }
    @Transactional(readOnly=true)
    public TrainingStatsResponse mine() {
        long id=auth.currentUserId();
        return response(stats.memberTotals(id),stats.legacyCount(id),stats.memberTrend(id));
    }
    @Transactional(readOnly=true)
    public CoachStatsResponse coach() {
        var coach=auth.currentUser();
        return new CoachStatsResponse(response(stats.coachTotals(coach.getId(),coach.getGymId()),0,
                stats.coachTrend(coach.getId(),coach.getGymId())),stats.ranking(coach.getId(),coach.getGymId()));
    }
    private TrainingStatsResponse response(Totals totals,long legacy,List<VolumePoint> raw) {
        var today=LocalDate.now();
        var trend=today.minusDays(6).datesUntil(today.plusDays(1)).map(date->raw.stream()
                .filter(p->p.date().equals(date)).findFirst().orElse(new VolumePoint(date,BigDecimal.ZERO))).toList();
        return new TrainingStatsResponse(totals.trainingDays(),totals.completedSessions(),totals.totalVolume(),legacy,trend);
    }
}
