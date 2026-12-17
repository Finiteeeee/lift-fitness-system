# Lift 答辩演示指南

适用题目：《基于 UniApp 的健身个性化服务管理系统的设计与实现》。系统服务健身房/工作室，会员执行训练，教练提供个性化服务，管理员分配服务关系。

## 一、演示前准备

1. 启动 MySQL；在项目根目录打开 PowerShell，运行 `mvn spring-boot:run`，看到后端8080启动成功后保留终端。
2. 另开终端运行 `pnpm dev:h5 --port 5180`，会员端访问 `http://localhost:5180`。
3. 再开终端运行 `pnpm --dir coach-web dev`，工作台访问 `http://127.0.0.1:5182`。
4. 已有8080服务时不要重复启动。若出现端口占用，先访问动作接口 `http://localhost:8080/api/action/list` 检查已有服务是否正常；不要随意结束未知进程。
5. 准备独立的管理员、教练、会员演示账号，使用各自身份登录。管理员初始化方式见 `BACKEND.md`；密码、JWT密钥不展示给评委、不写进讲稿或Git。
6. 会员填写“我的 → 训练档案”：目标、等级、器械、每周训练天数、训练限制。推荐需要这些真实输入；没有画像时先完善，不伪造推荐理由。
7. 管理员进入“账号与绑定”，将演示教练设为 COACH，并把演示会员绑定给该教练。会员和教练必须属于同一机构且账号启用。

初次安装依赖使用 `pnpm install` 和 `pnpm --dir coach-web install`。后台与会员端各有独立构建，后端是独立Spring Boot服务。

## 二、建议的8分钟核心演示

| 时间 | 操作 | 要说明的价值 |
| --- | --- | --- |
| 0–1分钟 | 管理员展示账号角色与教练/会员绑定；退出管理员，登录教练 | 系统服务实体单位，存在服务分工和数据边界 |
| 1–2分钟 | 会员展示训练画像；教练打开“我的会员 → 会员详情” | 同一会员画像和近期记录为两端共同使用 |
| 2–4分钟 | 教练进入“定制计划”，点击“获取算法建议”，展开各动作理由，修改一个动作组数，填写备注 | 规则推荐可解释；教练依据专业判断进行人工干预 |
| 4–5分钟 | 教练发送；会员“我的 → 教练消息 → 查看方案 → 采纳并应用” | 保存冻结快照；由会员自主决定，采纳后自动设为当前计划 |
| 5–6分钟 | 会员首页开始训练，逐组修改重量和次数、勾选实际完成组，暂存恢复后结束保存 | 上次数据复用、完成X/Y组、提前结束及防重复保存；草稿不进入统计 |
| 6–7分钟 | 会员“我的”查看训练天数、容量、近7日趋势；教练刷新首页看板 | 两端查看同一真实训练结果，完成数据反馈闭环 |
| 7–8分钟 | 额外推送一份计划，会员拒绝；教练查看推送反馈 | 拒绝不覆盖当前计划，服务尊重会员选择 |

演示负重容量时可用：20kg × 8次 × 2组＝320kg；四个动作同样填写则1280kg。容量是负重训练量，不是体重、热量或最大力量。已有旧动作记录不会自动转成完成场次。

组间计时可在讲解推荐或代码时提前启动60秒，避免答辩时原地等待。模拟器可以验证提醒与接口调用，实际震动手感必须用手机确认。

## 三、核心代码定位表

以下路径均相对于项目根目录。先找页面，再找同名业务的 Controller / Service；SQL在Mapper，迁移SQL在 `src/main/resources/db/migration`。

