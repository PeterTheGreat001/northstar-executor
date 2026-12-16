# 首次发布检查

[返回首页](../README.md) · [排程算法](algorithms.md) · [运行架构](architecture.md) · [数据与接口](api.md)

目标版本为 `0.1.0-alpha.3`。本页供维护者复查候选版本。支持路径是个人自部署、单所有者、本地 Node.js 服务与 SQLite。Worker 与 D1 尚未进行部署验证。

## 1. 审核提交范围

从通用版源码根目录运行。以下命令只读本地状态。

```sh
git status --short
git diff --cached --stat
git diff --cached --check
git ls-files
git check-ignore .data/northstar.sqlite .data/setup-key.txt .env northstar-2027-03-08.json dist/web/app.js node_modules/
git remote -v
```

- 检查列表中的源码、字体、测试、示例、构建脚本、锁文件、说明和工作流。确保截图来自示例工作区，未包含私人日程、地址栏中的认领值或会话信息。
- 排除数据库及附属文件、密钥、个人备份、日志、依赖目录、构建产物、临时压缩包与私人版资料。自定义 `NSE_DATA_DIR` 和手动改名的备份可能不匹配忽略规则，应另行检查。忽略规则不会自动取消已跟踪的文件。
- 核对 [MIT 许可证](../LICENSE) 与 README 和包元数据中的许可标识。检查[第三方声明](../THIRD-PARTY-NOTICES.md) 是否涵盖字体和运行依赖。`package.json` 中 `private: true` 用于防止误发 npm 包。
- 对照 [package.json](../package.json)、[锁文件](../package-lock.json) 和 README 的版本号。若已有提交，检查将要公开的历史和作者信息。

## 2. 从独立目录复验

首次提交前可以用 Git 索引生成候选包。下面的 PowerShell 命令只归档已经暂存的文件，创建唯一临时目录，并从解压后的源码运行验证。未暂存的修改不会进入归档。

```powershell
$trial = Join-Path ([System.IO.Path]::GetTempPath()) ("nse-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $trial | Out-Null
$archive = Join-Path $trial "source.zip"
$tree = git write-tree
git archive --format=zip --prefix=northstar-executor/ --output="$archive" $tree
Expand-Archive -LiteralPath $archive -DestinationPath $trial
Push-Location (Join-Path $trial "northstar-executor")
try {
    npm ci --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "依赖安装失败" }
    npm run verify
    if ($LASTEXITCODE -ne 0) { throw "验证失败" }
} finally {
    Pop-Location
}
Get-FileHash -Algorithm SHA256 -LiteralPath $archive
```

`npm run verify` 依次构建、运行 `node:test` 和执行示例。构建成功说明能打包，不能替代浏览器交互和天气联网检查。

| 验证目标 | 可单独执行的命令 |
| --- | --- |
| 窗口、拆分、模板、备份及容量 | `node --test test/plan.test.mjs` |
| 时间取整、前置、续做、改期失败与已知反例 | `node --test test/algorithm-boundaries.test.mjs` |
| 认领、并发写入、重复请求、撤销和会话 | `node --test test/api.test.mjs` |
| 时区、城市、请求合并、缓存与来源回退 | `node --test test/weather.test.mjs` |
| 文档相对路径和备份样例 | `node --test test/docs.test.mjs` |
| 整块优先与当日拆分 | `npm run example` |

[GitHub Actions 配置](../.github/workflows/verify.yml) 在 main 分支推送、拉取请求或手动触发时使用 Ubuntu 和 Node.js 24 运行相同的安装与验证命令。工作流只申请仓库内容读取权限，没有发布步骤。推送后应单独查看实际运行结果。

## 3. 使用空白实例验收

在解压并构建后的新目录中启动。若本机另有服务，指定空闲端口和独立数据目录。下面的命令仅影响当前 PowerShell 会话。

```powershell
$env:PORT = "4181"
$env:NSE_DATA_DIR = Join-Path ([System.IO.Path]::GetTempPath()) ("nse-data-" + [guid]::NewGuid().ToString("N"))
npm start
```

| 场景 | 可观察结果 |
| --- | --- |
| 首次打开并进入示例 | 首页出现时间和天气面板。编辑示例并刷新，仍可认领空白实例 |
| 创建本地账号并重启同一实例 | 无需再次认领。登录后保留日程，普通入口没有认领值 |
| 分别套用学生和职场模板 | 两类事件可共存。改动其中一项后清理该模板，该项仍保留 |
| 新建有截止日的任务，插入重叠事件 | 确认前可查看改期清单，取消后时间不变。已锁定的冲突项阻止改期 |
| 记录部分进度并重新安排 | 原时段释放，剩余分钟正确。执行撤销后只能回到上一步 |
| 两个窗口修改同一版本 | 后提交的窗口提示冲突，可导出草稿，刷新后看到先提交的版本 |
| 导出后恢复到另一空白测试实例 | 日程和计划偏好恢复，目标账号保持不变 |
| 切换城市、关闭天气、打开独立窗口、缩窄屏幕 | 计划时区不变，时钟可单独使用。窄屏上天气面板位于概览下方 |
| 天气上游不可用 | 显示可用缓存或暂无数据，仍可编辑和保存日程 |

## 4. 区分分发物

源码包由审核过的 Git 文件生成，需要安装依赖和构建。Windows 运行包需要已生成的 `dist/`、`Start-NSE.cmd` 和对应版本的使用说明。两者均应保留 `LICENSE` 和 `THIRD-PARTY-NOTICES.md`，排除 `.data`。公开前记录版本、对应提交、验证环境、包的 SHA-256 和已知限制，并确认发布范围与授权。
