package com.fitness.config;

import com.fitness.service.UserService;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Explicit one-time setup only. No built-in administrator password or role self-selection. */
@Component
public class AdminBootstrap implements ApplicationRunner {
    private final UserService users;
    private final JdbcTemplate db;
    private final String username;
    private final String password;
    public AdminBootstrap(UserService users, JdbcTemplate db,
            @Value("${LIFT_ADMIN_USERNAME:}") String username,
            @Value("${LIFT_ADMIN_PASSWORD:}") String password) {
        this.users = users; this.db = db; this.username = username; this.password = password;
    }
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (username.isBlank() && password.isBlank()) return;
        if (username.isBlank() || password.length() < 12
                || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("首次管理员初始化需设置账号及 12 字符以上、72 字节以内的密码");
        }
        // Serialize bootstraps across server instances for this single-gym installation.
        db.queryForList("SELECT id FROM gym WHERE id=1 FOR UPDATE");
        if (db.queryForObject("SELECT COUNT(*) FROM `user` WHERE role='ADMIN'", Long.class) != 0) return;
        var user = users.loginOrRegister(username, password);
        db.update("UPDATE `user` SET role='ADMIN', token_version=token_version+1 WHERE id=?", user.getId());
    }
}
