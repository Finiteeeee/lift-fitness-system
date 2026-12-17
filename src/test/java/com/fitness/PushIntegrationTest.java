package com.fitness;

import com.fasterxml.jackson.databind.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named="LIFT_TEST_DB_URL",matches=".*fitness_stage2_test.*")
class PushIntegrationTest {
    @DynamicPropertySource static void database(DynamicPropertyRegistry p) {
        p.add("spring.datasource.url",()->System.getenv("LIFT_TEST_DB_URL"));
        p.add("spring.flyway.baseline-on-migrate",()->true);
    }
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    record Account(long id,String token,String username) {}
    private final List<Long> ids=new ArrayList<>();
    private Account admin,coach,otherCoach,member,otherMember;
    private long action,oldPlan;
    @BeforeEach void fixtures() throws Exception {
        action=db.queryForObject("SELECT MIN(id) FROM action",Long.class);
        admin=account("ADMIN");coach=account("COACH");otherCoach=account("COACH");member=account("MEMBER");otherMember=account("MEMBER");
        post("/api/admin/bind",admin,Map.of("coachId",coach.id(),"memberId",member.id()),200);
        oldPlan=post("/api/plan/create",member,Map.of("planName","原个人计划","actions",List.of(entry(4))),200).path("id").asLong();
    }
    private Account account(String role) throws Exception {
        String name="push_test_"+UUID.randomUUID().toString().replace("-","");
        JsonNode value=post("/api/auth/login",null,Map.of("username",name,"password","push-test-password"),200);
        long id=value.path("user").path("id").asLong();ids.add(id);
        if(!role.equals("MEMBER"))db.update("UPDATE user SET role=? WHERE id=?",role,id);
        return new Account(id,value.path("accessToken").asText(),name);
    }
    private Map<String,Object> entry(int sets){return Map.of("actionId",action,"sets",sets,"reps",8,"sortOrder",0);}
    private Map<String,Object> payload(long memberId,int sets){return Map.of("memberId",memberId,"planName","教练定制胸部计划","coachNote","注意控制离心阶段","actions",List.of(entry(sets)));}
    private JsonNode post(String path,Account user,Object body,int expected) throws Exception {
        var result=rawPost(path,user,body);assertEquals(expected,result.getResponse().getStatus(),path+": "+result.getResponse().getContentAsString());
        return json.readTree(result.getResponse().getContentAsString()).path("data");
    }
    private MvcResult rawPost(String path,Account user,Object body) throws Exception {
        var request=org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path).contentType("application/json").content(json.writeValueAsString(body));
        if(user!=null)request.header("Authorization","Bearer "+user.token());return mvc.perform(request).andReturn();
    }
    private JsonNode get(String path,Account user,int expected) throws Exception {
        var request=org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path);if(user!=null)request.header("Authorization","Bearer "+user.token());
        var result=mvc.perform(request).andReturn();assertEquals(expected,result.getResponse().getStatus(),path+": "+result.getResponse().getContentAsString());
        return json.readTree(result.getResponse().getContentAsString()).path("data");
    }
    private long send() throws Exception {return post("/api/coach/push",coach,payload(member.id(),4),200).path("id").asLong();}
    private long current(){return db.queryForObject("SELECT active_plan_id FROM user WHERE id=?",Long.class,member.id());}
    @AfterEach void cleanup(){
        String joined=ids.stream().map(String::valueOf).collect(java.util.stream.Collectors.joining(","));if(joined.isEmpty())return;
        db.update("DELETE FROM coach_member WHERE created_by IN ("+joined+")");
        db.update("DELETE FROM plan_push WHERE coach_id IN ("+joined+") OR member_id IN ("+joined+")");
        db.update("UPDATE user SET active_plan_id=NULL WHERE id IN ("+joined+")");
        db.update("DELETE FROM record WHERE user_id IN ("+joined+")");
        db.update("DELETE FROM workout_session WHERE user_id IN ("+joined+")");
        db.update("UPDATE plan SET origin_plan_id=NULL WHERE user_id IN ("+joined+")");
        db.update("DELETE FROM plan WHERE user_id IN ("+joined+")");db.update("DELETE FROM user WHERE id IN ("+joined+")");
    }
    @Test void frozenDeliveryUnreadAndOwnership() throws Exception {
        post("/api/coach/push",member,payload(member.id(),4),403);
        post("/api/coach/push",otherCoach,payload(member.id(),4),403);
        long id=send();var detail=get("/api/push/detail/"+id,member,200);
        long snapshot=detail.path("snapshotPlanId").asLong();
        assertEquals(1,db.queryForObject("SELECT is_frozen FROM plan WHERE id=?",Integer.class,snapshot));
        assertEquals(4,detail.path("actions").get(0).path("sets").asInt());
        post("/api/coach/push",coach,payload(member.id(),6),200);
        assertEquals(4,get("/api/push/detail/"+id,member,200).path("actions").get(0).path("sets").asInt());
        assertEquals(oldPlan,current());assertEquals(2,get("/api/push/unread-count",member,200).asInt());
        get("/api/push/detail/"+id,otherMember,403);post("/api/push/accept/"+id,otherMember,Map.of(),403);
        post("/api/push/read/"+id,member,Map.of(),200);assertEquals(1,get("/api/push/unread-count",member,200).asInt());
        assertEquals(0,get("/api/push/list",otherMember,200).path("total").asInt());
        assertEquals(2,get("/api/coach/push/history",coach,200).path("total").asInt());
        post("/api/plan/current/"+snapshot,coach,Map.of(),400);
    }
    @Test void acceptCopiesOnceAndRetryDoesNotResetAnotherCurrentPlan() throws Exception {
        long id=send();long accepted=post("/api/push/accept/"+id,member,Map.of(),200).path("acceptedPlanId").asLong();
        assertEquals(accepted,current());assertEquals(member.id(),db.queryForObject("SELECT user_id FROM plan WHERE id=?",Long.class,accepted));
        assertEquals(0,db.queryForObject("SELECT is_frozen FROM plan WHERE id=?",Integer.class,accepted));
        post("/api/plan/current/"+oldPlan,member,Map.of(),200);
        assertEquals(accepted,post("/api/push/accept/"+id,member,Map.of(),200).path("acceptedPlanId").asLong());
        assertEquals(oldPlan,current());post("/api/push/reject/"+id,member,Map.of(),409);
        assertEquals("ACCEPTED",get("/api/coach/push/history",coach,200).path("items").get(0).path("status").asText());
    }
    @Test void rejectionPreservesCurrentPlanAndOriginalReason() throws Exception {
        long id=send();post("/api/push/reject/"+id,member,Map.of("reason","暂时没有器械"),200);
        assertEquals(oldPlan,current());post("/api/push/reject/"+id,member,Map.of("reason","不能覆盖原反馈"),200);
        assertEquals("暂时没有器械",get("/api/push/detail/"+id,member,200).path("rejectReason").asText());
        post("/api/push/accept/"+id,member,Map.of(),409);
        assertEquals(1,db.queryForObject("SELECT COUNT(*) FROM plan WHERE user_id=?",Integer.class,member.id()));
    }
    @RepeatedTest(3) void concurrentAcceptOnlyCreatesOnePersonalCopy() throws Exception {
        long id=send();var results=race(()->rawPost("/api/push/accept/"+id,member,Map.of()),()->rawPost("/api/push/accept/"+id,member,Map.of()));
        for(var result:results)assertEquals(200,result.getResponse().getStatus());
        assertEquals(2,db.queryForObject("SELECT COUNT(*) FROM plan WHERE user_id=?",Integer.class,member.id()));
        long a=json.readTree(results.get(0).getResponse().getContentAsString()).path("data").path("acceptedPlanId").asLong();
        assertEquals(a,current());assertEquals(a,json.readTree(results.get(1).getResponse().getContentAsString()).path("data").path("acceptedPlanId").asLong());
    }
    @RepeatedTest(3) void acceptRejectRaceHasOneOutcome() throws Exception {
        long id=send();var results=race(()->rawPost("/api/push/accept/"+id,member,Map.of()),()->rawPost("/api/push/reject/"+id,member,Map.of("reason","时间不合适")));
        assertEquals(List.of(200,409),results.stream().map(r->r.getResponse().getStatus()).sorted().toList());
        String status=db.queryForObject("SELECT status FROM plan_push WHERE id=?",String.class,id);
        assertTrue(Set.of("ACCEPTED","REJECTED").contains(status));
        if(status.equals("REJECTED"))assertEquals(oldPlan,current());
    }
    @RepeatedTest(3) void transferAndAcceptSerializeWithoutOrphanPlans() throws Exception {
        long id=send();var results=race(()->rawPost("/api/push/accept/"+id,member,Map.of()),()->rawPost("/api/admin/bind",admin,Map.of("coachId",otherCoach.id(),"memberId",member.id())));
        assertEquals(200,results.get(1).getResponse().getStatus());
        String status=db.queryForObject("SELECT status FROM plan_push WHERE id=?",String.class,id);
        assertTrue(Set.of("ACCEPTED","CANCELLED").contains(status));
        assertEquals(status.equals("ACCEPTED")?200:409,results.get(0).getResponse().getStatus());
        if(status.equals("CANCELLED"))assertEquals(oldPlan,current());
        post("/api/coach/push",coach,payload(member.id(),4),403);
    }
    @Test void unbindExpiryAndBadActionsAreHandled() throws Exception {
        long before=db.queryForObject("SELECT COUNT(*) FROM plan WHERE user_id=?",Long.class,coach.id());
        var invalid=new HashMap<>(payload(member.id(),4));invalid.put("actions",List.of(Map.of("actionId",99999999,"sets",4,"reps",8,"sortOrder",0)));
        post("/api/coach/push",coach,invalid,400);assertEquals(before,db.queryForObject("SELECT COUNT(*) FROM plan WHERE user_id=?",Long.class,coach.id()));
        long id=send();db.update("UPDATE plan_push SET expires_at=DATE_SUB(NOW(),INTERVAL 1 DAY) WHERE id=?",id);
        assertEquals("EXPIRED",get("/api/push/list",member,200).path("items").get(0).path("status").asText());
        post("/api/push/accept/"+id,member,Map.of(),409);
        long pending=send();post("/api/admin/unbind/"+member.id(),admin,Map.of(),200);
        assertEquals("CANCELLED",get("/api/push/detail/"+pending,member,200).path("status").asText());
        post("/api/push/accept/"+pending,member,Map.of(),409);assertEquals(oldPlan,current());
    }
    @Test void dashboardUsesDistinctTrainingDaysAndFollowUps() throws Exception {
        post("/api/admin/bind",admin,Map.of("coachId",coach.id(),"memberId",otherMember.id()),200);
        for(int i=0;i<3;i++)db.update("INSERT INTO record(user_id,action_id,weight,reps,sets,train_date) VALUES(?,?,60,8,4,CURDATE())",member.id(),action);
        db.update("INSERT INTO record(user_id,action_id,weight,reps,sets,train_date) VALUES(?,?,60,8,4,DATE_SUB(CURDATE(),INTERVAL 8 DAY))",otherMember.id(),action);
        // Legacy records do not make a member active; only completed sessions do.
        assertEquals(0,get("/api/coach/dashboard",coach,200).path("activeMembers7").asInt());
        db.update("INSERT INTO workout_session(user_id,started_at,completed_at,status,request_id) VALUES(?,NOW(),NOW(),'COMPLETED','dashboard-complete')",member.id());
        db.update("INSERT INTO workout_session(user_id,started_at,status,request_id) VALUES(?,NOW(),'IN_PROGRESS','dashboard-draft')",otherMember.id());
        var dashboard=get("/api/coach/dashboard",coach,200);
        assertEquals(2,dashboard.path("totalMembers").asInt());assertEquals(1,dashboard.path("activeMembers7").asInt());
        assertEquals(1,dashboard.path("followUps").size());assertEquals(otherMember.id(),dashboard.path("followUps").get(0).path("id").asLong());
        assertEquals(1,dashboard.path("activity").get(6).path("members").asInt());
        assertEquals(3,get("/api/coach/member/"+member.id(),coach,200).path("records").size());
        get("/api/coach/member/"+member.id(),otherCoach,403);
    }
    @Test void managementLoginNeverRegistersUnknownOrMemberAccounts() throws Exception {
        String unknown="portal_unknown_"+UUID.randomUUID().toString().replace("-","");
        post("/api/auth/login",null,Map.of("username",unknown,"password","push-test-password","client","coach-web"),401);
        assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM user WHERE username=?",Integer.class,unknown));
        post("/api/auth/login",null,Map.of("username",member.username(),"password","push-test-password","client","coach-web"),403);
        post("/api/auth/login",null,Map.of("username",coach.username(),"password","push-test-password","client","coach-web"),200);
    }
    private List<MvcResult> race(Callable<MvcResult> first,Callable<MvcResult> second) throws Exception {
        var start=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(2)){
            var a=pool.submit(()->{start.await();return first.call();});var b=pool.submit(()->{start.await();return second.call();});
            start.countDown();return List.of(a.get(15,TimeUnit.SECONDS),b.get(15,TimeUnit.SECONDS));
        }
    }
}
