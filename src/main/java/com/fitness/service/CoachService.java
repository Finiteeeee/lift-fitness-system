package com.fitness.service;

import com.fitness.dto.*;
import com.fitness.entity.PlanPushEntity;
import com.fitness.mapper.CoachMapper;
import com.fitness.mapper.PushMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import java.time.*;
import com.fitness.mapper.UserMapper;
import com.fitness.mapper.CoachMemberMapper;
import java.util.List;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

@Service
public class CoachService {
    private final AuthService auth;
    private final UserMapper users;
    private final CoachMemberMapper bindings;
    private final CoachMapper reports;
    private final PushMapper pushes;
    public CoachService(AuthService auth, UserMapper users, CoachMemberMapper bindings, CoachMapper reports, PushMapper pushes) {
        this.auth = auth; this.users = users; this.bindings = bindings;
        this.reports=reports; this.pushes=pushes;
    }
    public List<MemberSummaryResponse> members() {
        var coach = auth.currentUser();
        return reports.members(coach.getId(),coach.getGymId());
    }
    public MemberDetailResponse member(Long memberId) {
        var coach = auth.currentUser();
        if (bindings.countActiveBinding(coach.getId(), memberId, coach.getGymId()) == 0) throw new AccessDeniedException("会员不属于当前教练");
        var user=users.selectById(memberId);
        return new MemberDetailResponse(UserProfileResponse.from(user),user.getFitnessLevel(),user.getWeeklyTrainingDays(),
                user.getAvailableEquipment(),user.getTrainingLimitations(),user.getTrainingPhase(),reports.recentRecords(memberId));
    }
    public CoachDashboardResponse dashboard() {
        var coach=auth.currentUser(); var members=members();
        var cutoff=LocalDate.now().minusDays(6);
        var followUps=members.stream().filter(m->m.status()==1 && (m.lastTrainDate()==null || m.lastTrainDate().isBefore(cutoff))).toList();
        long active=members.stream().filter(m->m.status()==1 && m.trainingDays7()>0).count();
        var raw=reports.activity(coach.getId(),coach.getGymId());
        var activity=cutoff.datesUntil(LocalDate.now().plusDays(1))
                .map(date->raw.stream().filter(d->d.date().equals(date)).findFirst().orElse(new DailyActivityResponse(date,0))).toList();
        long pending=pushes.selectCount(Wrappers.<PlanPushEntity>query().eq("coach_id",coach.getId()).eq("gym_id",coach.getGymId())
                .eq("status","PENDING").and(q->q.isNull("expires_at").or().gt("expires_at",LocalDateTime.now())));
        return new CoachDashboardResponse(members.size(),active,pending,countResponses("ACCEPTED"),countResponses("REJECTED"),followUps,activity);
    }
    private long countResponses(String status) {
        var coach=auth.currentUser();
        return pushes.selectCount(Wrappers.<PlanPushEntity>query().eq("coach_id",coach.getId()).eq("gym_id",coach.getGymId())
                .eq("status",status).ge("responded_at",LocalDate.now().minusDays(29).atStartOfDay()));
    }
}
