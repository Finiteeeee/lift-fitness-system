package com.fitness.mapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.fitness.entity.WorkoutSetEntity;
import org.apache.ibatis.annotations.*;
import java.util.List;
public interface WorkoutSetMapper extends BaseMapper<WorkoutSetEntity> {
 @Select("SELECT * FROM workout_set WHERE session_id=#{session} ORDER BY action_id,set_number")
 List<WorkoutSetEntity> forSession(Long session);
 @Delete("DELETE FROM workout_set WHERE session_id=#{session}") void clear(Long session);
 @Select("""
 SELECT w.* FROM workout_set w JOIN workout_session s ON s.id=w.session_id
 WHERE s.user_id=#{member} AND s.status='COMPLETED' AND w.action_id=#{action} AND w.completed=TRUE
 AND s.id=(SELECT s2.id FROM workout_session s2 JOIN workout_set w2 ON w2.session_id=s2.id
 WHERE s2.user_id=#{member} AND s2.status='COMPLETED' AND w2.action_id=#{action} AND w2.completed=TRUE
 ORDER BY s2.completed_at DESC,s2.id DESC LIMIT 1) ORDER BY w.set_number
 """) List<WorkoutSetEntity> last(@Param("member") Long member,@Param("action") Long action);
}
