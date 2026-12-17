package com.fitness.mapper;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Select;
public interface RecommendationMapper extends com.baomidou.mybatisplus.core.mapper.BaseMapper<com.fitness.entity.RecommendationEntity> {
    record MuscleHistory(String targetMuscle,LocalDate lastDate) {}
    @Select("""
        SELECT CONCAT_WS('、',a.target_muscle,a.secondary_muscles) AS target_muscle,MAX(r.train_date) AS last_date FROM workout_record r
        JOIN action a ON a.id=r.action_id WHERE r.user_id=#{member} GROUP BY a.target_muscle,a.secondary_muscles
        """)
    List<MuscleHistory> recentMuscles(Long member);
}
