# Lift 后端运行与验收

后端仍是独立 Spring Boot 服务，源码位于本仓库 `src/main/java/com/fitness`，不是 UniApp 页面的一部分。JDK 21、Maven、MySQL 8；前端目录规范不变。

## 本地启动

当前机器已生成 `.env.backend.properties`，其中数据库密码与随机 JWT 密钥仅保存在本地，Git 已忽略。正常启动：

```powershell
mvn spring-boot:run
# 另一个终端
pnpm dev:h5 --port 5180
```

后端默认 `http://localhost:8080`，前端 `http://localhost:5180`。新电脑复制 `.env.backend.example.properties`，填写数据库密码；用以下 PowerShell 命令生成 JWT 密钥并填入 `JWT_SECRET`（不要公开或提交生成结果）：

```powershell
[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

可通过环境变量覆盖 `DB_URL`、`DB_PASSWORD`、`JWT_SECRET`、`SERVER_PORT`、`CORS_ORIGINS`。生产环境配置自己的 HTTPS 来源白名单与密钥；前端仅配置 `VITE_API_BASE_URL`，不放数据库密码或签名密钥。Bearer 鉴权不依赖跨站 Cookie。

## 数据迁移与回滚

- Flyway 的 `V1__original_tables.sql` 是原五表结构；`V2__gym_roles_and_service_tables.sql` 是本次增量迁移。`schema.sql` 保留为原始结构参考，后续不手动修改已执行的版本化 SQL。
- `fitness_db` 已登记基线1，阶段②升级至2；阶段④增量升级至3（推荐输入/输出审计及计划关联）。正常启动不自动为未知的非空数据库建立基线；只在核对备份后使用一次性 `FLYWAY_BASELINE_ON_MIGRATE=true` 导入原库。
- 新空库自动执行 V1–V8。V4增加训练开始快照，V5–V6增加逐组训练与兼容视图，V7更新已存在的12个原动作并插入36个新动作，V8增加身体测量。全空库直接迁移得到36个动作。需要完整48动作的隔离库时，先恢复带原动作的备份，或在新隔离库按顺序执行 V1 和 `seed-actions.sql`，核对原动作 ID 后登记基线1，再迁移到 V8。迁移保留旧记录，不补造训练场次或时长。
- 本机备份：`.backups/fitness-before-stage2-final.sql`；摘要：`.backups/stage2-original-data.json`。均不入 Git。摘要覆盖原五表的原字段和值，迁移后已比对一致。
- `scripts/check-migration-data.py snapshot` 创建摘要（拒绝覆盖），`verify` 验证；运行前在本机进程设置 `MYSQL_PWD`，脚本不输出会员资料或密码哈希。
- MySQL DDL 不能承诺整份迁移自动回滚。需要回退时先停止新旧应用写入，保留迁移后的备份，再把原备份恢复到一个**新数据库**，核对原数据后将旧版本后端指向该库。不在原库上自动 DROP 新表或关闭外键强制回退。
- Windows 中文路径导入可用 Python 读取备份字节，经 `subprocess.run([...mysql..., '新库名'], input=Path(...).read_bytes(), check=True)` 写入标准输入，避免命令行 `source` 的路径编码问题。

## 首个管理员

原有账号全部迁移为 MEMBER，未擅自将会员提升为管理员，也没有写死管理员密码。首次需要管理员时，在已忽略的 `.env.backend.properties` 中临时填写：

```properties
LIFT_ADMIN_USERNAME=你选定的管理员账号
LIFT_ADMIN_PASSWORD=你设置的至少12字符且不超过72字节的独立密码
```

重启后端即执行一次性初始化；如同名账号已存在，必须验证原密码才能提升。数据库已经存在任意管理员时不再初始化或重置密码。成功后删除这两项配置；以后用管理员接口授权教练和管理绑定。该机制已编写测试，本机管理员已按用户明确指定设定，不在文档记录其密码。

## 接口与定位

所有响应仍为 `{code,msg,data}`。除登录和公共动作库外，必须携带 `Authorization: Bearer <accessToken>`。

| 功能 | 接口 | 代码入口 |
| --- | --- | --- |
| 登录/首次自动注册 | POST /api/auth/login | AuthController → AuthService → UserServiceImpl |
| 当前身份、退出 | GET /api/auth/me；POST /api/auth/logout | AuthController / AuthService |
| 当前计划 | GET /api/plan/current；POST /api/plan/current/{planId} | CurrentPlanController / CurrentPlanService |
| 计划与训练记录 | 原 /api/plan、/api/record 接口 | PlanController、RecordController |
| 机构账号列表 | GET /api/admin/users | AdminController / AdminService |
| 授权角色、启停账号 | POST /api/admin/user/{id}/role 或 /status | AdminController / AdminService |
| 绑定或转教练 | POST /api/admin/bind，body 为 coachId、memberId | AdminService / CoachMemberMapper |
| 解除绑定 | POST /api/admin/unbind/{memberId} | AdminService / CoachMemberMapper |
| 教练名下会员 | GET /api/coach/members；GET /api/coach/member/{memberId} | CoachController / CoachService |

登录返回 `data.accessToken`、`tokenType`、`expiresIn`、`user`。旧 `/api/user/login` 保留为同结构的兼容地址，已不直接返回资料对象。普通注册无法指定生效角色。

Token 使用 HS256、issuer 校验、两小时有效期；每次请求核对账号状态和 token_version。退出使该账号所有旧 Token 失效，账号停用、角色变更也立即撤销旧凭证。前端持久化会话、自动携带 Token，401 清理 Pinia/计划缓存并跳到登录；登录请求不携带旧 Token，避免过期凭证阻塞重新登录。

会员请求不再发送 userId。后端仍兼容旧参数，但与认证用户不一致时返回 403。计划详情及当前计划按归属检查。管理员操作限本机构；绑定检查教练和会员角色、启用状态和机构，按固定顺序锁行并由唯一索引防止并发产生双主教练；转教练保留旧关系并撤销待处理推送。有效绑定未解除前禁止变更相关角色。

## 自测

```powershell
# 无数据库的后端单元测试；集成测试未显式设置隔离库时会跳过
mvn test