| 功能 | 会员端 / Web文件 | 接口入口 | 核心实现 |
| --- | --- | --- | --- |
| 登录和身份 | `src/pages/login/login.vue`、`src/api/user.ts`、`src/utils/request.ts`；`coach-web/src/pages/Login.vue` | `controller/AuthController.java` | `service/AuthService.java`、`config/SecurityConfig.java` |
| 角色与绑定 | `coach-web/src/pages/BindMember.vue` | `controller/AdminController.java` | `service/AdminService.java`、`mapper/CoachMemberMapper.java` |
| 会员档案 | `src/pages/profile/index.vue`、`src/api/profile.ts`；`coach-web/src/pages/MemberDetail.vue` | `controller/ProfileController.java`、`controller/CoachController.java` | `service/ProfileService.java`、`service/CoachService.java` |
| 动作库和图解 | `src/pages/action/index.vue`、`src/pages/action/detail.vue`、`src/api/action.ts` | `controller/ActionController.java` | `service/impl/ActionServiceImpl.java`、`service/ActionGuideService.java`；内容在 `src/main/resources/catalog/actions.json` |
| 详情加入当前计划 | `src/pages/action/detail.vue`、`src/api/plan.ts` | `controller/CurrentPlanController.java` | `service/CurrentPlanService.java`，校验当前计划并幂等追加，不修改训练快照 |
| DIY计划 | `src/pages/plan/index.vue`、`select.vue`、`edit.vue`、`src/api/plan.ts` | `controller/PlanController.java` | `service/impl/PlanServiceImpl.java` |
| 可解释推荐 | `coach-web/src/pages/PushPlan.vue`、`coach-web/src/api/recommend.ts` | `controller/RecommendController.java` | `service/RecommendService.java`、`service/RecommendationEngine.java` |
| 教练推送 | `coach-web/src/pages/PushPlan.vue`、`PushHistory.vue` | `controller/CoachController.java` | `service/PushService.java`、`mapper/PushMapper.java` |
| 会员采纳/拒绝 | `src/pages/push/index.vue`、`src/api/push.ts` | `controller/PushController.java` | `service/PushService.java` |
| 当前计划 | `src/pages/index/index.vue`、`src/api/plan.ts` | `controller/CurrentPlanController.java` | `service/CurrentPlanService.java` |
| 开始/完成训练 | `src/pages/workout/index.vue`、`src/api/workout.ts` | `controller/WorkoutController.java` | `service/WorkoutService.java`、`mapper/WorkoutMapper.java` |
| 训练历史 | `src/pages/history/index.vue`、`src/pages/history/detail.vue`；`coach-web/src/components/WorkoutHistory.vue` | `controller/WorkoutController.java`、`controller/CoachController.java` | `service/WorkoutHistoryService.java`、`mapper/WorkoutHistoryMapper.java` |
| 历史负荷复用 | `src/api/record.ts` | `controller/RecordController.java` | `service/impl/RecordServiceImpl.java` |
| 训练进度/按钮反馈 | `src/pages/workout/index.vue`；`coach-web/src/pages/PushPlan.vue` | 沿用训练完成/推送接口 | 页面内 `completedCount`、`completeWorkout`、`send`；接口失败恢复编辑 |
| 组间计时 | `src/components/RestTimer.vue`、`src/utils/rest-timer.js`、`src/App.vue` | 本地交互，无后端定时任务 | 结束时间校准、页面/应用前后台事件、非H5震动 |
| 真实数据看板 | `src/pages/mine/index.vue`、`src/components/VolumeTrend.vue`；`coach-web/src/pages/Dashboard.vue` | `controller/StatsController.java`、`controller/CoachController.java` | `service/StatsService.java`、`mapper/StatsMapper.java` |
| 全站视觉/跨端布局 | `src/components/ui/`、`src/styles/tokens.scss`、`src/styles/app.scss` | 无 | `AppPage.vue` / `AppCard.vue` / `AppDock.vue` / `AppTabBar.vue` |

表中的后端路径省略统一前缀 `src/main/java/com/fitness/`。IDE可用“搜索文件名”快速定位，避免现场逐级展开目录。

## 四、评委追问时打开哪里

### 为什么属于“个性化服务管理系统”？

打开 `RecommendationEngine.java`，说明目标、等级、器械、近期训练与状态决定候选和排序；打开 `PushPlan.vue` 展示教练修改，再打开 `PushService.java` 展示推送快照与会员处理。管理员绑定把个人训练数据与健身房服务关系连接起来。

### 是机器学习还是规则算法？

是纯Java可解释规则引擎，不宣称训练过模型。先硬筛选，再评分；权重、版本、逐动作理由和不足说明见 `RECOMMENDATION.md`。自由文本训练限制转人工评估；没有历史时披露默认优先级，不编造“某部位两周未练”。

### 教练修改后还能追溯原始推荐吗？

打开 `RecommendService.java`、`RecommendationMapper.java` 和V3迁移：推荐输入与原始输出独立审计，计划/冻结推送保留 `recommendation_id`，可比较原始建议与最终处方。

### 为什么不会重复采纳或重复统计？

打开 `PushService.java` 和 `WorkoutService.java`：事务、统一锁顺序、服务端状态检查与请求标识共同处理重复/并发请求。前端禁用按钮只是体验防重，安全边界仍在服务器。

### 如何防止教练查看其他人的会员？

打开 `SecurityConfig.java` 和 `CoachService.java`：JWT确认身份，角色与机构/有效绑定确认对象权限。会员端不通过任意userId获取别人的私有数据。拒绝/越权/停用等用例见 `src/test/java/com/fitness/`。

### “基于UniApp”的跨平台体现在哪里？

会员端用同一Vue页面编译H5、微信和App；导航图标有PNG产物，不依赖原生端内联SVG；会员趋势为原生view/text/CSS，教练Web才用ECharts；昂贵模糊在非H5降级为深色表面，保持对比度。平台编译不等于真机性能验收，实际进度看 `REGRESSION.md`。

## 五、常用自测与演示边界

```powershell
pnpm test
pnpm test:e2e
pnpm test:coach
pnpm build:h5
pnpm build:mp-weixin
pnpm build:app
pnpm test:platform
pnpm --dir coach-web build
mvn test
```

浏览器用例包含受控API响应，用来稳定验证失败重试和Loading状态；真实API闭环另由 `scripts/smoke-recommend.mjs`、`scripts/smoke-weixin.mjs`、`scripts/smoke-android.mjs` 在隔离库验证。使用方法和设备限制见 `REGRESSION.md`。不要把隔离库测试账号或端口8081当作正式演示环境。

当前不宣称实现：锁屏消息推送、自动周日程、热量预测、伤病医疗建议、训练效果临床验证。应用内教练消息为前台刷新/轮询。真机震动手感、长时间运行帧率与签名发布包需单独验收；答辩现场优先展示已验证的可复现路径。


逐组训练的数据结构、接口定位及可照做的验收步骤见WORKOUT_SETS.md。
