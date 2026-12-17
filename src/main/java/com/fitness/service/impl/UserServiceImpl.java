package com.fitness.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.UserMapper;
import com.fitness.service.UserService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class UserServiceImpl implements UserService {
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;

    public UserServiceImpl(UserMapper userMapper, PasswordEncoder passwordEncoder) {
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public UserEntity loginExisting(String username, String password) {
        var user=findByUsername(username);
        if(user==null || !Integer.valueOf(1).equals(user.getStatus()) || !passwordEncoder.matches(password,user.getPassword()))
            throw new InvalidCredentialsException("用户名、密码或账号状态不正确");
        return user;
    }

    @Override
    public UserEntity loginOrRegister(String username, String password) {
        UserEntity user = findByUsername(username);
        if (user != null) {
            if (!Integer.valueOf(1).equals(user.getStatus())) {
                throw new InvalidCredentialsException("账号已停用");
            }
            if (!passwordEncoder.matches(password, user.getPassword())) {
                throw new InvalidCredentialsException("用户名或密码错误");
            }
            return user;
        }

        UserEntity newUser = new UserEntity();
        newUser.setUsername(username);
        newUser.setPassword(passwordEncoder.encode(password));
        newUser.setGender("未设置");
        newUser.setAge(25);
        newUser.setHeight(new BigDecimal("170.00"));
        newUser.setWeight(new BigDecimal("65.00"));
        newUser.setGoal("增肌");
        newUser.setStatus(1);
        newUser.setRole("MEMBER");
        newUser.setGymId(1L);
        newUser.setTokenVersion(0L);
        newUser.setFitnessLevel("BEGINNER");
        newUser.setTrainingPhase("增肌期");
        newUser.setCreateTime(LocalDateTime.now());
        try {
            userMapper.insert(newUser);
            return newUser;
        } catch (DuplicateKeyException exception) {
            UserEntity concurrentlyRegistered = findByUsername(username);
            if (concurrentlyRegistered != null && Integer.valueOf(1).equals(concurrentlyRegistered.getStatus())
                    && passwordEncoder.matches(password, concurrentlyRegistered.getPassword())) {
                return concurrentlyRegistered;
            }
            throw new InvalidCredentialsException("用户名已注册");
        }
    }

    private UserEntity findByUsername(String username) {
        return userMapper.selectOne(Wrappers.<UserEntity>lambdaQuery().eq(UserEntity::getUsername, username));
    }

    public static class InvalidCredentialsException extends RuntimeException {
        public InvalidCredentialsException(String message) {
            super(message);
        }
    }
}