# 真实 MySQL 集成测试只允许指定的隔离库名，不能使用 fitness_db
$env:LIFT_TEST_DB_URL='jdbc:mysql://127.0.0.1:3306/fitness_stage2_test?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&allowPublicKeyRetrieval=true&useSSL=false'
mvn test

pnpm test
pnpm test:e2e
pnpm build:h5
pnpm build:mp-weixin
pnpm build:app
pnpm test:platform
```

本次隔离库由原备份恢复，已有动作数据。集成测试创建临时账号并清理，不修改真实会员数据。H5 受控响应测试继续验证 UI 与原业务；另外 `scripts/smoke-auth.mjs` 使用真实接口和浏览器验证登录持久化、训练保存、退出、401 恢复，固定连接隔离后端 8081、前端 5180，并只在 `fitness_stage2_test` 清理临时数据。

执行真实浏览器脚本前：隔离后端设置 `DB_URL` 指向隔离库、`SERVER_PORT=8081`；前端设置 `VITE_API_BASE_URL=http://127.0.0.1:8081` 并启动 5180；设置本机 `MYSQL_PWD` 后运行 `node scripts/smoke-auth.mjs`。结束后恢复前端默认 8080，不能让日常开发误连隔离库。

Web 后台、推送采纳、规则推荐和训练场次统计均已实现。设备、预览方式与逐项验收结果见 [TABLET_REGRESSION.md](TABLET_REGRESSION.md)。

## 阶段③：教练与推送接口

管理后台启动见 `coach-web/README.md`，默认 `http://127.0.0.1:5182` 代理后端8080。CORS默认允许开发端5182；生产须显式配置来源白名单。

| 功能 | 接口 | 权限 / 入口 |
| --- | --- | --- |
| 教练看板 | GET /api/coach/dashboard | COACH / CoachService |
| 会员列表、详情 | GET /api/coach/members；GET /api/coach/member/{memberId} | 本机构有效绑定会员 / CoachService |
| 定制推送 | POST /api/coach/push | COACH / PushService.send |
| 推送反馈 | GET /api/coach/push/history?page=1 | 当前教练，每页20条 |
| 会员收件箱 | GET /api/push/list?page=1 | MEMBER本人，每页20条 |
| 冻结计划详情 | GET /api/push/detail/{id} | 接收会员本人 |
| 未读待处理数、标记已读 | GET /api/push/unread-count；POST /api/push/read/{id} | 接收会员本人 |
| 采纳并应用 | POST /api/push/accept/{id} | 接收会员本人 |
| 拒绝 | POST /api/push/reject/{id} | body可选：`{"reason":"器械不匹配"}` |
| 当前绑定 | GET /api/admin/bindings | 本机构 ADMIN |

发送示例（请求头携带教练 Bearer token，memberId/actionId 使用实际可用ID）：

```json
{
  "memberId": 123,
  "planName": "周一胸与三头",
  "coachNote": "充分热身，控制离心阶段",
  "actions": [{"actionId": 1, "sets": 4, "reps": 8, "sortOrder": 0}]
}
```

最多30个不同动作，组数/次数1～99；名称、备注和原因有长度校验。发送冻结快照，会员采纳时事务内复制并切换 active_plan_id；重复采纳不重复复制，也不覆盖会员后续主动选择。拒绝不更改当前计划，重复拒绝保留首次原因。冲突返回409、越权403；已取消/过期不能采纳。解绑/转绑撤销未处理推送，持久化历史仍可追溯。

并发锁顺序为会员行 → 涉及的教练行（按ID）→ 绑定/推送行；避免因外键反向锁顺序产生死锁。采纳、拒绝、转绑均通过真实MySQL并发集成测试。

