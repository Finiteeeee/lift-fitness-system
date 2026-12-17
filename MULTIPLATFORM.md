# Lift 多端探路记录

日期：2026-10-26。构建通过与 IDE/设备启动分别验收。

| 目标 | 命令 | 产物 | 当前证据 |
| --- | --- | --- | --- |
| H5 | pnpm build:h5 | dist/build/h5 | 构建通过；9 项浏览器回归通过 |
| 微信 | pnpm build:mp-weixin | dist/build/mp-weixin | 构建通过，开发工具已实际显示首页和登录页，卡片布局修复后已复核 |
| Android App | pnpm build:app | dist/build/app | 构建通过；红米 K60 Ultra 标准调试基座已安装并启动，截图验收首页/登录页 |

## 本机环境与授权

- 微信开发者工具：`E:\微信web开发者工具\微信开发者工具.exe`，CLI 为同目录 `cli.bat`。
- HBuilderX：`E:\HBuilderX\HBuilderX.exe`，CLI 为同目录 `cli.exe`，版本 5.26。
- 历史阻塞：微信 CLI 服务端口曾关闭；用户已手动开启并报告登录完成，当前服务端口为 `63875`（本机会话配置，不是业务 API 端口）。
- 历史游客 AppID 导入曾返回 code 10；用户现已配置可用 AppID 并选择“不使用云服务”，重新构建后 CLI `open` 返回成功。
- 微信模拟器实际显示首页；通过底部“我的”进入个人中心，再点击“登录/注册账号”，成功显示登录表单。本次不进行真实账户登录和数据库写入。
- HBuilderX 当前显示未登录，设备查询时自动安装“App真机运行”插件；工程根目录已成功导入。
- 历史启动曾返回“未检测到可运行设备”；用户已连接红米 K60 Ultra（23078RKD5C）并完成 USB 调试授权。
- 首次安装基座返回 `INSTALL_FAILED_USER_RESTRICTED`，按人在回路要求停止；用户手动开启 USB 安装后，基座安装、资源同步及 App 启动成功。
- 分别以 `--pagePath pages/login/login` 和 `--pagePath pages/index/index` 启动，ADB 截图确认登录表单、首页统计条/空状态、图标及悬浮导航显示；不进行真实账号登录或训练数据写入。

## 编译器与基座一致性

- 本机 HBuilderX/标准基座为 5.26；原 5.33 alpha 编译器在真机弹出 HTML5+ Runtime SDK 版本不匹配警告，不能仅凭编译成功验收。
- 六个 UniApp 编译/运行依赖已统一锁定到 `3.0.0-5020620260917001`（5.26 稳定版），Vue 3.4.21、Pinia 2.1.7、DCloud types 3.4.31 与之配套，避免跨版本 peer 冲突；`pnpm peers check` 无问题。
- 重新构建并冷启动后，首页与登录页不再出现版本警告。依赖兼容断言见 `tests/multiplatform.test.js`。以后升级时须同步核对 HBuilderX/基座，不单独升级 UniApp 的某一个包。
- 最终版本验证：H5/微信/App 构建通过，基础 7 项、平台 3 项、H5 浏览器回归 9 项通过；基座是调试安装，未生成正式签名 APK。

## AppID 状态

请在 src/manifest.json 填写自己的微信 AppID。
DCloud AppID 仍为原有占位 `__UNI__FITNESS`；需用户在 HBuilderX 登录后获取真实 AppID。未伪造、代填其他应用的 ID，也未调用云打包或上传项目。

## 复现与验收

正式发行前先运行 `pnpm check:release`。它按 Vite 的 production 模式读取配置，要求会员端 API 使用 HTTPS 域名，且不带路径或末尾斜杠。App 专用覆盖如有配置也会检查，临时 Cloudflare 域名和面试诊断开关会报错。日常构建和隔离预览继续使用各自的开发配置。

预检只验证地址配置。正式环境仍需部署可访问的后端、配置微信合法请求域名与后端 CORS，并用实际发行配置重新构建。App 资源需要正式 DCloud AppID 和签名配置才能生成发行安装包。

1. `pnpm install` 后执行 H5、微信、App 三个构建命令。
2. 执行 `pnpm test`、`pnpm test:platform`；平台检查要求先完成构建。
3. 微信 IDE 导入 `dist/build/mp-weixin`，观察首页，再进入“我的 → 登录/注册”，记录控制台与截图。
4. HBuilderX 导入 `dist/build/app` 资源工程并连接 Android 基座/模拟器，启动首页，再进入登录页。若用 CLI 源工程运行，则导入项目根目录。
5. 分别验证图标、深灰底板、文字、状态栏和底部导航；相关失败须记录并修复后重新构建。

微信实测发现公共卡片没有继承页面布局类，统计条与空状态纵向堆叠。已按照 UniApp 官方 manifest 配置开启 `mp-weixin.mergeVirtualHostAttributes: true`，编译后的 AppCard/AppPage/AppDock 包含 `virtualHostClass` 和 `virtualHostStyle`，重新导入后确认布局恢复。对应回归断言纳入 `tests/platform/build.test.js`。

### Android 人工准备

- 模拟器方式：在 Android Studio 的 Device Manager 中启动一个 Android 虚拟设备，等待系统桌面显示。
- 手机方式：USB 连接电脑，在手机开发者选项中开启 USB 调试，并在手机出现的 RSA 授权弹窗中确认本电脑；这些安全授权由用户完成。
- 红米设备若安装失败且报 `INSTALL_FAILED_USER_RESTRICTED`：由用户在开发者选项开启“USB 安装”，保持手机解锁并确认安装；无需为本次启动启用 OEM 解锁或关闭系统安全防护。
- 准备后在 HBuilderX“运行 → 运行到手机或模拟器”中确认可看到该设备，再继续启动验收。若列表仍为空，需检查 USB 驱动或模拟器 ADB 连接。

阶段①只要求页面启动；真实登录依赖独立后端与可达地址，不以未部署接口导致的登录请求失败判定编译失败。H5 端到端测试使用受控响应，不能替代上述两项启动验收。

## 网络与降级

### Android 系统手势栏

红米真机曾在页面底部显示白条，截图确认它属于系统手势导航栏。`src/utils/android-window.js` 在 App 回到前台时将该区域设为 `#0D0D12`，保留浅色指示条；根据 SDK 版本处理导航栏标志及系统对比度设置。入口使用 `APP-PLUS` 条件编译，iOS 跳过，H5/微信不包含调用。已通过真机重启与截图确认白边消失；对应测试位于 `tests/android-window.test.js`。本修复保留系统手势区域和页面按钮的安全距离。

复制 `.env.example` 到 `.env.local` 配置 `VITE_API_BASE_URL`。Android Studio 默认模拟器访问电脑通常使用 `10.0.2.2`，实体手机使用可达局域网地址或 HTTPS 域名。微信正式环境需配置合法 HTTPS 域名；项目保持域名检查开启，不把关闭检查作为发布配置。

运行时只使用包内 PNG 图标。模糊与大光晕保留在 H5，小程序/App 使用无模糊深灰底板；主题由 `page` 提供，`:root` 与浏览器专用样式只对 H5 编译。后续真机仍需验证组件样式共享、软键盘和长列表滚动。
