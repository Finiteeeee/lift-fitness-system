# 阶段⑤跨端回归记录

日期：2026-10-27。区分构建、模拟运行、真机体验，不用“构建成功”代替设备验收。

## 环境与验收范围

| 平台 | 本轮环境 | 实际验证 | 边界 |
| --- | --- | --- | --- |
| 会员H5 | Chrome自动化；390/768/1440px | 登录、DIY、画像、收件箱采纳/拒绝、训练完成、真实统计展示；计时追赶、按钮失败重试/Loading/成功、动作进度 | 浏览器行为用例使用受控响应；真实数据联调由独立脚本验证 |
| 教练Web | Vue3/Element Plus/ECharts；桌面与390px | 推送请求失败恢复、Loading/成功勾选、防重复提交；规则推荐到两端看板的真实联调 | 无管理员密码写入测试源码 |
| 微信小程序 | 微信开发者工具63875、自动化9420、基础库3.17.4 | 实际登录、画像保存、12动作列表、推送采纳、训练保存；1天/320kg与7日原生柱图截图 | 自动化SDK不能稳定点击当前IDE确认弹窗，脚本只模拟showModal的确认结果；业务请求/数据/图表不Mock。原生弹窗触摸与手机震感仍需实机 |
| Android | API29/x86模拟器、WHPX、HBuilderX5.26标准基座 | 原生登录、原生采纳确认、训练写入；原生CSS图表、旧WebView布局兼容；真实后台等待61秒、返回前台校准并弹出原生休息提醒 | 模拟器不代表红米真机帧率、发热或振动手感；正式签名包未验收 |
| Android/微信真机 | 用户当前不能连接 | 本轮新增业务待补验 | 阶段①曾验证首页/登录启动，不算本轮全业务通过 |

会员端图表是 `VolumeTrend.vue` 中的原生view/text/CSS柱形，Web教练看板使用ECharts。两者共享统计口径。非H5不运行高开销backdrop-filter，保留深色表面与边缘高光；不把性能降级描述为完全相同的玻璃效果。

## 本轮修复与反馈

- 组间计时从“每次回调减1”改成结束时间减当前时间。页面隐藏/应用后台时停止刷新；返回时按真实经过时间校准，先清任务再提醒，避免重复弹窗。
- H5使用视觉提醒；微信/App条件编译调用 `uni.vibrateShort`，失败仍保留弹窗。不宣称实现锁屏后台通知或强制唤醒。
- 页面可见性以prop传入计时器，避免跨小程序组件ref调用时机差异。
- 非H5显式预留悬浮底栏/主按钮空间；`AppPage.vue` 给旧WebView提供不含max()的padding回退，避免整个padding声明失效。
- 原生训练输入区和计时按钮使用margin间隔，避免旧WebView缺少flex-gap时贴合；禁用主按钮增强选择器，避免框架默认白底覆盖主题。
- 完成训练、发送计划都有按压、实际请求Loading、成功勾选；失败恢复并保留内容。保存中禁止更改训练输入，教练确认/发送期间锁定编辑，成功后短暂停留再导航。
- 每个动作的完成勾选更新进度数字和进度条；修改重量/次数/组数会取消该动作完成，全部勾选后才能保存。减少动态效果偏好关闭装饰动画，不依赖动画才能完成操作。

## 微信开发者工具复测

1. 运行 `pnpm build:mp-weixin`，导入 `dist/build/mp-weixin`，选择“不使用云服务”。后端使用自己的Spring Boot，不使用微信云开发。
2. 用自己的AppID或可用测试号；本机开发由人手动勾选“详情 → 本地设置 → 不校验合法域名…”。此设置不是发布配置，源码manifest仍保留urlCheck=true。
3. 实机请求地址不能使用电脑localhost；设置 `VITE_API_BASE_URL` 为手机可达的电脑局域网地址，重新构建。本地服务允许设备访问后再联调，正式发布使用合法HTTPS域名。
4. 检查“我的”图表、教练消息采纳/拒绝、开始训练、填写负重与动作勾选、完成后刷新统计。60秒组间计时返回前台后应立即校准。

隔离自动化：先启动指向 `fitness_stage2_test` 的8081后端，编译时设置 `$env:VITE_API_BASE_URL='http://127.0.0.1:8081'`。在CLI打开自动化：

```powershell
& 'E:/微信web开发者工具/cli.bat' auto --project 'E:/毕业设计/dist/build/mp-weixin' --auto-port 9420 --port 63875
# 在本机进程设置 MYSQL_PWD 后（不要写进源码或截图）
node scripts/smoke-weixin.mjs
```

