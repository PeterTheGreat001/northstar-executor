# 数据结构、接口与恢复

[返回首页](../README.md) · [运行架构](architecture.md) · [排程算法](algorithms.md)

本文描述 0.1.0-alpha.3 的应用内部协议。路由见 [server/api.mjs](../server/api.mjs)，调用方见 [src/ui.jsx](../src/ui.jsx) 和 [src/app.jsx](../src/app.jsx)。本地默认地址为 `http://127.0.0.1:4180`。服务按配置端口检查 Host，浏览器和 API 使用同一来源。

## 一份可以导入的格式 1 备份

下例只含一个虚构任务。可复制为 UTF-8 JSON，在**空白测试实例**中导入。恢复会替换当前计划和排程偏好。请先保留原备份。

```json
{
  "format": "northstar",
  "version": 1,
  "exported": "2027-03-08T00:00:00.000Z",
  "plan": {
    "zone": "Asia/Shanghai",
    "carryLimit": 30,
    "days": [0, 1, 2, 3, 4],
    "windows": [{ "start": "09:00", "end": "12:00" }],
    "tasks": [
      {
        "id": "a04d37cf-17c9-4d6d-8cda-908e70224225",
        "title": "整理笔记",
        "kind": "task",
        "duration": 30,
        "slots": [
          { "day": "2027-03-08", "start": "09:00", "end": "09:30", "locked": false }
        ],
        "note": "",
        "priority": "normal",
        "split": false,
        "due": "2027-03-08",
        "parent": "",
        "goal": "",
        "source": "",
        "changed": false,
        "doneOn": "",
        "records": []
      }
    ],
    "goals": [],
    "templates": []
  }
}
```

`download` 生成 `northstar-YYYY-MM-DD.json`。`readBackup` 检查 `format` 与格式版本，再调用 [validate](../src/plan.mjs) 校验 `plan`。`exported` 记录导出时间，不决定恢复顺序。备份不含账号、密码、会话、撤销历史或浏览器里的时钟偏好。它包含明文日程、笔记和执行记录，请勿公开。

## 字段约束

计划及其嵌套对象采用严格结构。向对象添加字段时需要同步更新校验和旧数据兼容逻辑。日期范围为 1900-01-01 至 9999-01-01，钟点为 00:00 至 23:59。标题和步骤文字去除两端空白后长度为 1–160。

| 字段 | 含义与约束 |
| --- | --- |
| `zone` | 可被 `Intl.DateTimeFormat` 使用的时区名，最长 80 |
| `days`、`windows` | 1–7 个星期值，周一为 0。1–4 个同日、互不重叠的可用时段，要求开始早于结束 |
| `carryLimit` | 每日续做上限，整数 15–720，缺省 30 |
| `tasks` | 最多 2,000 项，`id` 为 UUID，`kind` 为 `task` 或 `event` |
| `duration`、`priority`、`split` | 预计 1–1,440 分钟，优先级 high / normal / low，缺省 normal。布尔值控制自动拆分 |
| `slots` | 每项最多 100 块，保存日期、起止钟点和锁定标志。事件恰有一个锁定块 |
| `parent`、`goal`、`source` | 依次指向前置任务、目标、来源模板编号。无关联时使用空字符串 |
| `due`、`doneOn`、`changed`、`note` | 截止日、完成日可为空字符串。手动修改标记为布尔值。备注最多 4,000 字符 |
| `records` | 每项最多 500 条。`day` 为记录日，`minutes` 为 0–1,440 的整数，`note` 最长 500，可选 `final` 用于撤回完成记录 |
| `goals` | 最多 200 项。每项目标包含 `id, title, steps`，步骤为 `{label, done}`，最多 50 个 |
| `templates` | 最多 100 项。包含 `id, type, title, start, weeks`，类型为 student 或 work，重复 1–24 周。具体钟点保存在生成的事件中 |

**大小限制分三层。** 浏览器选择文件时上限为 12,000,000 字节。HTTP 请求体最多 1,600,000 字节。服务端把校验后的计划重新紧凑序列化，其 UTF-8 长度最多 1,500,000 字节。导入预览通过仍可能在提交时因容量失败。

## 请求与响应

POST 要求 `Origin` 与服务来源一致，`Content-Type` 以 `application/json` 开头。下表中的字段列表表示 JSON 对象。GET 通过查询字符串传参。正常响应为 HTTP 200。

