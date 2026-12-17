package com.fitness.mapper;

import java.util.List;
import org.apache.ibatis.annotations.*;

public interface CoachMemberMapper {
    @Select("SELECT coach_id FROM coach_member WHERE member_id=#{member} AND status='ACTIVE'")
    Long selectActiveCoach(@Param("member") Long member);
    @Select("SELECT c.id,c.coach_id,u.username AS coach_name,c.member_id,m.username AS member_name FROM coach_member c JOIN user u ON u.id=c.coach_id JOIN user m ON m.id=c.member_id WHERE c.gym_id=#{gym} AND c.status='ACTIVE' ORDER BY c.id DESC")
    List<com.fitness.dto.BindingResponse> selectBindings(@Param("gym") Long gym);
    @Select("SELECT id FROM coach_member WHERE coach_id=#{coach} AND member_id=#{member} AND gym_id=#{gym} AND status='ACTIVE' FOR UPDATE")
    Long lockActiveBinding(@Param("coach") Long coach, @Param("member") Long member, @Param("gym") Long gym);
    @Select("SELECT COUNT(*) FROM coach_member WHERE status='ACTIVE' AND (coach_id=#{id} OR member_id=#{id})")
    long countActiveConnections(@Param("id") Long id);

    @Select("SELECT COUNT(*) FROM coach_member WHERE coach_id=#{coach} AND member_id=#{member} AND gym_id=#{gym} AND status='ACTIVE'")
    long countActiveBinding(@Param("coach") Long coach, @Param("member") Long member, @Param("gym") Long gym);

    @Select("SELECT member_id FROM coach_member WHERE coach_id=#{coach} AND gym_id=#{gym} AND status='ACTIVE' ORDER BY member_id")
    List<Long> selectMemberIds(@Param("coach") Long coach, @Param("gym") Long gym);

    @Insert("INSERT INTO coach_member(gym_id,coach_id,member_id,created_by) VALUES(#{gym},#{coach},#{member},#{creator})")
    int bind(@Param("gym") Long gym, @Param("coach") Long coach, @Param("member") Long member, @Param("creator") Long creator);

    @Update("UPDATE coach_member SET status='ENDED',ended_at=NOW() WHERE member_id=#{member} AND status='ACTIVE'")
    int endBindings(@Param("member") Long member);

    @Update("UPDATE plan_push SET status='CANCELLED',responded_at=NOW() WHERE member_id=#{member} AND status='PENDING'")
    int cancelPendingPushes(@Param("member") Long member);
}
