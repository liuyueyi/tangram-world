# 七巧世界 · Android 端

基于 Kotlin + Jetpack Compose 的七巧板剪影拼图游戏。与网页版共用同一套 807 关题库，界面按益智手游的思路重新设计：大按钮、低文案、强反馈，重点打磨「闯关地图 → 剪影拼接 → 星级结算」和「随机剪影连闯」。

## 功能

| 模块 | 说明 |
| --- | --- |
| 首页 | 极简标题 + 三项统计（已拼 / 星星 / 连闯最佳，已拼可点进列表）+「剪影挑战」大卡片 +「继续闯关」+「自由创作 / 我的剪影」入口 + 六章卡片 |
| 章节关卡地图 | 蛇形路径 + 圆形关卡节点：已通关显示章节色与三颗星，当前关卡带呼吸光环，未解锁显示锁，章节末关带金色描边 |
| 关卡页 | 顶部仅返回 / 标题 / 计时 / 提示按钮；舞台白色卡片 + 点阵底纹 + 深色剪影；底部两行大格子托盘 |
| 拼块操作 | 从托盘拖出（1:1 尺寸跟手）、画布内拖动、实时吸附与参考线；选中后底部悬浮工具条：左转 / 右转 45°、翻转（仅平行四边形）、放回托盘 |
| 提示 | 三级灯泡提示：① 圈出第一个未到位槽位；② 显示前两块幽灵；③ 显示完整参考解幽灵。用过提示会降星（0 次 3 星 / 1~2 次 2 星 / 3 次 1 星）。**提示次数全局限制**：初始 3 次、上限 9 次，按钮右上角显示剩余次数，用完提示「闯关可以获得更多」；首次通关按星级奖励（3 星 +2、其余 +1，重复通关不奖励），结算弹窗显示「提示 +N」 |
| 结算 | 星级弹出动画 + 彩带 + 用时 / 步数 + 提示奖励 +「我的拼接方案」预览（按玩家实际摆放与配色重绘七块板）+「下一关 / 再玩一次 / 返回地图」 |
| 已拼列表 | 首页「已拼」卡片可点：按章节分组展示所有已通关关卡，缩略图按玩家通关时的实际摆放重绘，显示星级 / 最佳用时 / 步数，点击可重新挑战；无记录时为空态引导 |
| 剪影挑战 | 从不同章节随机抽 5 关连闯，累计用时越短越好；每关可点一次提示（罚时 +15 秒）；记录历史最佳 |
| 自由创作 | 无目标剪影的 12×9 画布，**默认放大到 180%**，支持双指捏合缩放（70%~400%）、空白处单指平移、右下角 − / 百分比（点击复位）/ + 控件；缩放后拖动拼块依然跟手。点右上角 ✓ 生成剪影预览（七块板并集的深色剪影），可「保存并挑战 / 仅保存 / 继续修改」；未放齐七块或拼块重叠超过 0.05 会提示调整 |
| 我的剪影 | 本地保存的自创剪影列表（SharedPreferences，JSON 持久化）：缩略图、标题、已挑战次数、一键挑战、删除（二次确认）；挑战时以作品并集为剪影、作品摆放为参考解，支持提示与三级星级，不写入主线进度，通关后累计挑战次数 |
| 启动加载页 | 三段式启动：① 系统预览窗口（纸感底色 + 居中七巧板标志，Android 12+ 走系统 SplashScreen）；② 原生启动页 `SplashOverlay`（纯 View，首帧即显示：标志 + 标题 + 9 条中英双语七巧小知识每 4.2 秒轮播 + 加载指示）；③ 后台解析 807 关题库并初始化音效/作品存储，数据就绪且启动页展示满 1.6 秒、Compose 首页首帧上屏后淡出进入首页 |
| 多语言 | 自动（默认，跟随系统：中文系统用中文，其余用英文）/ 中文 / English，设置弹窗内即时切换（`ProgressStore.lang` 持久化）：全部界面文案、章节名与 807 关关卡标题均中英双语（关卡数据含 `titleEn` / `te`） |
| 设置 | 语言（自动 / 中文 / English）、剩余提示次数、音效（ToneGenerator 合成短音）、震动、重置进度 |

## 关卡设计