Web 登录 body增加 `"client":"coach-web"`：只登录已有管理账号，不自动注册；会员登录维持原行为。Web role路由只是体验保护，最终权限始终由服务端校验。

阶段③完整后端测试46项，含 `PushIntegrationTest` 15项及原权限集成9项；隔离库环境与上一节相同。`scripts/smoke-push.mjs` 通过真实Web与UniApp UI验证发送/采纳/拒绝/反馈，隔离前端端口改为5183，后台5182代理8081，脚本结束清理临时账号。运行后恢复日常后台代理8080。

## 阶段④：推荐、场次与真实看板

算法实现、公式、限制和追溯设计见 `RECOMMENDATION.md`。新增接口均需要Bearer token：

| 接口 | 权限 / 请求 |
| --- | --- |
| GET /api/profile | MEMBER本人画像 |
| POST /api/profile | MEMBER；goal、fitnessLevel、weeklyTrainingDays、availableEquipment、trainingLimitations |
| POST /api/recommend/plan | MEMBER本人传`{}`；COACH传`{"memberId":实际ID}`，必须有效绑定 |
| POST /api/workout/start | MEMBER；`{"planId":实际ID,"requestId":"稳定的唯一请求标识"}` |
| POST /api/workout/complete | MEMBER；`{"sessionId":实际ID,"records":[{"actionId":实际ID,"weight":60,"reps":8,"sets":4}]}` |
| GET /api/stats/me | MEMBER；trainingDays、completedSessions、totalVolume、legacyRecords、trend |
| GET /api/coach/stats | COACH；summary和近7日ranking |

`/api/coach/push` 可选 recommendationId，必须属于当前教练给当前会员生成的推荐；冻结快照与采纳后的计划均保留关联。V3保存独立规则输入/输出JSON，教练修改不会覆盖原算法结果，也不能引用其他会员/教练的推荐记录。

开始场次使用服务器时间，完成原子写记录并更新状态，重复/并发请求不重复计数。统计仅含COMPLETED，按完成日期补齐近7日；旧save-batch记录不计入场次统计，不回填虚构时长。部署时Java与MySQL统一Asia/Shanghai，容量按填入负重计算。

完整后端测试63项，隔离库设置方式同上。真实脚本 `node scripts/smoke-recommend.mjs` 使用8081/5183/5182隔离代理，覆盖算法解释、人工调整、推送采纳、训练完成及两端容量一致；仅清理隔离临时数据。迁移前本机备份 `.backups/fitness-before-stage4.sql`，迁移不可通过删表回退，按前述新库恢复流程处理。

## 训练历史（V4）

Flyway V4增量增加训练开始快照和历史查询索引，不改已有场次数据。会员与有效绑定教练的分页/详情接口及兼容边界见 [WORKOUT_HISTORY.md](WORKOUT_HISTORY.md)。旧场次快照为NULL，名称按当前资料显示，不回填原定组次。


## 动作库与计划追加（批次③）

备份后由Flyway V7增量扩展动作元数据，规范旧12行肌群标签并追加36行动作，旧ID和名称不变。公开GET /api/action/detail/{id}读取中文指南；POST /api/plan/current/actions需会员鉴权，校验本人当前计划/版本期望和组次，重复追加幂等，冻结或他人计划不能写入。运行图片只在前端static，不经后端传输。见ACTION_LIBRARY.md。

## 档案选择项（批次②）

新增会员鉴权GET /api/profile/options，目录位于dto/ProfileOptions.java；原GET/POST /api/profile字段不变，不需要迁移。后端校验与前端选择共用目录；旧器械/限制文字仍可保存，空限制提交需明确改为“无”。限制条件不被当成医学推断，继续交教练评估。验收见PROFILE_GUIDE.md。

## 逐组训练升级

V5新增workout_set、场次版本与完成比例、action.record_mode和workout_record只读兼容视图；V6校准自重动作记录方式。先备份fitness_db，再启动应用由Flyway增量升级，不执行schema.sql重建。已有record和场次快照不回填逐组数据。

新前端走/api/workout/save，finish=false为暂存，true为结束；/cancel放弃；/state/{id}恢复；/today读取当日状态。每次写入验证会员归属、版本和保存键，同一保存响应丢失可重试；完整接口说明、数据口径和验收步骤见WORKOUT_SETS.md。

## 身体数据、动作成绩与看板

- 身体测量由 V8 管理。会员通过 `GET /api/body` 查询、`POST /api/body/save` 保存，教练通过 `GET /api/coach/member/{memberId}/body` 查看同机构有效绑定会员。接口和版本冲突处理见 [BODY_DATA.md](BODY_DATA.md)。
- 会员通过 `GET /api/stats/actions` 查询动作、`GET /api/stats/action/{actionId}` 查询代表组和历史；教练对应入口为 `/api/coach/member/{memberId}/performance` 及其 `/{actionId}`。看板主指标为完成场次和训练天数，容量字段继续兼容旧调用方。见 [ACTION_PERFORMANCE.md](ACTION_PERFORMANCE.md)。
