package com.fitness;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "LIFT_TEST_DB_URL", matches = ".*fitness_stage2_test.*")
class BodyIntegrationTest {
    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> System.getenv("LIFT_TEST_DB_URL"));
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    record Account(long id, String token) {}
    final List<Long> ids = new ArrayList<>();
    Account member, other, coach;
    final LocalDate today = LocalDate.now(ZoneId.of("Asia/Shanghai"));

    @BeforeEach
    void setup() throws Exception {
        member = account();
        other = account();
        coach = account();
        db.update("UPDATE user SET role='COACH' WHERE id=?", coach.id());
    }

    Account account() throws Exception {
        var response = call("/api/auth/login", null,
                Map.of("username", "body_" + UUID.randomUUID(), "password", "body-test-password"), 200);
        long id = response.path("user").path("id").asLong();
        ids.add(id);
        return new Account(id, response.path("accessToken").asText());
    }

    JsonNode call(String path, Account account, Object body, int expected) throws Exception {
        var request = body == null ? get(path)
                : post(path).contentType("application/json").content(json.writeValueAsString(body));
        if (account != null) request.header("Authorization", "Bearer " + account.token());
        var response = mvc.perform(request).andReturn().getResponse();
        assertEquals(expected, response.getStatus(), response.getContentAsString());
        return json.readTree(response.getContentAsString()).path("data");
    }

    Map<String, Object> payload(LocalDate date, int version) {
        return new HashMap<>(Map.of("measuredOn", date.toString(), "weight", 72.5,
                "bodyFat", 18.2, "waist", 80, "version", version));
    }

    @AfterEach
    void clean() {
        for (long id : ids) {
            db.update("DELETE FROM body_measurement WHERE user_id=?", id);
            db.update("DELETE FROM coach_member WHERE member_id=? OR coach_id=?", id, id);
        }
        for (long id : ids) db.update("DELETE FROM user WHERE id=?", id);
    }

    @Test
    void measurementHistoryNullsAndBackfill() throws Exception {
        assertTrue(call("/api/body", member, null, 200).path("latest").isNull());
        call("/api/body/save", member, payload(today, 0), 200);
        call("/api/body/save", member, payload(today.minusDays(10), 0), 200);
        var edit = payload(today, 1);
        edit.put("weight", 71.2);
        edit.put("bodyFat", null);
        edit.put("waist", null);
        call("/api/body/save", member, edit, 200);
        var result = call("/api/body?days=30", member, null, 200);
        assertEquals(2, result.path("records").size());
        assertEquals(today.toString(), result.path("latest").path("measuredOn").asText());
        assertTrue(result.path("latest").path("bodyFat").isNull());
        assertEquals(2, result.path("latest").path("version").asInt());
        assertEquals(0, call("/api/body", other, null, 200).path("records").size());
        call("/api/body/save", member, edit, 409);
    }

    @Test
    void validationAndRoleAndCoachBinding() throws Exception {
        call("/api/body", null, null, 401);
        call("/api/body", coach, null, 403);
        call("/api/body?days=8", member, null, 400);
        call("/api/body/save", member, payload(today.plusDays(1), 0), 400);
        call("/api/body/save", member, payload(today.minusDays(365), 0), 400);
        var invalid = payload(today, 0);
        invalid.put("weight", 0);
        call("/api/body/save", member, invalid, 400);
        invalid.put("weight", 70.123);
        call("/api/body/save", member, invalid, 400);
        String coachPath = "/api/coach/member/" + member.id() + "/body";
        call(coachPath, coach, null, 403);
        db.update("INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,?,?,'ACTIVE',?)",
                coach.id(), member.id(), coach.id());
        call("/api/body/save", member, payload(today, 0), 200);
        assertEquals(1, call(coachPath, coach, null, 200).path("records").size());
        call(coachPath, other, null, 403);
        db.update("UPDATE coach_member SET status='ENDED' WHERE member_id=?", member.id());
        call(coachPath, coach, null, 403);
    }

    @Test
    void concurrentSameDayNeverDuplicates() throws Exception {
        var executor = Executors.newFixedThreadPool(2);
        try {
            var tasks = new ArrayList<Callable<Integer>>();
            for (int i = 0; i < 2; i++) {
                tasks.add(() -> mvc.perform(post("/api/body/save")
                        .header("Authorization", "Bearer " + member.token())
                        .contentType("application/json")
                        .content(json.writeValueAsString(payload(today, 0))))
                        .andReturn().getResponse().getStatus());
            }
            var result = executor.invokeAll(tasks);
            var codes = new ArrayList<Integer>();
            for (var response : result) codes.add(response.get());
            Collections.sort(codes);
            assertEquals(List.of(200, 409), codes);
            assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM body_measurement WHERE user_id=?",
                    Integer.class, member.id()));
        } finally {
            executor.shutdownNow();
        }
    }
}
