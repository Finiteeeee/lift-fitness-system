package com.fitness.service;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.dto.TrainingProfile;
import com.fitness.dto.ProfileOptions;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.UserMapper;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProfileService {
    private final AuthService auth;
    private final UserMapper users;
    public ProfileService(AuthService auth,UserMapper users) { this.auth=auth; this.users=users; }
    public ProfileOptions options() { auth.currentUser(); return ProfileOptions.defaults(); }
    public TrainingProfile get() {
        var u=auth.currentUser();
        return new TrainingProfile(u.getGoal(),u.getFitnessLevel(),u.getWeeklyTrainingDays(),u.getAvailableEquipment(),u.getTrainingLimitations());
    }
    @Transactional
    public TrainingProfile save(TrainingProfile p) {
        var options=ProfileOptions.defaults();
        if(p==null || !options.goals().contains(p.goal()==null?"":p.goal())
                || options.levels().stream().noneMatch(level->level.value().equals(p.fitnessLevel()))
                || p.weeklyTrainingDays()==null || p.weeklyTrainingDays()<1 || p.weeklyTrainingDays()>7
                || p.availableEquipment()==null || p.availableEquipment().isBlank() || p.availableEquipment().length()>500
                || ProfileOptions.equipment(p.availableEquipment()).isEmpty()
                || p.trainingLimitations()==null || p.trainingLimitations().isBlank() || p.trainingLimitations().length()>1000)
            throw new IllegalArgumentException("请选择目标、等级、每周1至7天和可用器械，并确认训练限制（没有请选择无特殊限制）");
        users.update(null,Wrappers.<UserEntity>update().eq("id",auth.currentUserId()).set("goal",p.goal())
                .set("fitness_level",p.fitnessLevel()).set("weekly_training_days",p.weeklyTrainingDays())
                .set("available_equipment",p.availableEquipment().trim())
                .set("training_limitations",p.trainingLimitations()==null?"":p.trainingLimitations().trim()));
        return get();
    }
}