| 方法与路径 | 前提和输入 | 成功返回 |
| --- | --- | --- |
| `GET /api/status` | 无需登录 | `{setup, authenticated}`。setup 为 true 表示尚未认领 |
| `GET /api/weather?city=tokyo` | 无需登录，内置城市编号，可加 `&refresh=1` | 天气对象，含 `schema, city, temperature, code, observedAt, fetchedAt, provider` 等，旧数据可能有 `stale` |
| `POST /api/setup` | 未认领，`{name, password, key, zone}` | `{ok:true}` 并设置会话 Cookie |
| `POST /api/login` | `{name, password}` | `{ok:true}` 并设置会话 Cookie |
| `GET /api/state` | 已登录 | `{name, version, plan, undo}` |
| `POST /api/save` | 已登录，`{version, requestId, plan}` | `{version, undo:true}` |
| `POST /api/undo` | 已登录且有上一步，`{version, requestId}` | `{version, undo:false}`，随后重新读取 state |
| `POST /api/password` | 已登录，`{old, password}` | `{ok:true}`，清除 Cookie，需重新登录 |
| `POST /api/logout` | 已登录，`{}` | `{ok:true}`，删除当前会话并清除 Cookie |

账号去空白后须非空，原始长度上限 50。密码长度 8–128。保存与撤销的 `version` 是整数，`requestId` 为最长 64 的字符串，前端用随机 UUID。`save` 发送上例的 `plan` 内层对象，外层备份格式版本不参与并发控制。

错误通常返回 `{"error":"提示文字"}`。400 表示参数或请求格式错误，401 表示登录失败或会话失效，403 表示来源、请求类型或认领凭据不符合要求，409 表示并发或实例状态冲突，413 表示超限，422 表示计划违反约束，429 表示尝试过多，503 表示服务暂不可用。本地 HTTP 层提前拒绝的请求可能只有状态码。

## 写入、重复请求和撤销

[表结构](../server/schema.sql) 中 `owner` 限制主键为 1。`plan` 存放整份计划文本，`previous` 最多存一份旧计划。`version` 从 0 开始，每次成功写入或撤销都递增。`generation` 是会话代数，改密或重置密码时递增。两个计数器各有用途。

保存的核心是单条带条件的 SQL 更新。参数依次为已校验的计划、请求摘要、客户端看到的版本和服务端验证会话时读取的代数。

```sql
UPDATE owner
SET previous = plan, plan = ?, version = version + 1, receipt = ?
WHERE version = ? AND generation = ?
```

撤销将 `plan` 设为 `previous` 并清空 `previous`，额外要求 `previous IS NOT NULL`。受影响行数为零时，如果当前代数下的最近一次回执仍等于这次请求摘要，返回原成功结果，否则返回 409。摘要是路由短名 `save` 或 `undo` 后接原始请求正文文本的 SHA-256。正文空格、属性顺序或请求编号发生变化都会改变摘要。

| 时间顺序 | 客户端动作 | 数据库结果 |
| --- | --- | --- |
| 1 | A、B 两个窗口都读取版本 0 | 当前 P0，无可撤销快照 |
| 2 | A 用版本 0 保存 P1 | 版本 1，当前 P1，前一份 P0 |
| 3 | A 未收到响应，原样重发同一请求 | 返回版本 1，快照不变 |
| 4 | B 以版本 0 保存另一方案 | 409。B 可导出草稿并重新读取最新计划 |
| 5 | A 用版本 1 撤销 | 版本 2，当前 P0，清空上一步 |
| 6 | 再次发送第 2 步请求 | 409，最近的回执已换成撤销请求 |

这个机制只记住最近一次成功写入的摘要。它不合并不同窗口的改动，也不提供多步历史。可执行复现见 [API 测试 F](../test/api.test.mjs)。

## 账号和本地存储

- [local.mjs](../server/local.mjs) 在尚未认领时生成 `setup-key.txt`。浏览器从 `#setup=` 读出它并随初始化请求提交。服务使用 `INSERT OR IGNORE` 竞争唯一的所有者行，成功后清理凭据文件。
- [api.mjs](../server/api.mjs) 使用随机盐和 PBKDF2-HMAC-SHA-256 派生 256 位结果，迭代 100,000 次。创建和登录共用固定 10 分钟计数窗口，超过 25 次返回 429，成功后清理对应计数。
- 会话 Cookie 名为 `nse_session`，有效期 7 天，设置 HttpOnly、SameSite=Strict 和 Path=/，HTTPS 下附加 Secure。`sessions` 表保存随机令牌的 SHA-256 摘要、会话代数和到期时间。旧代数会话无法继续通过校验。
- [SQLite 适配器](../server/sqlite.mjs) 通过 `DatabaseSync` 打开数据目录里的 `northstar.sqlite`，设置 5 秒忙等待，并执行建表语句。账号控制应用访问，数据库里的计划文本没有加密。重置入口和备份操作见[首页](../README.md)。