切换构建后若自动化出现rawPath为空，退出并确认63875端口关闭后重新启动IDE自动化会话，再重测；发现运行旧产物时可用CLI cache --clean compile清理当前项目编译缓存；不要在脚本运行中改写该构建目录。showModal模拟会在finally恢复；业务数据仅写隔离库，生成账号/计划/场次随后清理。截图在已忽略的 `.backups/stage5-visual/weixin/`。

## Android复测

批次③新增隔离前置要求：HBuilder可能改写localhost，仅靠下方ADB反向映射不足以保证写入隔离库。运行任何Android业务脚本前，需在忽略的.env.local设置VITE_APP_API_BASE_URL=http://10.0.2.2:8081并重新同步App；脚本会检查模拟器安装的app-service.js，不符合则拒绝。结束后移除覆盖并重新同步正式基座。H5/微信忽略这个App专属变量。动作库实际流程见scripts/smoke-actions.mjs --android；旧脚本本批仅增加隔离检查，不宣称全部重跑。

本机已安装SDK至 `E:/AndroidSdk`：Emulator37.2.12、Platform Tools37.0.1、Android10/API29 x86镜像，官方归档SHA1校验通过。使用已有WHPX加速，没有关闭系统安全机制或修改BIOS；没有安装完整Android Studio。

```powershell
$env:ANDROID_HOME='E:/AndroidSdk'
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
& E:/AndroidSdk/emulator/emulator.exe -avd Lift_API29 -no-snapshot -no-audio -gpu software -no-metrics
# 等模拟器完成启动，再在另一终端运行
& E:/HBuilderX/cli.exe launch app-android --project 'E:/毕业设计' --deviceId emulator-5554 --playground standard --native-log true
```

首次基座权限弹窗由人处理。标准HBuilder基座包含额外原生能力，测试发现拒绝电话权限后会退出；用户已在模拟器内手动允许。Lift的manifest仍只声明网络/震动，未给真实手机或系统全局放宽权限。正式发布应使用自己的最小权限基座/签名包。

隔离回归脚本使用Android WebView CDP操作实际DOM和原生确认弹窗，不是桌面H5模拟。先用ADB将模拟器端口转发到隔离后端：

```powershell
& E:/AndroidSdk/platform-tools/adb.exe -s emulator-5554 reverse tcp:8080 tcp:8081
& E:/AndroidSdk/platform-tools/adb.exe -s emulator-5554 reverse tcp:8081 tcp:8081
# 设置本机 MYSQL_PWD 后执行；源码默认8080也会通过上述隧道进入隔离8081
$env:LIFT_CHECK_TIMER='1'
node scripts/smoke-android.mjs
```

脚本自动识别调试WebView socket并转发9223；真实API和原生采纳确认，截图在 `.backups/stage5-visual/android/`。设置LIFT_CHECK_TIMER=1会真实等待61秒，测试后台返回计时提醒。测试期间不要编辑src触发HBuilder热重载。恢复正式联调时，执行 `adb -s emulator-5554 reverse --remove tcp:8081`，再执行 `adb -s emulator-5554 reverse tcp:8080 tcp:8080` 指向正式本机后端；构建环境清除VITE_API_BASE_URL覆盖。

## 补验清单

- 红米K60 Ultra：采纳/拒绝、完成训练后统计、后台返回计时提醒与真实震感。
- 微信真机：合法网络访问、原生确认弹窗触摸、软键盘/安全区、统计图7列。
- 目标机型连续执行一场训练、滚动与切后台的实际流畅度；模拟器不作帧率结论。
- 自定义最小权限基座、正式AppID、签名发行包、HTTPS发布配置独立验收。

## 本轮验证命令结果

- `pnpm test`：14项，通过（含倒计时算法、文档源码定位校验）。
- `pnpm test:e2e`：21项，通过（三视口；含受控失败/重试/成功反馈和暂停回调后的计时校准）。
- `pnpm test:coach`：4项，通过（桌面、390px及减少动态效果偏好；图表缩放/卸载）。
- `mvn test`：启用隔离库集成测试，63项通过，0跳过。
- `pnpm test:platform`：3项通过；H5/微信/App构建、Web类型检查及构建通过。
- 真实HTTP双端脚本：算法建议 → 教练修改 → 采纳 → 训练完成 → 两端1280kg统计一致，临时数据清理。
- Android脚本：原生确认、320kg统计、7日原生柱图、动作完成反馈通过；LIFT_CHECK_TIMER=1真实后台等待61秒，返回后00:00和原生休息结束弹窗通过。

脚本只创建带时间戳的隔离账号，均限制在fitness_stage2_test库；正式fitness_db不写入本轮测试场次。