- **题库**：直接复用网页版 `src/data/levels.generated.ts` 的 807 关（几何 89 / 动物 187 / 人物 88 / 交通 48 / 建筑 71 / 字母与餐具 75 / 创意 249）。
- **导出**：`scripts/export-android-levels.ts` 把每关导出为 `android/app/src/main/assets/levels.json`（version 2，约 333 KB），包含：
  - 参考解槽位（7 块拼块的 `id / type / x / y / rotation / flipped`）；
  - 预计算好的剪影轮廓（MultiPolygon，环为扁平坐标数组，按奇偶规则填充，支持带孔洞剪影）；
  - 章节与关卡的英文标题（`titleEn` / `te`，取自网页版 `src/i18n/content.ts`）。
- **难度曲线**：章节内按原有顺序由易到难线性解锁；每章第一关默认解锁，不强制通关前一章才能体验后面的主题。剪影挑战只从各章前 75% 的关卡抽题，避免随机到过难的图形。
- **星级**：只与提示使用次数挂钩，鼓励独立完成；步数/用时只记录用于展示与挑战。

## 判定与吸附

- **通关判定**（`engine/MatchEngine.kt`）：把剪影与七块拼块栅格化到 64×64 网格，统计覆盖率、重叠、超出：
  - `coverage ≥ 0.97`、`overlap ≤ 0.08`、`excess ≤ 0.16`，7 块全部上板，且**每一块落在剪影内的比例 ≥ 0.6**（`worstPieceInside`）；
  - 单块内占比用于拦截「六块拼好、最后一块丢在剪影外」的假通关：只缺一块小三角形时覆盖率仍有 0.9375，旧阈值（0.92）会误判成功，收紧后覆盖率与单块内占比双重拦截；
  - 另设参考解槽位快路径（每块落在同朝向槽位 0.35 单位内），保证正确解稳定通过；
  - 与导出脚本的校验算法完全一致，807 关参考解全部通过（coverage 最低 1.000 / overlap 最高 0.048 / excess 最高 0.098 / 单块最低内占比 0.778）。
- **吸附引擎**（`engine/SnapEngine.kt`，移植自网页版 `src/engine/snapping.ts`）：
  1. 参考解槽位磁吸（同形状同朝向、阈值 0.75，自动避开已占用槽位）；
  2. 顶点-顶点 > 顶点-边 / 边-顶点（阈值 0.55，拼块间与剪影边都参与，带重叠检查）；
  3. 90° 倍数朝向的拼块回落 0.5 网格（阈值 0.2）。
  - 重叠检查使用凸多边形裁剪求交（七块板均为凸多边形）。
- **旋转/翻转**：45° 步进；翻转只对平行四边形开放（其余拼块翻转等价于旋转，不展示无效按钮）。旋转/翻转后会以放宽的槽位阈值（1.25 单位）重新吸附，只要朝向正确且离槽位不远就自动归位；松手时按抬手坐标再吸附一次，避免最后一帧误差导致「差一点」未归位。

## 工程结构

```
android/
├── app/src/main/
│   ├── assets/levels.json            # 由导出脚本生成，勿手改
│   ├── kotlin/app/tangram/world/
│   │   ├── MainActivity.kt           # 单 Activity，EdgeToEdge，竖屏；原生启动页 → 后台加载 → 挂载 ComposeView 并淡出启动页
│   │   ├── TangramApp.kt             # 轻量页面栈 + 返回键处理 + LocalStrings 注入
│   │   ├── data/                     # 模型、关卡加载、进度存储（含提示次数与通关摆放）、自由创作（FreeCreate）、作品存储（WorkStore）
│   │   ├── engine/                   # 拼块定义、几何、吸附、栅格判定
│   │   ├── game/GameSession.kt       # 单关状态机（拖拽/旋转/提示/计时/通关，支持 freeMode 自由创作）
│   │   ├── i18n/Strings.kt           # AppLang（AUTO/ZH/EN + resolve）、Strings（t/tf）、LocalStrings
│   │   ├── sound/SoundFx.kt          # ToneGenerator 音效
│   │   └── ui/                       # 首页 / 章节地图 / 关卡 / 挑战 / 自由创作 / 我的剪影 / 已拼列表 / 原生启动页 SplashOverlay + KnowledgeTips / 自绘画布（含 CanvasViewport 缩放视口）/ 通用组件
│   └── res/                          # 主题（values / values-v31 系统 SplashScreen）、splash_window 预览窗口、splash_logo 矢量标志、中英字符串、七巧板自适应图标
├── app/src/test/kotlin/.../EngineTest.kt   # 引擎、807 关回归、自由创作、多语言（含自动语言）、提示奖励、已拼摆放、画布视口与加载知识测试（21 项）
└── gradle / build.gradle.kts / settings.gradle.kts
```

