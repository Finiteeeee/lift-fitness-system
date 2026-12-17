package com.fitness.service;

import com.fitness.common.ConflictException;
import com.fitness.dto.*;
import com.fitness.entity.*;
import com.fitness.mapper.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** A draft is never a training result. Only checked sets in a finished session feed history/stats. */
@Service
@Transactional
public class WorkoutSetService {
 private final AuthService auth; private final UserMapper users; private final WorkoutMapper sessions;
 private final WorkoutSetMapper sets; private final WorkoutService workouts; private final ObjectMapper json;
 private final PlanMapper plans; private final PlanDetailMapper details;
 public WorkoutSetService(AuthService auth,UserMapper users,WorkoutMapper sessions,WorkoutSetMapper sets,
     WorkoutService workouts,ObjectMapper json,PlanMapper plans,PlanDetailMapper details) {
  this.auth=auth;this.users=users;this.sessions=sessions;this.sets=sets;this.workouts=workouts;this.json=json;this.plans=plans;this.details=details;
 }
 public WorkoutSessionEntity resumeOrStart(Long plan,String requestId) {
  long member=auth.currentUserId();users.lockUser(member);
  var active=sessions.active(member,plan);
  return active!=null?active:workouts.start(plan,requestId);
 }
 private WorkoutSessionEntity owned(Long id,boolean lock) {
  if(id==null || id<=0) throw new IllegalArgumentException("训练场次无效");
  long member=auth.currentUserId();
  if(lock) users.lockUser(member);
  var session=lock?sessions.lockSession(id):sessions.selectById(id);
  if(session==null || !session.getUserId().equals(member)) throw new AccessDeniedException("不能操作其他会员的训练");
  return session;
 }
 private PlanDetailResponse plan(WorkoutSessionEntity session) {
  if(session.getPlanSnapshot()!=null) {
   try{return json.readValue(session.getPlanSnapshot(),PlanDetailResponse.class);}
   catch(JsonProcessingException e){throw new IllegalStateException("训练快照读取失败",e);}
  }
  var p=plans.selectById(session.getPlanId());
  if(p==null) throw new IllegalArgumentException("原训练计划不存在");
  return PlanDetailResponse.from(p,details.selectActionDetailsByPlanId(p.getId()));
 }
 @Transactional(readOnly=true)
 public WorkoutStateResponse state(Long id) {
  var session=owned(id,false);return new WorkoutStateResponse(session,plan(session),sets.forSession(id));
 }
 @Transactional(readOnly=true)
 public List<WorkoutSetEntity> last(Long actionId){return sets.last(auth.currentUserId(),actionId);}
 public WorkoutSessionEntity save(WorkoutSaveRequest request) {
  if(request==null || request.version()==null || request.version()<0 || request.finish()==null
    || request.requestId()==null || !request.requestId().matches("[A-Za-z0-9_-]{8,64}")
    || request.sets()==null || request.sets().size()>1000) throw new IllegalArgumentException("训练版本、保存标识和逐组数据无效");
  var session=owned(request.sessionId(),true);
  String hash=hash(request);
  // Retrying a lost response is safe; reusing a key with different data is not.
  if(request.requestId().equals(session.getLastSaveKey())) {
   if(!hash.equals(session.getLastSaveHash())) throw new ConflictException("保存标识已用于不同数据");
   return session;
  }
  if(!"IN_PROGRESS".equals(session.getStatus())) throw new ConflictException("训练已结束，不能覆盖记录");
  // 版本不一致时拒绝覆盖；客户端保留本机草稿，交给用户处理冲突。
  if(!request.version().equals(session.getVersion())) throw new ConflictException("训练已在其他页面更新，请重新打开后继续；本机草稿已保留");
  var prescription=plan(session).actions();
  var byAction=new HashMap<Long,PlanActionDetailResponse>();prescription.forEach(a->byAction.put(a.actionId(),a));
  var keys=new HashSet<String>();var numbers=new HashSet<String>();
  var counts=new HashMap<Long,Integer>();var checked=new HashMap<Long,Integer>();
  var rows=new ArrayList<WorkoutSetEntity>();
  for(var input:request.sets()) {
   if(input==null || input.clientSetId()==null || !input.clientSetId().matches("[A-Za-z0-9_-]{8,64}")
     || !keys.add(input.clientSetId()) || input.actionId()==null || !byAction.containsKey(input.actionId())
     || input.setNumber()==null || input.setNumber()<1 || input.setNumber()>99
     || !numbers.add(input.actionId()+":"+input.setNumber()) || input.completed()==null)
    throw new IllegalArgumentException("动作或组号无效，同一组不可重复提交");
   String mode=Optional.ofNullable(byAction.get(input.actionId()).recordMode()).orElse("WEIGHT_REPS");
   if(!Set.of("WEIGHT_REPS","REPS_ONLY","DURATION").contains(mode) || !mode.equals(input.recordMode())) throw new IllegalArgumentException("记录方式与训练快照不一致");
   if(input.weight()!=null && (input.weight().signum()<0 || input.weight().compareTo(new BigDecimal("99999.99"))>0 || input.weight().scale()>2)
     || input.reps()!=null && (input.reps()<1 || input.reps()>999)
     || input.durationSeconds()!=null && (input.durationSeconds()<1 || input.durationSeconds()>86400)) throw new IllegalArgumentException("请检查重量、次数和秒数");
   if(input.completed() && (mode.equals("WEIGHT_REPS") && (input.weight()==null || input.reps()==null)
      || mode.equals("REPS_ONLY") && input.reps()==null || mode.equals("DURATION") && input.durationSeconds()==null))
    throw new IllegalArgumentException("已完成组必须填写实际训练数据");
   var row=new WorkoutSetEntity();row.setSessionId(session.getId());row.setActionId(input.actionId());
   row.setClientSetId(input.clientSetId());row.setSetNumber(input.setNumber());row.setRecordMode(mode);
   row.setWeight(mode.equals("WEIGHT_REPS")?input.weight():null);row.setReps(mode.equals("DURATION")?null:input.reps());
   row.setDurationSeconds(mode.equals("DURATION")?input.durationSeconds():null);row.setCompleted(input.completed());rows.add(row);
   counts.merge(input.actionId(),1,Integer::sum);if(input.completed())checked.merge(input.actionId(),1,Integer::sum);
  }
  // 组数以开始时快照为下限；增加的组也计入分母，删除未完成组不能伪造全部完成。
  int done=checked.values().stream().mapToInt(Integer::intValue).sum();
  int target=prescription.stream().mapToInt(a->Math.max(a.sets(),counts.getOrDefault(a.actionId(),0))).sum();
  boolean full=prescription.stream().allMatch(a->checked.getOrDefault(a.actionId(),0)>=Math.max(a.sets(),counts.getOrDefault(a.actionId(),0)));
  if(request.finish() && done==0) throw new IllegalArgumentException("至少完成一组才能结束保存；也可以暂存或放弃");
  // 整份草稿在事务内替换，只有完成场次的已勾选组进入只读统计视图。
  sets.clear(session.getId());for(var row:rows) sets.insert(row);
  session.setRecordFormat("SET");session.setCompletedSets(done);session.setPlannedSets(target);
  session.setVersion(session.getVersion()+1);session.setUpdatedAt(LocalDateTime.now());
  session.setLastSaveKey(request.requestId());session.setLastSaveHash(hash);
  if(request.finish()) {session.setStatus("COMPLETED");session.setCompletedAt(LocalDateTime.now());session.setCompletionType(full?"FULL":"PARTIAL");}
  sessions.updateById(session);return session;
 }
 public WorkoutSessionEntity cancel(Long id,Integer version) {
  var session=owned(id,true);
  if("CANCELLED".equals(session.getStatus()))return session;
  if(!"IN_PROGRESS".equals(session.getStatus()) || !Objects.equals(version,session.getVersion())) throw new ConflictException("训练状态已改变，请重新打开");
  sets.clear(id);session.setCompletedSets(0);session.setStatus("CANCELLED");session.setVersion(session.getVersion()+1);session.setUpdatedAt(LocalDateTime.now());
  sessions.updateById(session);return session;
 }
 public record Today(String date,boolean full,boolean partial,Long sessionId,Integer completedSets,Integer plannedSets,Long draftId) {}
 @Transactional(readOnly=true)
 public Today today(Long planId) {
  long member=auth.currentUserId();var today=LocalDate.now();var end=sessions.finishedToday(member,planId,today);
  var draft=sessions.active(member,planId);
  return new Today(today.toString(),end!=null&&!"PARTIAL".equals(end.getCompletionType()),end!=null&&"PARTIAL".equals(end.getCompletionType()),
   end==null?null:end.getId(),end==null?0:end.getCompletedSets(),end==null?0:end.getPlannedSets(),draft==null?null:draft.getId());
 }
 private String hash(WorkoutSaveRequest request) {
  try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.writeValueAsString(List.of(request.finish(),request.sets())).getBytes(StandardCharsets.UTF_8)));}
  catch(Exception e){throw new IllegalStateException("保存校验失败",e);}
 }
}
