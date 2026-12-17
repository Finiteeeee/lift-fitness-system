package com.fitness.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.fitness.entity.WorkoutSessionEntity;
import org.apache.ibatis.annotations.*;

public interface WorkoutMapper extends BaseMapper<WorkoutSessionEntity> {
    @Select("SELECT * FROM workout_session WHERE user_id=#{member} AND plan_id=#{plan} AND status='IN_PROGRESS' ORDER BY id DESC LIMIT 1")
    WorkoutSessionEntity active(@Param("member") Long member,@Param("plan") Long plan);
    @Select("SELECT * FROM workout_session WHERE user_id=#{member} AND plan_id=#{plan} AND status='COMPLETED' AND completed_at>=#{date} AND completed_at<DATE_ADD(#{date},INTERVAL 1 DAY) ORDER BY CASE WHEN completion_type='PARTIAL' THEN 1 ELSE 0 END,id DESC LIMIT 1")
    WorkoutSessionEntity finishedToday(@Param("member") Long member,@Param("plan") Long plan,@Param("date") java.time.LocalDate date);
    @Select("SELECT * FROM workout_session WHERE id=#{id} FOR UPDATE")
    WorkoutSessionEntity lockSession(Long id);
}
