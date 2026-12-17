package com.fitness;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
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
class PerformanceIntegrationTest {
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

    @BeforeEach
    void setup() throws Exception {
        member = account();
        other = account();
        coach = account();
        db.update("UPDATE user SET role='COACH' WHERE id=?", coach.id());
    }

    Account account() throws Exception {
        var response = call("/api/auth/login", null,
                Map.of("username", "performance_" + UUID.randomUUID(), "password", "body-test-password"), 200);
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

    @AfterEach
    void clean() {
        for (long id : ids) {
            db.update("DELETE FROM record WHERE user_id=?", id);
            db.update("DELETE FROM workout_session WHERE user_id=?", id);
            db.update("DELETE FROM coach_member WHERE member_id=? OR coach_id=?", id, id);
        }
        for (long id : ids) db.update("DELETE FROM user WHERE id=?", id);
    }


    long session(String status,int days) {
        String key=UUID.randomUUID().toString();
        db.update("INSERT INTO workout_session(user_id,started_at,completed_at,status,request_id,record_format) VALUES(?,DATE_SUB(NOW(),INTERVAL ? DAY),DATE_SUB(NOW(),INTERVAL ? DAY),?,?,'SET')",member.id(),days,days,status,key);
        return db.queryForObject("SELECT id FROM workout_session WHERE user_id=? AND request_id=?",Long.class,member.id(),key);
    }
    long action(){return db.queryForObject("SELECT MIN(id) FROM action",Long.class);}
    void set(long session,int number,String mode,int weight,int reps,int seconds,boolean completed){
        db.update("INSERT INTO workout_set(session_id,action_id,client_set_id,set_number,record_mode,weight,reps,duration_seconds,completed) VALUES(?,?,?,?,?,?,?,?,?)",session,action(),UUID.randomUUID().toString(),number,mode,weight,reps,seconds,completed);
    }
    @Test void representativeSetIsRealAndBestUsesEntireHistory() throws Exception {
        long old=session("COMPLETED",90);set(old,1,"WEIGHT_REPS",80,2,0,true);set(old,2,"WEIGHT_REPS",50,15,0,true);
        long latest=session("COMPLETED",0);set(latest,1,"WEIGHT_REPS",60,8,0,true);set(latest,2,"WEIGHT_REPS",60,10,0,true);set(latest,3,"WEIGHT_REPS",200,10,0,false);
        long draft=session("IN_PROGRESS",0);set(draft,1,"WEIGHT_REPS",300,1,0,true);
        String path="/api/stats/action/"+action();
        var data=call(path,member,null,200);
        assertEquals(60,data.path("latest").path("weight").asInt());assertEquals(10,data.path("latest").path("reps").asInt());
        assertEquals(2,data.path("latest").path("completedSets").asInt());
        assertEquals(80,data.path("previous").path("weight").asInt());assertEquals(2,data.path("best").path("reps").asInt());
        assertTrue(call(path,other,null,200).path("latest").isNull());
        assertEquals(1,call("/api/stats/actions",member,null,200).size());
        var trend=call("/api/stats/me",member,null,200).path("trend");
        assertEquals(1,trend.get(6).path("sessions").asInt());
        assertEquals(1080,trend.get(6).path("volume").asInt());
        for(int i=0;i<31;i++){long id=session("COMPLETED",i+20);set(id,1,"WEIGHT_REPS",40,8,0,true);}
        data=call(path,member,null,200);assertEquals(30,data.path("history").size());assertEquals(80,data.path("best").path("weight").asInt());
    }
    @Test void modesAndCoachPermissionsStaySeparate() throws Exception {
        long id=session("COMPLETED",0);set(id,1,"REPS_ONLY",0,15,0,true);set(id,2,"DURATION",0,0,90,true);
        var base="/api/stats/action/"+action();
        assertEquals(15,call(base+"?mode=REPS_ONLY",member,null,200).path("best").path("reps").asInt());
        assertEquals(90,call(base+"?mode=DURATION",member,null,200).path("best").path("durationSeconds").asInt());
        assertTrue(call(base,member,null,200).path("latest").isNull());
        call(base+"?mode=INVALID",member,null,400);call(base,null,null,401);call(base,coach,null,403);
        String coachPath="/api/coach/member/"+member.id()+"/performance";
        call(coachPath,coach,null,403);
        db.update("INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,?,?,'ACTIVE',?)",coach.id(),member.id(),coach.id());
        assertEquals(2,call(coachPath,coach,null,200).size());
        assertEquals(90,call(coachPath+"/"+action()+"?mode=DURATION",coach,null,200).path("latest").path("durationSeconds").asInt());
        db.update("UPDATE coach_member SET status='ENDED' WHERE member_id=?",member.id());
        call(coachPath,coach,null,403);
    }
    @Test void legacyRowsWithoutSessionNeverBecomePerformanceAndSummariesStaySeparate() throws Exception {
        db.update("INSERT INTO record(user_id,action_id,weight,reps,sets,train_date) VALUES(?,?,100,10,4,CURDATE())",member.id(),action());
        assertEquals(0,call("/api/stats/actions",member,null,200).size());
        long id=session("COMPLETED",0);
        db.update("UPDATE workout_session SET record_format='SUMMARY' WHERE id=?",id);
        db.update("INSERT INTO record(user_id,action_id,session_id,weight,reps,sets,train_date) VALUES(?,?,?,60,8,4,CURDATE())",member.id(),action(),id);
        assertTrue(call("/api/stats/action/"+action(),member,null,200).path("latest").isNull());
        assertEquals(4,call("/api/stats/action/"+action()+"?mode=SUMMARY",member,null,200).path("latest").path("completedSets").asInt());
        long modern=session("COMPLETED",0);set(modern,1,"WEIGHT_REPS",65,8,0,true);
        assertEquals("WEIGHT_REPS",call("/api/stats/actions",member,null,200).get(0).path("mode").asText());
    }

}
