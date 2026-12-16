# 从一次点击读懂 Northstar Executor

[返回首页](../README.md) · [排程算法](algorithms.md) · [数据与接口](api.md) · [发布检查](release.md)

一份本地服务对应一个所有者。浏览器负责交互、计算候选计划和展示差异，Node.js 负责会话、整体验证及持久化。浏览器和服务端共同导入 [plan.mjs](../src/plan.mjs)，因此同一份 JSON 在导入、预览和写入时遵循相同的数据约束。

```mermaid
flowchart LR
    User[浏览器] --> App[App 与 Workspace]
    App --> Editor[任务与模板编辑器]
    Editor --> Rules[plan.mjs]
    App -->|同源 JSON| Local[本地 HTTP 服务]
    Local --> API[api.mjs]
    API --> Rules
    API --> DB[(SQLite)]
    App --> World[时钟与天气]
    User -->|独立窗口| World
    World -->|城市编号| Local
    API -->|天气分支| Weather[天气接口]
    Weather --> Sources[Open-Meteo 或 MET Norway]
```

## 1. 启动和页面选择

[构建脚本](../scripts/build.mjs) 用 esbuild 从 [app.jsx](../src/app.jsx) 打包 JSX、TS 和 TSX。字体以 data URL 内嵌，JS 和 CSS 写到 `dist/web`，另复制 [HTML](../public/index.html) 和图标。Node 入口分别打包为 `dist/local.mjs`、`dist/reset.mjs`，旁边放置 `schema.sql`。源码修改后执行 `npm run dev` 会构建一次并启动服务。没有自动热更新，也没有独立的 TypeScript 类型检查步骤。

[本地入口](../server/local.mjs) 以工作目录为基准解析 `.data` 和 `dist/web`。它打开数据库、检查是否已认领，再监听 `127.0.0.1`。本地端口默认 4180。静态资源按固定路径表提供，`/api/` 请求转成标准 `Request` 交给 [API](../server/api.mjs)。仅复制静态页面无法完成认领和保存。

| 入口 | 发生什么 | 状态在哪里 |
| --- | --- | --- |
| 首次访问 | `App.init` 请求 `status`，未认领时显示创建账号页。[Login](../src/ui.jsx) 从地址片段读取认领凭据，暂存到 sessionStorage，并从地址栏去掉片段 | 成功创建后，用会话读取 `state`，显示初始引导 |
| 已登录 | `App.enter` 读取计划、版本和可撤销标记，挂载 `Workspace` | 当前快照在 React 状态中，持久副本在 SQLite |
| 示例工作区 | 登录页选择体验，`demo()` 构造示例计划，保存与撤销走内存分支 | 刷新后丢弃示例修改。天气开关独立生效 |
| `/?view=world` | 根组件直接渲染 `World`，跳过 `App.init` 和账号计划读取 | 浏览器偏好、系统时钟和可选天气查询 |

## 2. 从任务草稿到数据库

以“新增 75 分钟任务并找时间”为例。`Workspace` 每 15 秒更新当前时刻，按照计划时区计算 `now`。日期选择、当前页和弹窗保存在界面状态中。这些状态不会变成计划字段。

```mermaid
sequenceDiagram
    actor U as 用户
    participant E as TaskEditor
    participant P as plan.mjs
    participant W as Workspace
    participant A as API
    participant D as SQLite
    U->>E: 找时间
    E->>P: suggest 计算时段
    P-->>E: 新增块
    E->>P: place 应用变动并整体验证
    P-->>E: state 和 moved
    E-->>U: 显示候选安排和受影响任务
    U->>E: 确认安排
    E->>W: save 候选计划
    W->>P: validate
    W->>A: POST /api/save
    A->>P: validate
    A->>D: 按 version 和 generation 条件更新
    alt 成功或命中最近一次请求回执
        A-->>W: version 和 undo
        W-->>U: 更新当前快照
    else 版本冲突
        A-->>W: 409
        W-->>U: 保留草稿，提示导出或刷新
    end
```

[TaskEditor.prepare](../src/Editors.jsx) 按模式生成任务。自动模式先清空旧块并调用 `suggest`。手动指定时间或固定事件生成一个锁定块，总用时等于时段长度加已记录分钟。待安排模式清空时段。保留原安排时沿用原块。所有路径都经过 `place`。取消预览不会调用保存。

确认时，`submit` 检查预览是否已跨日，并检查本次自动安排在今天的起点是否已经到达。过期会要求重新预览。`Workspace.save` 用 `lock.current` 避免同一界面重复提交。其他窗口并发修改依靠服务端版本比较处理。

保存成功后，浏览器使用已经校验的本地计划和服务端回执更新页面。撤销需要再读取一次 `/api/state`，因为上一步快照只保存在服务端。网络层出现 `TypeError` 会用同一载荷重试一次。遇到 HTTP 错误不会不断重试，也没有离线队列。详见[版本与重试示例](api.md)。

## 3. 首页面板如何从计划推导

