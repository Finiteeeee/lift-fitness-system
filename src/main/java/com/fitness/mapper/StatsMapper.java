package com.fitness.mapper;

import com.fitness.dto.*;
import com.fitness.dto.TrainingStatsResponse.*;
import java.util.List;
import org.apache.ibatis.annotations.*;

public interface StatsMapper {
    // COUNT DISTINCT prevents one session with several action rows being counted several times.
    @Select("""
        SELECT COUNT(DISTINCT DATE(s.completed_at)) AS training_days, COUNT(DISTINCT s.id) AS completed_sessions,
          COALESCE(SUM(r.weight*r.reps*r.sets),0) AS total_volume
        FROM workout_session s LEFT JOIN workout_record r ON r.session_id=s.id AND r.user_id=s.user_id
        WHERE s.user_id=#{member} AND s.status='COMPLETED'
        """)
    Totals memberTotals(Long member);
    @Select("""
        SELECT DATE(s.completed_at) AS date, COALESCE(SUM(r.weight*r.reps*r.sets),0) AS volume, COUNT(DISTINCT s.id) AS sessions
        FROM workout_session s LEFT JOIN workout_record r ON r.session_id=s.id AND r.user_id=s.user_id
        WHERE s.user_id=#{member} AND s.status='COMPLETED'
          AND s.completed_at >= DATE_SUB(CURDATE(),INTERVAL 6 DAY) AND s.completed_at < DATE_ADD(CURDATE(),INTERVAL 1 DAY)
        GROUP BY DATE(s.completed_at) ORDER BY date
        """)
    List<VolumePoint> memberTrend(Long member);
    @Select("SELECT COUNT(*) FROM record WHERE user_id=#{member} AND session_id IS NULL")
    long legacyCount(Long member);

    @Select("""
        SELECT COUNT(DISTINCT DATE(s.completed_at)) AS training_days,COUNT(DISTINCT s.id) AS completed_sessions,
          COALESCE(SUM(r.weight*r.reps*r.sets),0) AS total_volume
        FROM coach_member c JOIN workout_session s ON s.user_id=c.member_id AND s.status='COMPLETED'
        LEFT JOIN workout_record r ON r.session_id=s.id AND r.user_id=s.user_id
        WHERE c.coach_id=#{coach} AND c.gym_id=#{gym} AND c.status='ACTIVE'
        """)
    Totals coachTotals(@Param("coach") Long coach,@Param("gym") Long gym);
    @Select("""
        SELECT DATE(s.completed_at) AS date, COALESCE(SUM(r.weight*r.reps*r.sets),0) AS volume, COUNT(DISTINCT s.id) AS sessions
        FROM coach_member c JOIN workout_session s ON s.user_id=c.member_id AND s.status='COMPLETED'
        LEFT JOIN workout_record r ON r.session_id=s.id AND r.user_id=s.user_id
        WHERE c.coach_id=#{coach} AND c.gym_id=#{gym} AND c.status='ACTIVE'
          AND s.completed_at >= DATE_SUB(CURDATE(),INTERVAL 6 DAY) AND s.completed_at < DATE_ADD(CURDATE(),INTERVAL 1 DAY)
        GROUP BY DATE(s.completed_at) ORDER BY date
        """)
    List<VolumePoint> coachTrend(@Param("coach") Long coach,@Param("gym") Long gym);
    @Select("""
        SELECT u.id AS member_id,u.username,COUNT(DISTINCT DATE(s.completed_at)) AS training_days7,
          COUNT(DISTINCT s.id) AS completed_sessions7,COALESCE(SUM(r.weight*r.reps*r.sets),0) AS volume7
        FROM coach_member c JOIN user u ON u.id=c.member_id
        LEFT JOIN workout_session s ON s.user_id=u.id AND s.status='COMPLETED'
          AND s.completed_at >= DATE_SUB(CURDATE(),INTERVAL 6 DAY) AND s.completed_at < DATE_ADD(CURDATE(),INTERVAL 1 DAY)
        LEFT JOIN workout_record r ON r.session_id=s.id AND r.user_id=s.user_id
        WHERE c.coach_id=#{coach} AND c.gym_id=#{gym} AND c.status='ACTIVE'
        GROUP BY u.id,u.username
        ORDER BY training_days7 DESC,completed_sessions7 DESC,u.id
        """)
    List<CoachStatsResponse.MemberActivity> ranking(@Param("coach") Long coach,@Param("gym") Long gym);
}
