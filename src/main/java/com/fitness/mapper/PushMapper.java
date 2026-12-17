package com.fitness.mapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.fitness.entity.PlanPushEntity;
import org.apache.ibatis.annotations.*;

public interface PushMapper extends BaseMapper<PlanPushEntity> {
    @Select("SELECT * FROM plan_push WHERE id=#{id} FOR UPDATE")
    PlanPushEntity lockPush(@Param("id") Long id);
    @Update("UPDATE plan_push SET read_at=COALESCE(read_at,NOW()) WHERE id=#{id} AND member_id=#{member}")
    int markRead(@Param("id") Long id, @Param("member") Long member);
    @Update("UPDATE plan_push SET status='EXPIRED',responded_at=NOW() WHERE member_id=#{member} AND status='PENDING' AND expires_at IS NOT NULL AND expires_at<=NOW()")
    int expireMemberPushes(@Param("member") Long member);
}
