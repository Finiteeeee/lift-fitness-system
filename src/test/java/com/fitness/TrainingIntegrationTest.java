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

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named="LIFT_TEST_DB_URL",matches=".*fitness_stage2_test.*")
class TrainingIntegrationTest {
    @DynamicPropertySource static void database(DynamicPropertyRegistry p) {
        p.add("spring.datasource.url",()->System.getenv("LIFT_TEST_DB_URL"));
    }
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    record Account(long id,String token) {}
    private final List<Long> ids=new ArrayList<>();
    private Account member,other,coach;
    private long plan,action;
    private final List<Long> modeActions=new ArrayList<>();
    @BeforeEach void setup() throws Exception {
        member=account("MEMBER");other=account("MEMBER");coach=account("COACH");
        action=db.queryForObject("SELECT MIN(id) FROM action",Long.class);
        plan=call("/api/plan/create",member,Map.of("planName","训练场次验证","actions",List.of(Map.of("actionId",action,"sets",4,"reps",8,"sortOrder",0))),200).path("id").asLong();
        db.update("INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,?,?,'ACTIVE',?)",coach.id(),member.id(),coach.id());
    }
    private Account account(String role) throws Exception {
        var value=call("/api/auth/login",null,Map.of("username","training_test_"+UUID.randomUUID().toString().replace("-",""),"password","training-test-password"),200);
        long id=value.path("user").path("id").asLong();ids.add(id);
        db.update("UPDATE user SET role=? WHERE id=?",role,id);
        return new Account(id,value.path("accessToken").asText());
    }
    private JsonNode call(String path,Account account,Object body,int status) throws Exception {
        var req=body==null?org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path):org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path).contentType("application/json").content(json.writeValueAsString(body));
        if(account!=null)req.header("Authorization","Bearer "+account.token());
        var res=mvc.perform(req).andReturn().getResponse();
        assertEquals(status,res.getStatus(),path+": "+res.getContentAsString());return json.readTree(res.getContentAsString()).path("data");
    }
    private long start(String key) throws Exception {
        return call("/api/workout/start",member,Map.of("planId",plan,"requestId",key),200).path("id").asLong();
    }
    @Test void memberCanReplaceSavedPlanActionsWithoutChangingCurrentSelection() throws Exception {
        long second = db.queryForObject("SELECT MIN(id) FROM action WHERE id > ?", Long.class, action);
        call("/api/plan/current/actions", member,
                Map.of("expectedPlanId", plan, "actionId", second, "sets", 3, "reps", 8), 200);
        long session = start("edit-plan-history");
        String snapshot = db.queryForObject("SELECT plan_snapshot FROM workout_session WHERE id=?", String.class, session);
        var changed = Map.of("planName", "已修改", "actions",
                List.of(Map.of("actionId", action, "sets", 2, "reps", 9, "sortOrder", 0)));
        call("/api/plan/update/" + plan, other, changed, 403);
        call("/api/plan/update/" + plan, member, Map.of("planName", "空计划", "actions", List.of()), 400);
        long active = call("/api/plan/create", member, changed, 200).path("id").asLong();
        assertEquals(plan, call("/api/plan/update/" + plan, member, changed, 200).path("id").asLong());
        var detail = call("/api/plan/detail/" + plan, member, null, 200);
        assertEquals("已修改", detail.path("planName").asText());
        assertEquals(1, detail.path("actions").size());
        assertEquals(2, detail.path("actions").get(0).path("sets").asInt());
        assertEquals(active, call("/api/plan/current", member, null, 200).path("id").asLong());
        assertEquals(snapshot, db.queryForObject("SELECT plan_snapshot FROM workout_session WHERE id=?", String.class, session));
    }
    private Map<String,Object> completion(long id,int weight) {
        return Map.of("sessionId",id,"records",List.of(Map.of("actionId",action,"weight",weight,"sets",4,"reps",8)));
    }
    @AfterEach void clean() {
        String list=ids.stream().map(String::valueOf).collect(java.util.stream.Collectors.joining(","));
        if(list.isEmpty())return;
        db.update("DELETE FROM coach_member WHERE coach_id IN ("+list+")");
        db.update("DELETE FROM plan_push WHERE coach_id IN ("+list+") OR member_id IN ("+list+")");
        db.update("DELETE FROM record WHERE user_id IN ("+list+")");
        db.update("DELETE FROM workout_session WHERE user_id IN ("+list+")");
        db.update("UPDATE user SET active_plan_id=NULL WHERE id IN ("+list+")");
        db.update("UPDATE plan SET origin_plan_id=NULL WHERE user_id IN ("+list+")");
        db.update("DELETE FROM plan WHERE user_id IN ("+list+")");
        db.update("DELETE FROM recommendation WHERE member_id IN ("+list+") OR requested_by IN ("+list+")");
        db.update("DELETE FROM user WHERE id IN ("+list+")");
        modeActions.forEach(id->db.update("DELETE FROM action WHERE id=?",id));
    }
    @Test void completedSessionsAggregateWithoutCountingLegacyOrIncompleteWorkouts() throws Exception {
        db.update("INSERT INTO record(user_id,action_id,weight,reps,sets,train_date) VALUES(?,?,100,10,10,CURDATE())",member.id(),action);
        start("incomplete_123");
        assertEquals(0,call("/api/stats/me",member,null,200).path("completedSessions").asLong());
        long first=start("completed_123"); assertEquals(first,start("completed_123"));
        call("/api/workout/complete",member,completion(first,60),200);
        call("/api/workout/complete",member,completion(first,60),200);
        call("/api/workout/complete",member,completion(first,70),409);
        long second=start("completed_456");call("/api/workout/complete",member,completion(second,20),200);
        var stats=call("/api/stats/me",member,null,200);
        assertEquals(1,stats.path("trainingDays").asInt());assertEquals(2,stats.path("completedSessions").asInt());
        assertEquals(2560,stats.path("totalVolume").asInt());assertEquals(1,stats.path("legacyRecords").asInt());
        assertEquals(7,stats.path("trend").size());assertEquals(2560,stats.path("trend").get(6).path("volume").asInt());
        assertEquals(0,call("/api/stats/me",other,null,200).path("totalVolume").asInt());
    }
    @Test void trendUsesCompletionDateAndFillsMissingDays() throws Exception {
        long id=start("oldsession_123");call("/api/workout/complete",member,completion(id,10),200);
        db.update("UPDATE workout_session SET started_at=DATE_SUB(NOW(),INTERVAL 2 DAY),completed_at=DATE_SUB(NOW(),INTERVAL 2 DAY) WHERE id=?",id);
        var stats=call("/api/stats/me",member,null,200);
        assertEquals(320,stats.path("trend").get(4).path("volume").asInt());assertEquals(0,stats.path("trend").get(6).path("volume").asInt());
        var ranking=call("/api/coach/stats",coach,null,200).path("ranking");
        assertEquals(1,ranking.size());assertEquals(member.id(),ranking.get(0).path("memberId").asLong());
        assertEquals(1,ranking.get(0).path("completedSessions7").asInt());
    }
    @Test void ownershipAndInvalidEntriesCannotWritePartialData() throws Exception {
        call("/api/workout/start",other,Map.of("planId",plan,"requestId","notmine_123"),403);
        long id=start("badinput_123");
        call("/api/workout/complete",other,completion(id,10),403);
        call("/api/workout/complete",member,completion(id,-1),400);
        call("/api/workout/complete",member,Map.of("sessionId",id,"records",List.of(Map.of("actionId",999999,"weight",10,"sets",1,"reps",1))),400);
        assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM record WHERE session_id=?",Integer.class,id));
        assertEquals("IN_PROGRESS",db.queryForObject("SELECT status FROM workout_session WHERE id=?",String.class,id));
        call("/api/coach/stats",member,null,403);call("/api/stats/me",coach,null,403);
    }
    @RepeatedTest(3) void concurrentCompletionCountsOnce() throws Exception {
        long id=start("concurrent_123");var pool=Executors.newFixedThreadPool(2);var gate=new CountDownLatch(1);
        try {
            Callable<JsonNode> job=()->{gate.await();return call("/api/workout/complete",member,completion(id,60),200);};
            var a=pool.submit(job);var b=pool.submit(job);gate.countDown();
            assertEquals(a.get(15,TimeUnit.SECONDS).path("id"),b.get(15,TimeUnit.SECONDS).path("id"));
            assertEquals(1,db.queryForObject("SELECT COUNT(*) FROM record WHERE session_id=?",Integer.class,id));
        } finally {pool.shutdownNow();}
    }
    @Test void profileChoicesAreAuthenticatedAndKnownToTheRuleEngine() throws Exception {
        call("/api/profile/options",null,null,401);
        call("/api/profile/options",coach,null,403);
        var options=call("/api/profile/options",member,null,200);
        assertEquals(7,options.path("weeklyDays").size());
        assertEquals(3,options.path("levels").size());
        var equipment=new LinkedHashSet<String>();
        options.path("equipmentGroups").forEach(group->group.path("items").forEach(item->equipment.add(item.asText())));
        for(var preset:options.path("equipmentPresets")) for(var item:preset.path("items")) assertTrue(equipment.contains(item.asText()));
        call("/api/profile",member,Map.of("goal","增肌","fitnessLevel","BEGINNER","weeklyTrainingDays",3,
            "availableEquipment",String.join("、",equipment),"trainingLimitations","无"),200);
        assertFalse(call("/api/recommend/plan",member,Map.of(),200).path("actions").isEmpty());
    }
    @Test void profileKeepsLegacyTextAndCoachSeesSelectedRestrictionsWithoutUnsafeRecommendations() throws Exception {
        var p=Map.of("goal","减脂","fitnessLevel","INTERMEDIATE","weeklyTrainingDays",4,
            "availableEquipment","哑铃、弹力带","trainingLimitations","关注部位：肩部、膝部；补充：先联系我");
        call("/api/profile",member,p,200);
        assertEquals(json.valueToTree(p),call("/api/profile",member,null,200));
        var detail=call("/api/coach/member/"+member.id(),coach,null,200);
        assertEquals(p.get("availableEquipment"),detail.path("availableEquipment").asText());
        assertEquals(p.get("trainingLimitations"),detail.path("trainingLimitations").asText());
        assertTrue(call("/api/recommend/plan",coach,Map.of("memberId",member.id()),200).path("actions").isEmpty());
        assertNotEquals(p.get("availableEquipment"),call("/api/profile",other,null,200).path("availableEquipment").asText());
        for(String field:List.of("goal","fitnessLevel","weeklyTrainingDays","availableEquipment","trainingLimitations")) {
            var invalid=new HashMap<String,Object>(p);
            invalid.put(field,field.equals("weeklyTrainingDays")?8:field.equals("availableEquipment")?"、，；":"");
            call("/api/profile",member,invalid,400);
            assertEquals(json.valueToTree(p),call("/api/profile",member,null,200));
        }
    }
    @Test void curatedCatalogHas48ChineseActionsAndPreservesOriginalIdentifiers() throws Exception {
        var catalog=call("/api/action/list",null,null,200);
        assertEquals(48,catalog.size());
        var tags=Set.of("胸","背","腿","肩","手臂","核心");
        var equipment=new HashSet<String>();
        call("/api/profile/options",member,null,200).path("equipmentGroups").forEach(group->group.path("items").forEach(item->equipment.add(item.asText())));
        var names=List.of("卧推","上斜哑铃卧推","哑铃飞鸟","深蹲","硬拉","引体向上","高位下拉","坐姿划船","哑铃侧平举","杠铃弯举","绳索下压","平板支撑");
        for(var a:catalog) {
            assertTrue(a.path("name").asText().matches("[\\p{IsHan}]+"));
            assertTrue(tags.contains(a.path("targetMuscle").asText()));
            assertTrue(equipment.contains(a.path("equipment").asText()));
            if(a.path("id").asLong()<=12)assertEquals(names.get(a.path("id").asInt()-1),a.path("name").asText());
            var guide=call("/api/action/detail/"+a.path("id").asLong(),null,null,200);
            assertTrue(guide.path("steps").size()>=2);
            for(String item:a.path("requiredEquipment").asText().split("、"))if(!item.isEmpty())assertTrue(equipment.contains(item));
        }
        call("/api/action/detail/999999999",null,null,404);
        call("/api/action/detail/0",null,null,400);
    }
    private long extraCatalogAction() {return db.queryForObject("SELECT MAX(id) FROM action WHERE catalog_key IS NOT NULL",Long.class);}
    private Map<String,Object> addition(long actionId){return Map.of("expectedPlanId",plan,"actionId",actionId,"sets",3,"reps",30);}
    @Test void addingAnActionIsIdempotentAndCannotRewriteAnExistingWorkoutSnapshot() throws Exception {
        long session=start("append_snapshot_123");
        var frozen=db.queryForObject("SELECT plan_snapshot FROM workout_session WHERE id=?",String.class,session);
        long extra=extraCatalogAction();
        assertTrue(call("/api/plan/current/actions",member,addition(extra),200).path("added").asBoolean());
        assertFalse(call("/api/plan/current/actions",member,addition(extra),200).path("added").asBoolean());
        assertEquals(2,call("/api/plan/current",member,null,200).path("actions").size());
        assertEquals(1,call("/api/workout/state/"+session,member,null,200).path("plan").path("actions").size());
        assertEquals(frozen,db.queryForObject("SELECT plan_snapshot FROM workout_session WHERE id=?",String.class,session));
        assertEquals(1,db.queryForObject("SELECT COUNT(*) FROM plan_detail WHERE plan_id=? AND action_id=?",Integer.class,plan,extra));
        assertEquals(30,db.queryForObject("SELECT reps FROM plan_detail WHERE plan_id=? AND action_id=?",Integer.class,plan,extra));
    }
    @Test void staleCurrentPlanAndInvalidOrForbiddenRequestsDoNotAppend() throws Exception {
        var request=addition(extraCatalogAction());
        call("/api/plan/current/actions",null,request,401);
        call("/api/plan/current/actions",other,request,409);
        call("/api/plan/current/actions",coach,request,403);
        for(String field:List.of("sets","reps","actionId")) {
            var invalid=new HashMap<String,Object>(request);invalid.put(field,field.equals("actionId")?999999999:0);
            call("/api/plan/current/actions",member,invalid,400);
        }
        db.update("UPDATE user SET active_plan_id=NULL WHERE id=?",member.id());
        call("/api/plan/current/actions",member,request,409);
        db.update("UPDATE user SET active_plan_id=? WHERE id=?",plan,member.id());
        db.update("UPDATE plan SET is_frozen=1 WHERE id=?",plan);
        call("/api/plan/current/actions",member,request,403);
        assertEquals(1,db.queryForObject("SELECT COUNT(*) FROM plan_detail WHERE plan_id=?",Integer.class,plan));
    }
    @Test void concurrentAddsWriteOnePlanDetail() throws Exception {
        var pool=Executors.newFixedThreadPool(2);var gate=new CountDownLatch(1);long extra=extraCatalogAction();
        Callable<JsonNode> job=()->{gate.await();return call("/api/plan/current/actions",member,addition(extra),200);};
        try {var a=pool.submit(job);var b=pool.submit(job);gate.countDown();assertNotEquals(a.get().path("added").asBoolean(),b.get().path("added").asBoolean());}
        finally{pool.shutdownNow();}
        assertEquals(1,db.queryForObject("SELECT COUNT(*) FROM plan_detail WHERE plan_id=? AND action_id=?",Integer.class,plan,extra));
    }
    @Test void profileAndRecommendationEnforceBoundMemberAccess() throws Exception {
        var profile=Map.of("goal","增肌","fitnessLevel","INTERMEDIATE","weeklyTrainingDays",3,"availableEquipment","杠铃、哑铃、训练凳、深蹲架","trainingLimitations","无");
        call("/api/profile",member,profile,200);
        var result=call("/api/recommend/plan",coach,Map.of("memberId",member.id()),200);
        assertEquals("lift-rule-v1",result.path("ruleVersion").asText());assertFalse(result.path("actions").isEmpty());
        call("/api/recommend/plan",coach,Map.of("memberId",other.id()),403);
        call("/api/recommend/plan",other,Map.of("memberId",member.id()),403);
        call("/api/recommend/plan",member,Map.of(),200);
        var restricted=new HashMap<String,Object>(profile);restricted.put("trainingLimitations","肩部不适");
        call("/api/profile",member,restricted,200);
        assertTrue(call("/api/recommend/plan",coach,Map.of("memberId",member.id()),200).path("actions").isEmpty());
    }
    @Test void ruleSnapshotSurvivesCoachEditsAndAcceptance() throws Exception {
        call("/api/profile",member,Map.of("goal","增肌","fitnessLevel","INTERMEDIATE","weeklyTrainingDays",3,
                "availableEquipment","杠铃、训练凳、深蹲架、哑铃","trainingLimitations","无"),200);
        var result=call("/api/recommend/plan",coach,Map.of("memberId",member.id()),200);
        long run=result.path("recommendationId").asLong(); assertTrue(run>0);
        String input=db.queryForObject("SELECT input_snapshot FROM recommendation WHERE id=?",String.class,run);
        assertFalse(input.contains("password"));assertFalse(input.contains("token"));assertTrue(input.contains("fitnessLevel"));
        var suggested=result.path("actions").get(0);
        var body=Map.of("memberId",member.id(),"planName","教练干预后的计划","coachNote","教练人工调整","recommendationId",run,
                "actions",List.of(Map.of("actionId",suggested.path("actionId").asLong(),"sets",5,"reps",7,"sortOrder",0)));
        var push=call("/api/coach/push",coach,body,200);
        var accepted=call("/api/push/accept/"+push.path("id").asLong(),member,Map.of(),200);
        assertEquals(run,db.queryForObject("SELECT recommendation_id FROM plan WHERE id=?",Long.class,accepted.path("acceptedPlanId").asLong()));
        var original=json.readTree(db.queryForObject("SELECT result_snapshot FROM recommendation WHERE id=?",String.class,run));
        assertEquals(3,original.path("actions").get(0).path("sets").asInt());
        assertEquals(5,accepted.path("actions").get(0).path("sets").asInt());
        long foreignRun=call("/api/recommend/plan",other,Map.of(),200).path("recommendationId").asLong();
        var forged=new HashMap<String,Object>(body);forged.put("recommendationId",foreignRun);
        call("/api/coach/push",coach,forged,403);
    }
    @Test void historyIncludesOnlyCompletedSessionsAndMatchesStats() throws Exception {
        assertEquals(0,call("/api/workout/history",member,null,200).path("total").asLong());
        call("/api/record/save-batch",member,Map.of("records",List.of(Map.of("actionId",action,"weight",10,"sets",1,"reps",1))),200);
        long id=start("history_case_1");
        assertEquals(0,call("/api/workout/history",member,null,200).path("total").asLong());
        call("/api/workout/detail/"+id,member,null,403);
        call("/api/workout/complete",member,completion(id,60),200);
        var history=call("/api/workout/history",member,null,200);
        assertEquals(1,history.path("total").asInt());
        var item=history.path("items").get(0);
        assertEquals(id,item.path("id").asLong()); assertEquals(1920,item.path("totalVolume").asInt());
        assertEquals(1,item.path("actionCount").asInt()); assertTrue(item.path("snapshotAvailable").asBoolean());
        assertEquals(call("/api/stats/me",member,null,200).path("totalVolume").decimalValue(),item.path("totalVolume").decimalValue());
        assertEquals(60,call("/api/workout/detail/"+id,member,null,200).path("records").get(0).path("weight").asInt());
    }
    @Test void historyPaginationHasStableOrderForEqualTimesAndValidatesBounds() throws Exception {
        var sessionIds=new ArrayList<Long>();
        for(int i=0;i<3;i++){ long id=start("history_page_"+i); call("/api/workout/complete",member,completion(id,10),200); sessionIds.add(id); }
        db.update("UPDATE workout_session SET completed_at='2026-01-01 12:00:00' WHERE user_id=?",member.id());
        var first=call("/api/workout/history?page=1&pageSize=2",member,null,200);
        var second=call("/api/workout/history?page=2&pageSize=2",member,null,200);
        assertEquals(3,first.path("total").asInt()); assertEquals(2,first.path("items").size());
        assertEquals(sessionIds.get(2).longValue(),first.path("items").get(0).path("id").asLong());
        assertEquals(sessionIds.get(0).longValue(),second.path("items").get(0).path("id").asLong());
        assertTrue(call("/api/workout/history?page=3&pageSize=2",member,null,200).path("items").isEmpty());
        call("/api/workout/history?page=0",member,null,400);call("/api/workout/history?pageSize=51",member,null,400);
        call("/api/workout/history?page=100001",member,null,400);call("/api/workout/detail/0",member,null,400);
    }
    @Test void trainingHistoryFreezesNamePrescriptionAndActionOrderAtStart() throws Exception {
        long id=start("history_snapshot_1");
        String originalName=db.queryForObject("SELECT name FROM action WHERE id=?",String.class,action);
        try {
            db.update("UPDATE plan SET plan_name='以后修改的计划' WHERE id=?",plan);
            db.update("UPDATE action SET name='以后修改的动作' WHERE id=?",action);
            db.update("UPDATE plan_detail SET sets=9,reps=9 WHERE plan_id=?",plan);
            call("/api/workout/complete",member,completion(id,20),200);
            var detail=call("/api/workout/detail/"+id,member,null,200);
            assertEquals("训练场次验证",detail.path("session").path("planName").asText());
            var record=detail.path("records").get(0);
            assertEquals(originalName,record.path("actionName").asText());
            assertEquals(4,record.path("plannedSets").asInt());assertEquals(8,record.path("plannedReps").asInt());
            assertEquals(640,record.path("volume").asInt());
            assertFalse(call("/api/workout/start",member,Map.of("planId",plan,"requestId","history_snapshot_1"),200).has("planSnapshot"));
        } finally { db.update("UPDATE action SET name=? WHERE id=?",originalName,action); }
    }
    @Test void oldSessionsAreReadableWithoutInventingHistoricalPrescriptions() throws Exception {
        long id=start("history_legacy_1");call("/api/workout/complete",member,completion(id,10),200);
        db.update("UPDATE workout_session SET plan_snapshot=NULL WHERE id=?",id);
        var result=call("/api/workout/detail/"+id,member,null,200);
        assertFalse(result.path("session").path("snapshotAvailable").asBoolean());
        assertTrue(result.path("records").get(0).path("plannedSets").isNull());
        assertEquals(320,result.path("session").path("totalVolume").asInt());
    }
    @Test void historyRespectsOwnerRoleBindingAndUnbindingForEveryPageAndDetail() throws Exception {
        long id=start("history_access_1");call("/api/workout/complete",member,completion(id,10),200);
        assertEquals(0,call("/api/workout/history",other,null,200).path("total").asInt());
        call("/api/workout/detail/"+id,other,null,403);call("/api/workout/history",coach,null,403);
        String base="/api/coach/member/"+member.id();
        assertEquals(1,call(base+"/workouts",coach,null,200).path("total").asInt());
        assertEquals(id,call(base+"/workout/"+id,coach,null,200).path("session").path("id").asLong());
        call(base+"/workouts",other,null,403);
        call("/api/coach/member/"+other.id()+"/workout/"+id,coach,null,403);
        call(base+"/workout/999999999",coach,null,403);
        db.update("UPDATE coach_member SET status='ENDED' WHERE coach_id=? AND member_id=?",coach.id(),member.id());
        call(base+"/workouts",coach,null,403);call(base+"/workout/"+id,coach,null,403);
    }

    @Test void frozenActionOrderWinsOverRecordInsertionAndLaterPlanChanges() throws Exception {
        var candidates=db.queryForList("SELECT id FROM action ORDER BY id LIMIT 2",Long.class);
        long second=candidates.get(1);
        var custom=call("/api/plan/create",member,Map.of("planName","动作顺序验证","actions",List.of(
            Map.of("actionId",second,"sets",2,"reps",10,"sortOrder",0),
            Map.of("actionId",action,"sets",3,"reps",8,"sortOrder",1))),200);
        long customPlan=custom.path("id").asLong();
        long id=call("/api/workout/start",member,Map.of("planId",customPlan,"requestId","history_order_1"),200).path("id").asLong();
        db.update("DELETE FROM plan_detail WHERE plan_id=? AND action_id=?",customPlan,second);
        call("/api/workout/complete",member,Map.of("sessionId",id,"records",List.of(
            Map.of("actionId",action,"weight",10,"reps",8,"sets",3),
            Map.of("actionId",second,"weight",20,"reps",10,"sets",2))),200);
        var result=call("/api/workout/detail/"+id,member,null,200);
        assertEquals(second,result.path("records").get(0).path("actionId").asLong());
        assertEquals(2,result.path("session").path("actionCount").asInt());
        assertEquals(640,result.path("session").path("totalVolume").asInt());
    }


    private Map<String,Object> setRow(int number,int weight,int reps,boolean done) {
        return Map.of("clientSetId","real_set_"+number,"actionId",action,"setNumber",number,"recordMode","WEIGHT_REPS","weight",weight,"reps",reps,"completed",done);
    }
    private Map<String,Object> setSave(long session,int version,String key,boolean finish,List<?> rows) {
        return Map.of("sessionId",session,"version",version,"requestId",key,"finish",finish,"sets",rows);
    }
    @Test void draftRestoresEverySetWithoutCreatingHistoryOrStatistics() throws Exception {
        long id=start("sets_draft_01");
        var saved=call("/api/workout/save",member,setSave(id,0,"draft_save_01",false,List.of(setRow(1,60,10,true),setRow(2,55,8,false))),200);
        assertEquals(1,saved.path("version").asInt());assertEquals("IN_PROGRESS",saved.path("status").asText());
        var state=call("/api/workout/state/"+id,member,null,200);
        assertEquals(2,state.path("sets").size());assertEquals(55,state.path("sets").get(1).path("weight").asInt());
        assertFalse(state.path("sets").get(1).path("completed").asBoolean());
        assertEquals(id,call("/api/workout/start",member,Map.of("planId",plan,"requestId","new_resume_01","resume",true),200).path("id").asLong());
        assertEquals(0,call("/api/workout/history",member,null,200).path("total").asInt());
        assertEquals(0,call("/api/stats/me",member,null,200).path("totalVolume").asInt());
    }
    @Test void partialFinishPreservesActualSetsAndFeedsBothEndsExactlyOnce() throws Exception {
        long id=start("sets_partial_01");var request=setSave(id,0,"finish_partial_01",true,List.of(setRow(1,60,8,true),setRow(2,55,6,true),setRow(3,40,5,false)));
        var result=call("/api/workout/save",member,request,200);
        assertEquals("PARTIAL",result.path("completionType").asText());assertEquals(2,result.path("completedSets").asInt());assertEquals(4,result.path("plannedSets").asInt());
        call("/api/workout/save",member,request,200);
        assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM record WHERE session_id=?",Integer.class,id));
        var history=call("/api/workout/detail/"+id,member,null,200);
        assertEquals(810,history.path("session").path("totalVolume").asInt());assertEquals(1,history.path("session").path("actionCount").asInt());
        var rows=history.path("records").get(0).path("setRecords");assertEquals(2,rows.size());assertEquals(60,rows.get(0).path("weight").asInt());assertEquals(55,rows.get(1).path("weight").asInt());
        assertTrue(history.path("records").get(0).path("weight").isNull());
        assertEquals(history,call("/api/coach/member/"+member.id()+"/workout/"+id,coach,null,200));
        assertEquals(810,call("/api/stats/me",member,null,200).path("totalVolume").asInt());
        assertEquals(2,call("/api/workout/last-sets?actionId="+action,member,null,200).size());
        assertTrue(call("/api/workout/today?planId="+plan,member,null,200).path("partial").asBoolean());
    }
    @Test void fullFinishAndAnotherSessionDoNotReuseCompletedTraining() throws Exception {
        long id=start("sets_full_01");
        call("/api/workout/save",member,setSave(id,0,"finish_full_01",true,List.of(setRow(1,60,8,true),setRow(2,55,7,true),setRow(3,50,6,true),setRow(4,45,5,true))),200);
        assertTrue(call("/api/workout/today?planId="+plan,member,null,200).path("full").asBoolean());
        assertNotEquals(id,call("/api/workout/start",member,Map.of("planId",plan,"requestId","again_full_01","resume",true),200).path("id").asLong());
        call("/api/workout/cancel",member,Map.of("sessionId",id,"version",1),409);
    }
    @Test void addedGroupsStayInTheDenominatorAndEmptyFinishIsRejected() throws Exception {
        long id=start("sets_added_01");call("/api/workout/save",member,setSave(id,0,"empty_finish_01",true,List.of(setRow(1,60,8,false))),400);
        var result=call("/api/workout/save",member,setSave(id,0,"added_finish_01",true,List.of(setRow(1,60,8,true),setRow(2,60,8,true),setRow(3,55,8,true),setRow(4,50,8,true),setRow(5,40,8,false))),200);
        assertEquals("PARTIAL",result.path("completionType").asText());assertEquals(5,result.path("plannedSets").asInt());
    }
    @Test void setValidationOwnershipAndOptimisticLockProtectSavedDrafts() throws Exception {
        long id=start("sets_guard_01");var request=setSave(id,0,"guard_save_01",false,List.of(setRow(1,60,8,true)));
        call("/api/workout/state/"+id,other,null,403);call("/api/workout/save",other,request,403);
        call("/api/workout/cancel",other,Map.of("sessionId",id,"version",0),403);
        call("/api/workout/save",member,request,200);call("/api/workout/save",member,request,200);
        call("/api/workout/save",member,setSave(id,0,"stale_save_01",false,List.of(setRow(1,70,8,true))),409);
        call("/api/workout/save",member,setSave(id,1,"guard_save_01",false,List.of(setRow(1,70,8,true))),409);
        call("/api/workout/save",member,setSave(id,1,"duplicate_set_01",false,List.of(setRow(1,60,8,true),setRow(1,60,8,true))),400);
        call("/api/workout/save",member,setSave(id,1,"negative_set_01",false,List.of(setRow(1,-10,8,true))),400);
        assertEquals(60,call("/api/workout/state/"+id,member,null,200).path("sets").get(0).path("weight").asInt());
    }
    @Test void cancelledDraftDisappearsAndDoesNotAffectTrainingStats() throws Exception {
        long id=start("sets_cancel_01");call("/api/workout/save",member,setSave(id,0,"cancel_draft_01",false,List.of(setRow(1,60,8,true))),200);
        call("/api/workout/cancel",member,Map.of("sessionId",id,"version",1),200);call("/api/workout/cancel",member,Map.of("sessionId",id,"version",1),200);
        assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM workout_set WHERE session_id=?",Integer.class,id));
        assertEquals(0,call("/api/workout/state/"+id,member,null,200).path("session").path("completedSets").asInt());
        assertEquals(0,call("/api/stats/me",member,null,200).path("completedSessions").asInt());
        assertNotEquals(id,call("/api/workout/start",member,Map.of("planId",plan,"requestId","after_cancel_01","resume",true),200).path("id").asLong());
    }
    @Test void concurrentSetSavesCannotOverwriteEachOther() throws Exception {
        long id=start("sets_race_01");var gate=new CyclicBarrier(2);var pool=Executors.newFixedThreadPool(2);
        try {
            var jobs=new ArrayList<Future<Integer>>();
            for(int n=0;n<2;n++){final int index=n; jobs.add(pool.submit(()->{gate.await();return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/workout/save").header("Authorization","Bearer "+member.token()).contentType("application/json").content(json.writeValueAsString(setSave(id,0,"race_save_0"+index,false,List.of(setRow(1,60+index,8,true)))))).andReturn().getResponse().getStatus();}));}
            var statuses=List.of(jobs.get(0).get(),jobs.get(1).get()).stream().sorted().toList();assertEquals(List.of(200,409),statuses);
        } finally {pool.shutdownNow();}
        assertEquals(1,db.queryForObject("SELECT COUNT(*) FROM workout_set WHERE session_id=?",Integer.class,id));
    }

    @Test void bodyweightAndDurationUseTheirOwnUnitsAndNeverInventLoad() throws Exception {
        String prefix="mode_"+UUID.randomUUID();
        for(String mode:List.of("REPS_ONLY","DURATION")) {
            db.update("INSERT INTO action(name,target_muscle,equipment,difficulty,description,record_mode) VALUES(?, '核心','无器械','初级','测试',?)",prefix+mode,mode);
            modeActions.add(db.queryForObject("SELECT id FROM action WHERE name=?",Long.class,prefix+mode));
        }
        long p=call("/api/plan/create",member,Map.of("planName","计时自重","actions",List.of(Map.of("actionId",modeActions.get(0),"sets",1,"reps",8,"sortOrder",0),Map.of("actionId",modeActions.get(1),"sets",1,"reps",8,"sortOrder",1))),200).path("id").asLong();
        long id=call("/api/workout/start",member,Map.of("planId",p,"requestId","modes_start_01"),200).path("id").asLong();
        var rows=List.of(Map.of("clientSetId","bodyweight_set_01","actionId",modeActions.get(0),"setNumber",1,"recordMode","REPS_ONLY","reps",12,"completed",true),Map.of("clientSetId","duration_set_01","actionId",modeActions.get(1),"setNumber",1,"recordMode","DURATION","durationSeconds",45,"completed",true));
        call("/api/workout/save",member,setSave(id,0,"modes_finish_01",true,rows),200);
        var result=call("/api/workout/detail/"+id,member,null,200);
        assertEquals(0,result.path("session").path("totalVolume").asInt());assertEquals("FULL",result.path("session").path("completionType").asText());
        assertEquals(12,result.path("records").get(0).path("setRecords").get(0).path("reps").asInt());
        assertEquals(45,result.path("records").get(1).path("setRecords").get(0).path("durationSeconds").asInt());
        assertTrue(result.path("records").get(1).path("setRecords").get(0).path("weight").isNull());
    }
    @Test void unfinishedBlankGroupsAreDraftsButCannotBeMarkedComplete() throws Exception {
        long id=start("blank_sets_start");
        var row=Map.of("clientSetId","blank_set_01","actionId",action,"setNumber",1,"recordMode","WEIGHT_REPS","completed",false);
        call("/api/workout/save",member,setSave(id,0,"blank_draft_01",false,List.of(row)),200);
        var invalid=new HashMap<String,Object>(row);invalid.put("completed",true);
        call("/api/workout/save",member,setSave(id,1,"blank_finish_01",true,List.of(invalid)),400);
        assertEquals("IN_PROGRESS",call("/api/workout/state/"+id,member,null,200).path("session").path("status").asText());
    }
}
