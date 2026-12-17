package com.fitness.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.fitness.entity.UserEntity;
import org.apache.ibatis.annotations.*;

public interface UserMapper extends BaseMapper<UserEntity> {
    @Select("SELECT * FROM `user` WHERE id=#{id} FOR UPDATE")
    UserEntity selectLockedUser(@Param("id") Long id);
    @Select("SELECT id FROM `user` WHERE id=#{id} FOR UPDATE")
    Long lockUser(@Param("id") Long id);

    @Update("UPDATE `user` SET role=#{role}, token_version=token_version+1 WHERE id=#{id}")
    int changeRole(@Param("id") Long id, @Param("role") String role);

    @Update("UPDATE `user` SET status=#{status}, token_version=token_version+1 WHERE id=#{id}")
    int changeStatus(@Param("id") Long id, @Param("status") Integer status);
}
