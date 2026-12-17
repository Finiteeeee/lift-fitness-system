package com.fitness;

import com.fitness.config.AdminBootstrap;
import com.fitness.entity.UserEntity;
import com.fitness.service.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AdminBootstrapTest {
    private final UserService users = mock(UserService.class);
    private final JdbcTemplate db = mock(JdbcTemplate.class);

    @Test void absentSetupCredentialsCreateNoPrivilegedAccount() {
        new AdminBootstrap(users, db, "", "").run(null);
        verifyNoInteractions(users, db);
    }
    @Test void weakSetupPasswordFailsBeforeAccessingDatabase() {
        assertThrows(IllegalArgumentException.class, () -> new AdminBootstrap(users, db, "admin", "123456").run(null));
        verifyNoInteractions(users, db);
    }
    @Test void existingAdministratorIsNeverResetByBootstrap() {
        when(db.queryForObject("SELECT COUNT(*) FROM `user` WHERE role='ADMIN'", Long.class)).thenReturn(1L);
        new AdminBootstrap(users, db, "admin", "a-long-test-password").run(null);
        verifyNoInteractions(users);
    }
    @Test void firstAdminMustAuthenticateOrRegisterBeforePromotion() {
        when(db.queryForObject("SELECT COUNT(*) FROM `user` WHERE role='ADMIN'", Long.class)).thenReturn(0L);
        var user = new UserEntity(); user.setId(21L);
        when(users.loginOrRegister("admin", "a-long-test-password")).thenReturn(user);
        new AdminBootstrap(users, db, "admin", "a-long-test-password").run(null);
        verify(db).update("UPDATE `user` SET role='ADMIN', token_version=token_version+1 WHERE id=?", 21L);
    }
}