## Android 排版专项回归（2026-10-27）

HBuilderX 标准基座的 Android 10 Chrome74 不支持 Flex gap；即使 getComputedStyle 返回 gap 值，也不能证明它实际留出了间距。使用实际元素边界验证，勿只检查 CSS.supports 或样式字符串。

- 修复入口：`src/styles/android-layout.scss`，仅 APP-PLUS 打包并由 AppPage 的 Android 类限定；新增页面有 Flex gap 时，应同步补齐此处的相邻 margin，避免在现代 WebView 上叠加双倍间距。
- 在隔离后端8081运行、ADB将模拟器8080反向映射至8081、HBuilderX同步完成之后，设置 MYSQL_PWD 后运行 `node scripts/smoke-android-layout.mjs`。账号/计划/场次只在fitness_stage2_test创建并最终清理；测试期间勿编辑src触发热重载。
- 覆盖首页（含空状态）、计划列表（含长名称）、动作挑选、计划编辑、动作库、训练执行、个人中心、历史列表；检查图标中心/图文间距、列表12px间距、横向溢出、加减交互和固定操作区滚动避让。截图默认 `.backups/android-layout-visual/`；可通过 LIFT_LAYOUT_OUTPUT 指定另一截图目录。
- 实际通过两轮宽度：1080px物理分辨率/420dpi约412CSS px；480dpi为360CSS px。窄屏可在测试模拟器执行 `adb -s emulator-5554 shell wm density 480`，完成后 `adb -s emulator-5554 shell wm density reset` 恢复；不修改实体手机设置。
- `pnpm test:platform` 现为4项，需要先构建H5、微信和App；新增对编译CSS的隔离检查。H5会员27项及基础14项通过。


## 批次①覆盖与更新（2026-10-31）

前述阶段⑤“全部动作勾选后才能保存”是旧行为，已被逐组记录替代：暂存不计成绩，至少实际完成一组就可提前结束；历史同时显示完成X/Y组和FULL/PARTIAL。当前验收以WORKOUT_SETS.md为准。

新增smoke-workout-sets.mjs和smoke-android-sets.mjs验证不同组不同重量、恢复草稿、原生结束确认、会员与教练详情1040kg一致。旧Android/微信/排版脚本已同步逐组选择器；本批新增业务在Android模拟器实际执行，微信仅完成编译检查，不沿用上轮SDK结果声称本批已验收。


## 身体数据跨端补验（2026-11-01）

- Android API29模拟器：真实WebView登录、表单保存72.5kg/18.2%、修改71.5kg并清空体脂、回读单日唯一记录、原生趋势一根柱及横向边界通过。截图`.backups/body-native/android.png`；脚本`scripts/smoke-body-android.mjs`检查安装包内明确的10.0.2.2:8081地址后才创建隔离账号。
- 微信开发者工具：用户手动“信任并运行”后，真实登录、提交、修改清空选填、单日记录和趋势通过。SDK的tap不会触发原生form默认提交动作，因此脚本读取实际输入值并注入submit事件；API/数据库/组件不Mock，仍需手工补验按钮触摸、日期选择器和实体手机体验。截图`.backups/body-native/weixin.png`；脚本`scripts/smoke-body-weixin.mjs`。
- 工具曾出现空白/无响应，结束卡住的自动化与开发工具会话并重开；用户完成信任确认。SDK读取尚未准备好的页面会报rawPath，脚本仅对该就绪错误作有界等待，不把其他异常吞掉。
- 身体页平台API在setup中捕获，避免原生编译事件作用域下取API出现异常；H5身体3项回归、基础24项、三端资源构建、平台产物5项通过。
- 原生脚本只访问fitness_stage2_test，账号与测量在finally清理；临时.env.local已移除，结束后恢复正式接口构建/基座。以上为开发工具与模拟器验收，不宣称实体手机震感或性能通过。

复测：先启动隔离8081后端。微信设置VITE_API_BASE_URL=http://127.0.0.1:8081并编译mp-weixin，CLI auto连接9420，再运行smoke-body-weixin.mjs（默认读取dist/build/mp-weixin；可用LIFT_WEIXIN_OUTPUT指定其他构建目录）。Android用临时.env.local设置VITE_APP_API_BASE_URL=http://10.0.2.2:8081，HBuilder同步后运行smoke-body-android.mjs。两个脚本均需在本机进程注入MYSQL_PWD，勿提交密码。结束移除临时变量/配置，重编译正式产物并同步基座。


## M14三指标折线（2026-11-01）

