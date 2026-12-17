package com.fitness;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Runs only against an explicitly named isolated MySQL database, never fitness_db. */
@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "LIFT_TEST_DB_URL", matches = ".*fitness_stage2_test.*")
class SecurityIntegrationTest {
    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> System.getenv("LIFT_TEST_DB_URL"));
        properties.add("spring.flyway.baseline-on-migrate", () -> true);
    }
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired JwtEncoder encoder;
    private final List<Long> ids = new ArrayList<>();
    private long actionId;
    record Account(long id, String token, String username) {}

    @BeforeEach void fixture() {
        actionId = db.queryForObject("SELECT MIN(id) FROM action", Long.class);
    }
    @AfterEach void cleanup() {
        for (Long id : ids) {
            db.update("DELETE FROM coach_member WHERE coach_id=? OR member_id=? OR created_by=?", id, id, id);
        }
        for (Long id : ids) {
            db.update("UPDATE `user` SET active_plan_id=NULL WHERE id=?", id);
            db.update("DELETE FROM record WHERE user_id=?", id);
            db.update("DELETE FROM plan WHERE user_id=?", id);
            db.update("DELETE FROM `user` WHERE id=?", id);
        }
        db.update("DELETE FROM gym WHERE name='stage2_test_other_gym'");
    }
    private Account account(String role) throws Exception {
        String name = "stage2_test_" + UUID.randomUUID().toString().replace("-", "");
        JsonNode login = postJson("/api/auth/login", null,
                Map.of("username", name, "password", "test-password", "role", "ADMIN"), 200);
        long id = login.path("data").path("user").path("id").asLong();
        ids.add(id);
        assertEquals("MEMBER", login.path("data").path("user").path("role").asText());
        assertFalse(login.path("data").path("user").has("password"));
        assertFalse(login.path("data").path("user").has("tokenVersion"));
        if (!role.equals("MEMBER")) db.update("UPDATE `user` SET role=? WHERE id=?", role, id);
        return new Account(id, login.path("data").path("accessToken").asText(), name);
    }
    private JsonNode postJson(String path, String token, Object body, int status) throws Exception {
        var request = post(path).contentType("application/json").content(json.writeValueAsString(body));
        if (token != null) request.header("Authorization", "Bearer " + token);
        return json.readTree(mvc.perform(request).andExpect(status().is(status)).andReturn().getResponse().getContentAsString());
    }
    private JsonNode getJson(String path, String token, int status) throws Exception {
        var request = get(path);
        if (token != null) request.header("Authorization", "Bearer " + token);
        return json.readTree(mvc.perform(request).andExpect(status().is(status)).andReturn().getResponse().getContentAsString());
    }
    private Map<String,Object> planBody() {
        return Map.of("planName", "安全测试计划", "actions", List.of(Map.of("actionId", actionId, "sets", 4, "reps", 8, "sortOrder", 0)));
    }

    @Test void loginIsSanitizedAndProtectedRoutesRequireValidCredentials() throws Exception {
        getJson("/api/plan/list", null, 401);
        getJson("/api/action/list", null, 200);
        var member = account("MEMBER");
        getJson("/api/auth/me", member.token(), 200);
        postJson("/api/auth/login", null, Map.of("username", member.username(), "password", "wrong"), 401);
        postJson("/api/auth/login", null, Map.of("username", "", "password", ""), 400);
        getJson("/api/admin/users", member.token(), 403);
        getJson("/api/coach/members", member.token(), 403);
        getJson("/api/auth/me", "tampered.token.value", 401);
    }
    @Test void planOwnershipAndCurrentPlanAreEnforcedByServer() throws Exception {
        var a = account("MEMBER"); var b = account("MEMBER");
        long plan = postJson("/api/plan/create", a.token(), planBody(), 200).path("data").path("id").asLong();
        assertEquals(a.id(), getJson("/api/plan/detail/" + plan, a.token(), 200).path("data").path("userId").asLong());
        getJson("/api/plan/detail/" + plan, b.token(), 403);
        getJson("/api/plan/list?userId=" + a.id(), b.token(), 403);
        var forged = new HashMap<>(planBody()); forged.put("userId", a.id());
        postJson("/api/plan/create", b.token(), forged, 403);
        postJson("/api/plan/current/" + plan, b.token(), Map.of(), 403);
        assertEquals(plan, getJson("/api/plan/current", a.token(), 200).path("data").path("id").asLong());
        assertTrue(getJson("/api/plan/current", b.token(), 200).path("data").isNull());
        assertEquals(1, getJson("/api/plan/list", a.token(), 200).path("data").size());
    }
    @Test void trainingRecordsUseAuthenticatedOwnerAndRollbackInvalidBatch() throws Exception {
        var a = account("MEMBER"); var b = account("MEMBER");
        var entry = Map.of("actionId", actionId, "weight", 60, "reps", 8, "sets", 4);
        postJson("/api/record/save-batch", a.token(), Map.of("records", List.of(entry)), 200);
        assertEquals(60, getJson("/api/record/last?actionId=" + actionId, a.token(), 200).path("data").path("weight").asInt());
        assertTrue(getJson("/api/record/last?actionId=" + actionId, b.token(), 200).path("data").isNull());
        getJson("/api/record/last?actionId=" + actionId + "&userId=" + a.id(), b.token(), 403);
        postJson("/api/record/save-batch", b.token(), Map.of("userId", a.id(), "records", List.of(entry)), 403);
        postJson("/api/record/save-batch", a.token(), Map.of("records", List.of(entry, Map.of("actionId", 99999999, "weight", 0, "reps", 8, "sets", 4))), 400);
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM record WHERE user_id=?", Integer.class, a.id()));
    }
    @Test void logoutDisableAndRoleChangeInvalidateOldTokens() throws Exception {
        var admin = account("ADMIN"); var member = account("MEMBER");
        postJson("/api/auth/logout", member.token(), Map.of(), 200);
        getJson("/api/auth/me", member.token(), 401);
        String fresh = postJson("/api/auth/login", null, Map.of("username", member.username(), "password", "test-password"), 200).path("data").path("accessToken").asText();
        postJson("/api/admin/user/" + member.id() + "/role", admin.token(), Map.of("role", "COACH"), 200);
        getJson("/api/auth/me", fresh, 401);
        String coach = postJson("/api/auth/login", null, Map.of("username", member.username(), "password", "test-password"), 200).path("data").path("accessToken").asText();
        getJson("/api/coach/members", coach, 200);
        postJson("/api/admin/user/" + member.id() + "/status", admin.token(), Map.of("status", 0), 200);
        getJson("/api/auth/me", coach, 401);
        postJson("/api/auth/login", null, Map.of("username", member.username(), "password", "test-password"), 401);
    }
    @Test void bindingsAreUniqueAndCoachVisibilityEndsAfterTransfer() throws Exception {
        var admin = account("ADMIN"); var first = account("COACH"); var second = account("COACH"); var member = account("MEMBER");
        var bind = Map.of("coachId", first.id(), "memberId", member.id());
        postJson("/api/admin/bind", member.token(), bind, 403);
        postJson("/api/admin/bind", admin.token(), bind, 200);
        postJson("/api/admin/bind", admin.token(), bind, 200);
        getJson("/api/coach/member/" + member.id(), first.token(), 200);
        getJson("/api/coach/member/" + member.id(), second.token(), 403);
        postJson("/api/admin/user/" + first.id() + "/role", admin.token(), Map.of("role", "MEMBER"), 400);
        postJson("/api/admin/bind", admin.token(), Map.of("coachId", second.id(), "memberId", member.id()), 200);
        getJson("/api/coach/member/" + member.id(), first.token(), 403);
        getJson("/api/coach/member/" + member.id(), second.token(), 200);
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM coach_member WHERE member_id=? AND status='ACTIVE'", Integer.class, member.id()));
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM coach_member WHERE member_id=? AND status='ENDED'", Integer.class, member.id()));
        postJson("/api/admin/unbind/" + member.id(), admin.token(), Map.of(), 200);
        getJson("/api/coach/member/" + member.id(), second.token(), 403);
    }
    @Test void crossGymAdministrationIsDenied() throws Exception {
        var admin = account("ADMIN"); var coach = account("COACH"); var member = account("MEMBER");
        db.update("INSERT INTO gym(name) VALUES('stage2_test_other_gym')");
        Long gym = db.queryForObject("SELECT id FROM gym WHERE name='stage2_test_other_gym'", Long.class);
        db.update("UPDATE `user` SET gym_id=? WHERE id=?", gym, member.id());
        postJson("/api/admin/bind", admin.token(), Map.of("coachId", coach.id(), "memberId", member.id()), 403);
        postJson("/api/admin/user/" + member.id() + "/role", admin.token(), Map.of("role", "COACH"), 403);
    }
    @Test void concurrentCoachAssignmentKeepsExactlyOneActiveBinding() throws Exception {
        var admin = account("ADMIN"); var a = account("COACH"); var b = account("COACH"); var member = account("MEMBER");
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            List<Future<?>> futures = new ArrayList<>();
            for (var coach : List.of(a, b)) {
                futures.add(pool.submit(() -> {
                    start.await();
                    postJson("/api/admin/bind", admin.token(), Map.of("coachId", coach.id(), "memberId", member.id()), 200);
                    return null;
                }));
            }
            start.countDown();
            for (var future : futures) future.get(15, TimeUnit.SECONDS);
        }
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM coach_member WHERE member_id=? AND status='ACTIVE'", Integer.class, member.id()));
        assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () ->
                db.update("INSERT INTO coach_member(gym_id,coach_id,member_id,created_by) VALUES(1,?,?,?)", a.id(), member.id(), admin.id()));
    }
    @Test void expiredWrongIssuerAndInvalidVersionTokensAreRejected() throws Exception {
        var member = account("MEMBER");
        for (String variant : List.of("expired", "issuer", "version")) {
            var now = Instant.now();
            var claims = JwtClaimsSet.builder().subject(Long.toString(member.id()))
                    .issuer(variant.equals("issuer") ? "other" : "lift")
                    .issuedAt(now.minusSeconds(600)).expiresAt(variant.equals("expired") ? now.minusSeconds(300) : now.plusSeconds(300))
                    .claim("ver", variant.equals("version") ? "invalid" : 0).build();
            String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
            getJson("/api/auth/me", token, 401);
        }
    }
    @Test void corsAllowsOnlyConfiguredOrigins() throws Exception {
        mvc.perform(options("/api/plan/list").header("Origin", "http://localhost:5180")
                .header("Access-Control-Request-Method", "GET").header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5180"));
        mvc.perform(options("/api/plan/list").header("Origin", "https://untrusted.example")
                .header("Access-Control-Request-Method", "GET")).andExpect(status().isForbidden());
    }
}
