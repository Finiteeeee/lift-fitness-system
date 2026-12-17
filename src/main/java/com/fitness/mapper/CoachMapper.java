package com.fitness.mapper;
import com.fitness.dto.*;
import java.util.List;
import org.apache.ibatis.annotations.*;

public interface CoachMapper {
    @Select("""
        SELECT u.id,u.username,u.real_name,u.goal,u.status,u.active_plan_id,c.bound_at,
          (SELECT MAX(DATE(s.completed_at)) FROM workout_session s WHERE s.user_id=u.id AND s.status='COMPLETED' AND s.completed_at < DATE_ADD(CURDATE(),INTERVAL 1 DAY)) AS last_train_date,
          (SELECT COUNT(DISTINCT DATE(s.completed_at)) FROM workout_session s WHERE s.user_id=u.id
             AND s.status='COMPLETED' AND s.completed_at >= DATE_SUB(CURDATE(),INTERVAL 6 DAY)
             AND s.completed_at < DATE_ADD(CURDATE(),INTERVAL 1 DAY)) AS training_days7
        FROM coach_member c JOIN user u ON u.id=c.member_id
        WHERE c.coach_id=#{coach} AND c.gym_id=#{gym} AND c.status='ACTIVE' ORDER BY c.bound_at DESC,u.id
        """)
    List<MemberSummaryResponse> members(@Param("coach") Long coach,@Param("gym") Long gym);

    @Select("""
        SELECT r.id,r.action_id,a.name AS action_name,r.weight,r.reps,r.sets,r.train_date,
          COALESCE(w.record_mode,'SUMMARY') AS record_mode,w.duration_seconds
        FROM workout_record r JOIN action a ON a.id=r.action_id
        LEFT JOIN workout_set w ON r.id<0 AND w.id=-r.id WHERE r.user_id=#{member}
        ORDER BY r.train_date DESC,COALESCE(r.session_id,0) DESC,ABS(r.id) DESC LIMIT 40
        """)
    List<RecentTrainingResponse> recentRecords(@Param("member") Long member);

    @Select("""
        SELECT DATE(s.completed_at) AS date,COUNT(DISTINCT s.user_id) AS members FROM workout_session s
        JOIN coach_member c ON c.member_id=s.user_id AND c.status='ACTIVE'
        JOIN user u ON u.id=s.user_id AND u.status=1
        WHERE c.coach_id=#{coach} AND c.gym_id=#{gym}
          AND s.status='COMPLETED' AND s.completed_at >= DATE_SUB(CURDATE(),INTERVAL 6 DAY)
          AND s.completed_at < DATE_ADD(CURDATE(),INTERVAL 1 DAY)
        GROUP BY DATE(s.completed_at) ORDER BY date
        """)
    List<DailyActivityResponse> activity(@Param("coach") Long coach,@Param("gym") Long gym);
}