- 依赖：AGP 9.2.1（内置 Kotlin）、Kotlin Compose 插件 2.4.21、Compose BOM 2026.11.01、Material3、Activity Compose、core-ktx；`compileSdk = 37`、`minSdk = 26`。
- 画布为纯 Compose `Canvas` 自绘（剪影、拼块、托盘、参考线、提示幽灵、新手引导动画），单手势循环同时处理托盘拖拽与画布拖动，不依赖 SVG/WebView 或游戏引擎。

## 启动性能分析

**问题现象**：点击图标后白屏很久，然后加载页只闪一下便进入首页。

**原因定位**（模拟器 Pixel 6 / android-34，`am start -W` + `OpenGLRenderer` 日志）：

| 阶段 | 耗时 | 说明 |
| --- | --- | --- |
| 系统预览窗口（点击图标 → Activity 首帧） | ≈3~4s | Android 11 及以下没有系统 SplashScreen，预览窗口只画主题的 `windowBackground`；原先是近白色纯色 `#FBFAF7`，Compose 运行时初始化 + 类加载期间看起来就是长时间白屏 |
| 主线程解析 `levels.json` | ≈1.1s | 732 关、约 33 万字符 JSON，原先与 Compose 首帧串联 |
| Compose 首页首帧 | ≈2~3s | 首次组合 + 测量 + 绘制（debug 包尤慢） |

旧版把加载页写成 Compose 组件，等它渲染出来时数据早已解析完，所以加载页一闪而过；真正漫长的白屏发生在 Compose 启动之前。

**现在的启动链路**：

1. **品牌化预览窗口**：`res/drawable/splash_window.xml`（纸感底色 + 居中 116dp 七巧板标志）设为 `windowBackground`，点击图标后系统立刻显示，不再是白屏；Android 12+ 在 `values-v31` 配置 `windowSplashScreenBackground` / `windowSplashScreenAnimatedIcon` 走系统 SplashScreen。
2. **原生启动页 `SplashOverlay`**：纯 Android View（不经过 Compose），在 `MainActivity.onCreate` 里同步 `addView`，几百毫秒内接管预览窗口；标志与预览窗口同位置同尺寸，标题 + 9 条双语七巧小知识轮播 + 加载指示。
3. **后台加载**：`Dispatchers.IO` 解析题库，随后初始化 `SoundFx` / `WorkStore`；数据一就绪就挂载 `ComposeView`（与启动页最短展示 1.6s 重叠，不额外等待），Compose 首次组合的耗时被藏在可见的启动页后面。
4. **首帧后淡出**：`OnDrawListener` 确认 Compose 首帧真正上屏后 260ms 淡出并移除原生启动页；极端情况有 8 秒兜底。
5. **release 包开启 R8**（`isMinifyEnabled` + `isShrinkResources`），有正式凭据时用正式签名，否则仅本地侧载回退调试签名。

**效果**（同一模拟器、`pm clear` 冷启动）：

| 版本 | 首帧可见内容 | 冷启动到首页 | APK 体积 |
| --- | --- | --- | --- |
| 改造前（Compose 加载页，debug） | 3~4s 近白预览窗口 | 5.8~6.2s | 13.9 MB |
| 原生启动页 + 后台解析（debug） | ≈3.1s 品牌启动页（系统预览窗口即时显示标志） | ≈9s（debug 下首页组合很慢） | 13.9 MB |
| 原生启动页 + R8（release） | ≈0.5s 系统预览窗口 → 启动页 | **≈1.9s**（`am start -W TotalTime 1849~1854ms`） | 1.2 MB |

- 后续可做：将 `levels.json` 预编译为二进制或按章节懒加载、添加 Baseline Profile，进一步压缩启动页时间。

## 构建与运行

```bash
cd android
# 需要 JDK 17+ 与 Android SDK（compileSdk 37 / build-tools 37）
./gradlew :app:assembleDebug          # 产物：app/build/outputs/apk/debug/app-debug.apk（约 14 MB）
./gradlew :app:assembleRelease        # 产物：app/build/outputs/apk/release/app-release.apk（R8 压缩，约 1.2 MB）
./gradlew :app:bundleRelease          # 产物：app/build/outputs/bundle/release/app-release.aab（上架用，必须有正式签名凭据）
./gradlew :app:testDebugUnitTest      # 引擎与 807 关回归测试（21 项）
./gradlew :app:installDebug           # 安装到已连接设备/模拟器
```

- 首次联网构建会从 google() / 阿里云镜像拉取依赖；本机若已有 Gradle 缓存可加 `--offline`。
- 更新网页版关卡后，先在仓库根目录执行 `npx tsx scripts/export-android-levels.ts` 重新生成 `levels.json`。