会员/教练支持体重、体脂率、腰围，共享有效测量/百分点差值/纵轴范围规则；无后端接口或数据库变更。H5全量81项、教练12项和基础29项通过。Android隔离脚本新增过去7/3天测量，验证当前保存/修改后3点2线、清空体脂后无假零点、无横向越界。截图在.backups/body-native/android.png。微信仅资源编译和平台产物检查，本批不宣称SDK/实体手机通过。测试结束恢复App正式API配置。


## 2026-11-02 返回入口与提示（M1 / M5）

- AppBackButton复用到11页，原点击处理函数保留。H5三视口完整84项通过，最终Enter/空格专项3项通过；档案保存禁用、离开取消、动作详情返回、训练暂存和详情返回列表有回归覆盖。
- 按钮至少44px、细边框；带箭头按钮检查图标+文字整体居中，其余训练按钮仍检查文字居中。实际查看390px登录/档案/训练截图。
- 原Word rId8指向image5.png，截图文字“不自动猜测适合的动作”当前档案已无，新增反向断言；并非本批才删除，不误报完成时间。
- 基础29项、三端构建、产物5项、格式检查通过。产物检查包含AppBackButton虚拟宿主class/style透传；键盘处理只在H5生效，小程序不生成重复keydown绑定。
- 本批无后端、数据库或教练Web变更；浏览器用受控API响应，不写正式数据。微信/Android仅编译及包结构检查，不声称新按钮已真机验收。


## 2026-11-02 NP03J动作库白屏与跳转回归

环境：红魔电竞平板Pro NP03J，Android16，WebView148.0.7778.178，1800×2880/400dpi，HBuilderX5.26标准基座。用户完成USB授权，安装与启动无权限阻塞。登录页、首页实际截图检查；用户报告动作详情多次打开后白屏/Tab闪退，自动化快速连点复现重复原生详情窗口。

修复：页面实例离开互斥，另外globalStyle.app-plus配置无动画切页（animationType:none、animationDuration:0）及显式原生背景#0D0D12；H5/微信忽略App专用配置，仍保持原样。只加互斥后实际截图仍白，因此追加原生配置，未宣称已经定位SDK/厂商内部根因。保留硬件加速。

页面互斥：详情成功回调不代表原生过渡结束，不在complete里立即解锁；回到源页面onShow恢复，失败立即恢复并提供提示。动作库/挑选、详情返回与TabBar都接入。没有改动图片、搜索/筛选或计划写入逻辑。

修复后真实平板两轮共48次详情（打开/返回均三连点）通过，每轮只保留一个详情窗体；四个Tab分别连续点击和竞争点击后目标内容均渲染，无白屏复现。脚本额外采集实际ADB画面，中央区域白像素比例超过60%会失败，避免DOM已加载但原生画面全白误判通过。人工查看动作库、计划截图确认深色页面正常。截图位于忽略目录.backups/tablet-navigation，日志在.backups/tablet-np03j。测试通过CDP触发实际页面事件与原生UniApp路由，未模拟路由API或接口响应；不等同物理触摸/横屏/所有训练流程已验收。

复测：先使用App专属环境VITE_APP_API_BASE_URL=http://127.0.0.1:8080构建并运行至pages/action/index，保持USB反向映射。脚本只读，不创建账号/计划/训练；已有写入脚本仍要求隔离库。

```powershell
$env:LIFT_ANDROID_SERIAL='<adb devices中的设备序列号>'
& E:/AndroidSdk/platform-tools/adb.exe -s $env:LIFT_ANDROID_SERIAL reverse tcp:8080 tcp:8080
node scripts/smoke-action-navigation-android.mjs
Remove-Item Env:LIFT_ANDROID_SERIAL
```

基础32项、H5三视口84项、三端构建及平台5项、格式检查通过。微信本批仅构建；Android真机证据仅指上述平板与流程。

App窗体配置依据：[UniApp pages.json官方说明](https://uniapp.dcloud.net.cn/collocation/pages)。采用已支持的原生动画与背景字段，不修改设备WebView版本或系统安全设置。


## 2026-11-02 NP03J业务实体补验

最新实体证据见[TABLET_REGRESSION.md](TABLET_REGRESSION.md)。本机完成档案选择、三指标身体折线、逐组草稿/恢复/提前结束、真实历史与动作成绩、推送采纳后训练、七日场次图。后台61秒校准与原生提示通过，用户确认真实震动，替代本机此前仅模拟器的震感待验状态；不替代其他设备/微信的待验。

本批修改原生测试适配器/脚本及文档，业务源码未变。隔离库账号清理0，恢复App正式8080并核对安装资源中不含8081；完整边界、截图和复测脚本见上表。
