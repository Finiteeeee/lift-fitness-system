package com.fitness.mapper;
import com.fitness.dto.ActionPerformance.*;
import java.util.List;
import org.apache.ibatis.annotations.*;
public interface PerformanceMapper {
    String SOURCE = """
        FROM workout_record r JOIN workout_session s ON s.id=r.session_id AND s.user_id=r.user_id
        LEFT JOIN workout_set w ON r.id<0 AND w.id=-r.id
        WHERE r.user_id=#{member} AND s.status='COMPLETED'
          AND s.completed_at IS NOT NULL AND s.completed_at<=NOW()
        """;
    @Select("""
        SELECT DISTINCT r.action_id,a.name,COALESCE(w.record_mode,'SUMMARY') AS mode
        FROM workout_record r JOIN workout_session s ON s.id=r.session_id AND s.user_id=r.user_id
        JOIN action a ON a.id=r.action_id LEFT JOIN workout_set w ON r.id<0 AND w.id=-r.id
        WHERE r.user_id=#{member} AND s.status='COMPLETED' AND s.completed_at<=NOW()
        ORDER BY r.action_id,mode
        """)
    List<Option> options(Long member);
    // One actual representative set per session. Never combine maximum load with another set's reps.
    String POINTS = """
        WITH ranked AS (
        SELECT s.id AS session_id,s.completed_at,r.weight,r.reps,w.duration_seconds,
          SUM(r.sets) OVER(PARTITION BY s.id) AS completed_sets,
          ROW_NUMBER() OVER(PARTITION BY s.id ORDER BY
            CASE WHEN #{mode} IN ('WEIGHT_REPS','SUMMARY') THEN r.weight ELSE 0 END DESC,
            CASE WHEN #{mode}='DURATION' THEN w.duration_seconds ELSE r.reps END DESC,r.id) AS rn
        """ + SOURCE + """
          AND r.action_id=#{action} AND COALESCE(w.record_mode,'SUMMARY')=#{mode}
        ) SELECT session_id,completed_at,weight,reps,duration_seconds,completed_sets FROM ranked WHERE rn=1
        """;
    @Select(POINTS + " ORDER BY completed_at DESC,session_id DESC LIMIT 30")
    List<Point> history(@Param("member") Long member,@Param("action") Long action,@Param("mode") String mode);
    @Select(POINTS + """
         ORDER BY CASE WHEN #{mode} IN ('WEIGHT_REPS','SUMMARY') THEN weight ELSE 0 END DESC,
         CASE WHEN #{mode}='DURATION' THEN duration_seconds ELSE reps END DESC,completed_at DESC,session_id DESC LIMIT 1
        """)
    Point best(@Param("member") Long member,@Param("action") Long action,@Param("mode") String mode);
}