## Google Play 上架

### 签名与密钥安全

**`apkkey.jks` 与签名密码严禁提交到 GitHub**。根目录 `.gitignore` 已忽略 `*.jks` / `*.keystore` / `android/**/signing.properties`，`app/signing.properties.example` 只是不含凭据的模板。Gradle 从下列来源读取正式签名（环境变量优先）：

| 环境变量 | 本地文件键名 | 说明 |
| --- | --- | --- |
| `TANGRAM_KEYSTORE_FILE` | `tangram.keystore.file` | 密钥库路径，相对 `app/` 或绝对路径 |
| `TANGRAM_KEYSTORE_PASSWORD` | `tangram.keystore.password` | 密钥库密码 |
| `TANGRAM_KEY_ALIAS` | `tangram.key.alias` | 密钥别名 |
| `TANGRAM_KEY_PASSWORD` | `tangram.key.password` | 密钥密码 |

本地构建示例（凭据仅存在于当前进程环境，不落盘）：

```bash
cd android
TANGRAM_KEYSTORE_FILE=apkkey.jks \
TANGRAM_KEYSTORE_PASSWORD=... TANGRAM_KEY_ALIAS=<key alias> TANGRAM_KEY_PASSWORD=... \
./gradlew :app:bundleRelease :app:assembleRelease
```

未配置凭据时 `assembleRelease` 会回退调试签名（仅供侧载），而 `bundleRelease` 会直接失败，防止误把未用正式密钥签名的 AAB 传上 Play。

### GitHub Actions 自动构建

`.github/workflows/android-build.yml` 在 `android/` 相关文件推送到 `main`、打 `android-v*` 标签或手动触发时自动构建 AAB + APK：

- 配置 4 个 Actions Secrets：`ANDROID_KEYSTORE_BASE64`（`base64 -w0 apkkey.jks`）、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`，即可自动产出正式签名包并用 `apksigner` 验签；未配置时自动降级为 debug 签名包并给出警告（手动触发可勾选 `require_signed` 强制失败）。
- 打 `android-v*` 标签会自动创建含签名 AAB/APK 的草稿 Release；PR 仅跑单元测试、Lint 与 debug 构建，完全不接触 Secrets。
- 可选 Actions 变量 `TANGRAM_SITE_URL` 覆盖应用内合规文档域名（默认 `https://tangram-world.app`；也可通过 `TANGRAM_SITE_URL` 环境变量或 `local.properties` 的 `tangram.site.url` 本地覆盖）。

签名方案配置同时开启 v1/v2/v3（`enableV1Signing`/`enableV2Signing`/`enableV3Signing`）；由于 `minSdk = 26`（Android 8.0，原生支持 v2），AGP 9 打包时会省略仅用于 Android 6.0 及更早系统的 v1 JAR 签名，`apksigner verify` 显示 v2/v3 通过即属正常，不影响 Play 上架。

**Play App Signing 提醒**：Play 上架使用 AAB 时会启用 Play 应用签名。若这是全新应用，可把当前 `apkkey.jks` 作为上传密钥（Google 会生成独立的应用签名密钥）；若 Google Play 上已有同 `applicationId` 的旧版本且由 `apkkey.jks` 签名，必须在 Play Console 内把该密钥登记为应用签名密钥，否则老用户无法收到更新。密钥库请离线多重备份，丢失后无法向 Google 申请重置。

### 上架前检查项

- 目标 API：`targetSdk = 37`，满足 Google Play 目标 API 要求；Android 17 在大屏上会忽略竖屏锁定，根布局已将内容约束在 600dp 宽度内居中，避免平板拉伸。
- 合规文档：官网提供中英双语 `/privacy`、`/terms`、`/support`（均已预渲染并在页脚互链），分别对应 Play Console 的隐私政策网址、服务条款与网站支持入口；应用「设置」中也有对应三个入口，均指向 `BuildConfig.SITE_URL`。隐私政策中列明了 Android 权限清单、第三方 SDK 清单与数据删除方式。
- 数据安全：应用无网络权限、无第三方 SDK、无账号、无广告/内购、关闭云端自动备份（仅 Android 12+ 本机换机迁移），Play 数据安全表单选「不收集任何数据 / 不共享任何数据」。
- 内容分级：IARC 问卷选益智类、无暴力/无广告/无内购/无个人信息收集，对应 Everyone；目标受众全年龄。
- 上架素材（`android/play-store/`，由根目录 `node scripts/gen-android-play-assets.mjs` 重新生成）：
  - `icon-512.png`（512×512，Play 商店图标）
  - `feature-graphic.png`（1024×500，功能图）
  - `screenshots/en-US/` 与 `screenshots/zh-CN/`（各 6 张 1080×2280，9:19，符合 Play 比例限制；源图 `android/screenshots/70-en-*.png` / `80-zh-*.png`，裁掉底部手势条、保留状态栏飞行模式图标）
  - `listing.json`（中英应用名称、简短说明、完整说明、版本更新说明、截图清单与数据安全/分级参考；完整说明按 GEO 友好结构撰写：首句定义 + 小标题 + 可核对数字 + FAQ）
  - `listing.md`（由 `listing.json` 导出的可读版本，含字段字符数与 GEO 设计说明，可直接复制到 Play Console）

