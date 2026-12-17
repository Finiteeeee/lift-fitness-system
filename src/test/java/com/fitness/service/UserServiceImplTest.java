package com.fitness.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.UserMapper;
import com.fitness.service.impl.UserServiceImpl;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class UserServiceImplTest {
    @Mock
    private UserMapper userMapper;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private UserServiceImpl userService;

    @Test
    void registersNewUserWithEncodedPasswordAndDefaultProfile() {
        when(passwordEncoder.encode("secret")).thenReturn("encoded-secret");
        when(userMapper.insert(any(UserEntity.class))).thenAnswer(invocation -> {
            UserEntity user = invocation.getArgument(0);
            user.setId(17L);
            return 1;
        });

        UserEntity user = userService.loginOrRegister("new-user", "secret");

        assertEquals(17L, user.getId());
        assertEquals("encoded-secret", user.getPassword());
        assertEquals("未设置", user.getGender());
        assertEquals(25, user.getAge());
        assertEquals(new BigDecimal("170.00"), user.getHeight());
        assertEquals(new BigDecimal("65.00"), user.getWeight());
        assertEquals("增肌", user.getGoal());
        verify(userMapper).insert(user);
    }

    @Test
    void returnsExistingUserWhenPasswordMatches() {
        UserEntity existing = new UserEntity();
        existing.setUsername("existing-user");
        existing.setStatus(1);
        existing.setPassword("encoded-secret");
        when(userMapper.selectOne(any(Wrapper.class))).thenReturn(existing);
        when(passwordEncoder.matches("secret", "encoded-secret")).thenReturn(true);

        assertSame(existing, userService.loginOrRegister("existing-user", "secret"));
    }

    @Test
    void rejectsExistingUserWhenPasswordDoesNotMatch() {
        UserEntity existing = new UserEntity();
        existing.setUsername("existing-user");
        existing.setStatus(1);
        existing.setPassword("encoded-secret");
        when(userMapper.selectOne(any(Wrapper.class))).thenReturn(existing);
        when(passwordEncoder.matches("wrong", "encoded-secret")).thenReturn(false);

        assertThrows(UserServiceImpl.InvalidCredentialsException.class,
                () -> userService.loginOrRegister("existing-user", "wrong"));
    }
}
