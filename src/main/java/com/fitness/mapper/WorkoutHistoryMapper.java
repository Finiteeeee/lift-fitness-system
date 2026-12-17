package com.fitness.mapper;
import com.fitness.dto.*;
import java.util.List;
import org.apache.ibatis.annotations.*;
public interface WorkoutHistoryMapper {
    String SUMMARY = """
        SELECT s.id,s.plan_id,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(s.plan_snapshot,'$.planName')),p.plan_name,'历史训练计划') AS plan_name,
          s.started_at,s.completed_at,COUNT(DISTINCT r.action_id) AS action_count,COALESCE(SUM(r.weight*r.reps*r.sets),0) AS total_volume,
          (s.plan_snapshot IS NOT NULL) AS snapshot_available, s.completion_type,s.completed_sets,s.planned_sets,s.record_format
        FROM workout_session s LEFT JOIN plan p ON p.id=s.plan_id
        LEFT JOIN workout_record r ON r.session_id=s.id AND r.user_id=s.user_id
        WHERE s.user_id=#{member} AND s.status='COMPLETED'
        """;
    String GROUP = " GROUP BY s.id,s.plan_id,s.plan_snapshot,p.plan_name,s.started_at,s.completed_at,s.completion_type,s.completed_sets,s.planned_sets,s.record_format ";
    @Select(SUMMARY + GROUP + " ORDER BY s.completed_at DESC,s.id DESC LIMIT #{limit} OFFSET #{offset}")
    List<WorkoutHistoryItem> history(@Param("member") Long member,@Param("offset") int offset,@Param("limit") int limit);
    @Select("SELECT COUNT(*) FROM workout_session WHERE user_id=#{member} AND status='COMPLETED'")
    long count(Long member);
    @Select(SUMMARY + " AND s.id=#{session} " + GROUP)
    WorkoutHistoryItem summary(@Param("member") Long member,@Param("session") Long session);
    @Select("SELECT plan_snapshot FROM workout_session WHERE id=#{session} AND user_id=#{member} AND status='COMPLETED'")
    String snapshot(@Param("member") Long member,@Param("session") Long session);
    @Select("""
        SELECT r.action_id,COALESCE(a.name,'历史动作') AS action_name,a.target_muscle,a.equipment,
          r.weight,r.reps,r.sets,(r.weight*r.reps*r.sets) AS volume,NULL AS planned_sets,NULL AS planned_reps
        FROM workout_record r LEFT JOIN action a ON a.id=r.action_id
        WHERE r.user_id=#{member} AND r.session_id=#{session} ORDER BY r.id
        """)
    List<WorkoutRecordResponse> records(@Param("member") Long member,@Param("session") Long session);
}