## 界面预览

`android/screenshots/` 目录保存了模拟器（Pixel 6 / Android 14）实机截图：

| 文件 | 内容 |
| --- | --- |
| `01-home.png` | 首页：统计、剪影挑战卡片、继续闯关、章节列表 |
| `02-chapter.png` | 章节关卡地图（第 1 关 2 星、第 2 关解锁） |
| `03-game.png` | 关卡页初始状态：正方形剪影 + 两行托盘 |
| `03-game-drag.png` | 从托盘拖出拼块，选中后底部出现旋转 / 翻转 / 放回工具条 |
| `03-game-rotate.png` | 左转两次后大三角形自动吸附进左侧槽位 |
| `04-hint.png` | 一级提示：虚线圈出第一个未到位槽位 |
| `05-complete.png` | 通关结算弹窗：玩家拼接方案预览、星级、用时 / 步数、下一关 / 再玩一次 / 返回地图 |
| `06-challenge.png` | 剪影挑战：5 关进度点、累计计时、+15 秒提示 |
| `07-settings.png` | 设置弹窗：音效、震动、重置进度 |
| `08-home-new.png` | 新版首页：新增「自由创作 / 我的剪影」入口 |
| `09-settings-lang.png` / `09-settings-lang-en.png` | 设置弹窗的语言切换行（中文 / English 即时生效） |
| `10-home-en.png` | 英文首页（Tangram World） |
| `11-create.png` | 自由创作页：12×9 点阵画布 + 七块板默认正方形，隐藏托盘 |
| `12-create-drag.png` | 自由创作：拖动拼块与选中工具条 |
| `13-create-preview.png` | 剪影预览弹窗：七块板并集剪影 + 保存并挑战 / 仅保存 / 继续修改 |
| `14-custom-game.png` | 挑战我的剪影：作品剪影 + 托盘 |
| `15-custom-hint.png` | 挑战我的剪影：提示槽位高亮 |
| `16-works.png` | 我的剪影列表（英文） |
| `18-chapter-en.png` / `19-game-en.png` | 英文章节地图与关卡页 |
| `21-create-zh.png` / `22-create-overlap.png` | 中文自由创作页与重叠提示 |
| `23-works-zh.png` / `24-works-delete.png` | 中文我的剪影列表与删除确认弹窗 |
| `30-home.png` | 首页：「已拼」卡片带可点击箭头 |
| `31-completed.png` / `38-completed-2.png` | 已拼列表：按章节分组、玩家拼接方案缩略图、星级 / 用时 / 步数 |
| `32-game-hints0.png` / `34-hints-empty.png` | 提示次数为 0 的按钮徽标与「提示次数用完了，闯关可以获得更多」提示条 |
| `37-complete-reward.png` | 通关结算：3 星 + 玩家拼接方案 +「提示 +2」奖励 |
| `39-create-zoom.png` / `40-create-zoom-in.png` | 自由创作默认 180% 视图与放大到 281% |
| `41-create-pan.png` / `42-create-zoom-drag.png` / `43-create-zoom-reset.png` | 画布平移、缩放后拖动拼块、点击百分比复位视图 |
| `60-splash-preview.png` | 点击图标后立刻出现的系统预览窗口：纸感底色 + 居中七巧板标志（不再是白屏） |
| `61-splash-overlay.png` | 原生启动页 SplashOverlay：标志 + 标题 + 七巧小知识卡片 + 加载指示（系统为英文时自动显示英文） |
| `62-home.png` | 启动页淡出后进入首页（release 包冷启动约 1.9s） |
| `51-home-auto.png` / `52-settings-lang-auto.png` / `53-settings-zh-auto.png` | 默认「自动」语言（系统 en-US → 英文首页）与设置里的 自动 / 中文 / English 三选一 |