- `Today` 对选中日调用 `items`，按时间列出时段。今天的下一项过滤已完成、前置未完成和已结束的块，因此正在进行的活动也可能入选。
- `Week` 按周一划分周视图。`Goals` 通过 `task.goal` 关联任务，里程碑各自保存勾选状态。`Review` 根据完成日、截止日与记录日分别计算周指标，详细口径见[排程与统计规则](algorithms.md)。
- `Assistant` 实现 Penelope 的四个固定问题。今天和明天使用当天块列表，过滤后用 `Set` 对同一任务去重。临近截止取所有未完成且截止日不晚于今天加七天的项目，包含逾期项。待安排调用 `pending`。查询都在浏览器完成，无需模型服务。
- [Sky.jsx](../src/Sky.jsx) 用固定种子与 Canvas 绘制背景。日程页挂载 [World](../src/world/World.jsx) 的嵌入模式，与独立时钟共用组件。

## 4. 世界时钟、天气与动效

### 两套时间基准

日程使用 `plan.zone`。时钟根据浏览器时区初选城市，允许用户切换到[内置城市](../src/world/world.mjs)。城市选择不会改动日程时区。`Clock` 在页面可见时每秒重新读取当前时间，恢复可见时立即同步。自动夜色采用所选城市当地时间 22:00 至次日 07:00。城市、钟面、配色、天气及动效偏好保存在浏览器 localStorage 中。

天气明暗由 [daylight](../src/world/solar.mjs) 估算。先根据 UTC 年内日序、当年总天数和小时求年内相位，再由三角级数近似时间方程和太阳赤纬。把 UTC 分钟、时间方程和经度修正合成时角 H。纬度为 φ，赤纬为 δ 时，判定白天的条件如下。

```text
sin(φ) sin(δ) + cos(φ) cos(δ) cos(H) > cos(90.833°)
```

所以傍晚可能看到夜间天气背景，同时钟面仍使用日间配色。

### 查询、合并请求和失效

1. `Forecast` 挂载、页面恢复可见以及每隔 10 分钟触发检查。隐藏状态跳过自动查询，已有请求时跳过重复请求。切换城市会取消旧请求，单次浏览器等待上限 12.5 秒。
2. [weatherService](../server/weather.mjs) 在账号查询前处理天气，按内置编号查坐标。`pending` 用城市编号共享同一份进行中的 Promise。`cache` 在当前进程内复用结果，重启后清空。
3. 依次尝试 Open-Meteo、MET Norway，每个来源等待最多 5 秒。[解析器](../src/world/weather.mjs) 统一输出版本 2 的天气对象。备用源选过去一小时内最近一条记录，将下一小时天气符号映射到天气码。缺少的最高温、最低温、体感和降水概率保留为 `null`。
4. `validWeather` 核对城市、数据版本、温度、天气码和时间戳。观测时间距现在须小于 3 小时，超前须小于 1 分钟。`freshUntil` 把上游到期时间限制在抓取后 10–20 分钟，缺省取 10 分钟。手动刷新在成功后的 60 秒内可以复用缓存。
5. 两个来源都失败时，仍有效的旧数据标记 `stale`，无有效数据返回 503。失败结果缓存 30 秒。客户端遇到连接错误时也检查上一次结果，超出有效期就显示暂无天气。日程保存不等待天气查询。

### 渲染过程

[WeatherScene](../src/world/WeatherScene.jsx) 根据天气码、可见性和动效偏好控制画面。[WebGL 着色器](../src/world/weather-renderer.ts) 使用固定种子生成 256 × 256 噪声纹理，以 0.53、0.27、0.13、0.07 的权重叠加四层不同频率的噪声。云层按覆盖度调整密度阈值，沿视线采样并按透明度累积颜色，偏移采样用于估计阴影。三组云层的尺度和移动速度不同。

[动效组件](../src/world/weather-atmosphere.tsx) 叠加雨雪粒子。用 `requestAnimationFrame` 驱动，绘制间隔至少 50 毫秒。粗指针设备与普通设备分别限制天空画布宽度以控制开销。动画速度来自视觉参数，不能用来推断真实风速。

## 5. 修改功能时从哪里入手

| 变更 | 先读 | 回归点 |
| --- | --- | --- |
| 排程偏好、冲突或依赖 | [plan.mjs](../src/plan.mjs)、[Editors.jsx](../src/Editors.jsx) | 区分建议策略与保存约束，检查预览和失败时的原计划 |
| 新增持久字段 | [计划结构](../src/plan.mjs)、[应用状态](../src/app.jsx)、[接口](../server/api.mjs) | 旧快照、默认值、备份导入和体积限制 |
| 账号与存储 | [schema.sql](../server/schema.sql)、[SQLite 适配器](../server/sqlite.mjs)、[重置入口](../server/reset.mjs) | 旧会话、版本竞争、撤销和实例隔离 |
| 城市与天气 | [城市数据](../src/world/world.mjs)、[服务](../server/weather.mjs)、[天气测试](../test/weather.test.mjs) | 切换城市、跨日、上游缺字段和全部离线 |
| 样式与窄屏 | [全局样式](../src/style.css)、[世界时钟样式](../src/world/world.css) | 首页嵌入、独立窗口、全屏退出和键盘操作 |

[Worker 入口](../server/worker.mjs) 将环境中的 DB、ASSETS 和 NSE_SETUP_KEY 传给公共逻辑。当前构建与本地验证针对 Node.js 和 SQLite，尚未验证远端 D1 部署。
