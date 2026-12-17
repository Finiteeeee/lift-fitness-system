package com.fitness.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.fitness.entity.RecordEntity;
import java.util.List;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

public interface RecordMapper extends BaseMapper<RecordEntity> {
    @Select("""
            SELECT id, user_id, action_id, weight, reps, sets, train_date
            FROM workout_record
            WHERE user_id = #{userId} AND action_id = #{actionId}
            ORDER BY train_date DESC, COALESCE(session_id,0) DESC, ABS(id) DESC
            LIMIT 1
            """)
    RecordEntity selectLatestByUserAndAction(
            @Param("userId") Long userId,
            @Param("actionId") Long actionId);

    @Insert({
        "<script>",
        "INSERT INTO `record` (user_id, action_id, weight, reps, sets, train_date, session_id) VALUES",
        "<foreach collection='records' item='record' separator=','>",
        "(#{record.userId}, #{record.actionId}, #{record.weight}, #{record.reps}, #{record.sets}, #{record.trainDate}, #{record.sessionId})",
        "</foreach>",
        "</script>"
    })
    int insertBatch(@Param("records") List<RecordEntity> records);
}
