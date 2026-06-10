# nosay

基于 **LLBot / OneBot11** 的 QQ 群聊敏感消息检测与人工通知系统。

> **只检测，不处置。** 系统不删消息、不禁言、不踢人，仅在检测到疑似敏感内容时，私聊通知人工审核员。最终是否处理由人决定。

---

## 特性

- **三层检测流水线**，命中即短路，越往后成本越高：
  - **L1 关键词** —— 基于 `mint-filter`（DFA 自动机），毫秒级扫描上千词，支持热重载
  - **L2 正则** —— 结构化模式匹配（电话、变体拼接等）
  - **L3 LLM 语义** —— 阿里云通义千问（qwen-plus）兜底前两层漏判，失败安全（超时/报错自动放行，不阻塞）
- **文本归一化对抗变体**：繁简转换、全角半角、去零宽字符、去夹字符（如 `法&轮&功` → `法轮功`）
- **裸 WebSocket 直连** OneBot11，不依赖机器人框架，稳定可控
- **Web 后台控制台**：词库统计、命中记录、命中趋势、在线增删词、标记已处理
- **可打包成单个 exe**，目标机无需安装任何环境，开箱即用

---

## 架构

```
LLBot(QQ本体) ──反向WS──► nosay (OneBot 连接器)
                              │
                              ▼
                    归一化 → L1关键词 → L2正则 → L3 LLM
                              │ 命中
                              ▼
                    SQLite 落库 + 私聊通知审核员
                              │
                              ▼
                    Web 控制台 (统计 / 词库 / 命中管理)
```

| 层 | 文件 | 说明 |
|----|------|------|
| 接入 | `src/onebot.ts` | OneBot11 反向 WS 服务端，echo 关联实现异步 API 调用 |
| 检测 | `src/plugin-sensitive/` | 归一化 + 三层检测调度 |
| 存储 | `src/store.ts` | better-sqlite3（同步、WAL 模式） |
| 通知 | `src/notifier.ts` | 命中卡片私聊推送审核员 |
| 控制台 | `src/dashboard.ts` + `dashboard-html.ts` | 原生 http + 内嵌单页，零外部依赖 |
| 配置 | `src/config.ts` | 默认值，可被外部 `config.json` 覆盖 |
| 打包 | `scripts/build.mjs` | esbuild bundle + pkg 出 exe |

---

## 技术栈

- **语言/运行时**：TypeScript + Node.js 22，开发用 [tsx](https://github.com/privatenumber/tsx) 直接运行 `.ts`
- **协议**：[OneBot11](https://github.com/botuniverse/onebot-11) 反向 WebSocket（`ws` 库）
- **检测**：`mint-filter`（关键词 DFA）、`opencc-js`（繁简归一）、阿里云 DashScope（OpenAI 兼容端点，裸 fetch 调用）
- **存储**：`better-sqlite3`（原生模块，同步 API）
- **控制台**：Node 原生 `http` + 内嵌原生 JS 单页（无框架、无 CDN，离线可用）
- **打包**：`esbuild` + `@yao-pkg/pkg`

> 选型主线：**能少依赖就少依赖，能用原生就用原生**。这是为了最终能干净地打包成免环境 exe —— 每多一层依赖，打包炸的风险就多一分。

---

## 快速开始（开发）

前置：Node.js ≥ 22，以及一个已登录机器人 QQ 的 **LLBot / LLOneBot**。

```bash
# 1. 安装依赖
npm install

# 2. 配置：复制模板并填写真实值
cp config.example.json config.json
#   编辑 config.json：selfId / guilds / reviewers / llm.apiKey

# 3. 运行
npm run start      # 或 npm run dev（文件改动自动重启）
```

LLBot 端设置反向 WebSocket，地址填：`ws://运行机IP:5140/onebot`

启动后浏览器打开后台控制台：**http://localhost:5141**

---

## 配置说明

配置优先级：**程序目录下的 `config.json`** 覆盖 `src/config.ts` 的内置默认值（深合并）。
异地部署只需改 `config.json`，无需重新编译。

| 字段 | 说明 |
|------|------|
| `ws.port` / `ws.path` | OneBot 反向 WS 监听端口与路径（默认 `5140` `/onebot`） |
| `ws.token` | 与 LLBot 一致的 access token，留空不校验 |
| `selfId` | 机器人 QQ 号 |
| `guildMode` | `whitelist`（仅 `guilds` 列表）或 `all`（所有群） |
| `guilds` | 要管控的群号列表 |
| `reviewers` | 审核员 QQ 号，命中后私聊通知他们 |
| `l1/l2/l3Enabled` | 各检测层开关 |
| `llm.apiKey` | 阿里云 DashScope Key |
| `llm.sampleRate` | L1/L2 未命中消息送 LLM 的抽样率 0~1（控制成本） |
| `llm.minLength` | 文本短于此长度不送 LLM |
| `dashboard.port` | 控制台端口（默认 `5141`） |
| `dashboard.token` | 控制台访问令牌，留空不校验 |

---

## 打包成可执行程序

```bash
npm run build
```

产物在 `release/` 目录：

```
release/
  nosay.exe        # 主程序，已内置 Node 运行时 + SQLite 引擎
  config.json      # 配置模板，部署时填写真实值
  data/nosay.db    # 预置词库（开箱即用）
  使用说明.txt
```

**部署到无环境的机器**：拷贝整个 `release/` 文件夹过去 → 编辑 `config.json` → 双击 `nosay.exe`。详见 [docs/deploy.md](docs/deploy.md)。

> 打包要点：`better-sqlite3` 是原生模块（`.node` 二进制），其二进制以 pkg asset 形式打入 exe；使用 `@yao-pkg/pkg`（而非已停更的 `vercel/pkg`）以支持 Node 22。

---

## 脚本

| 命令 | 作用 |
|------|------|
| `npm run dev` | 开发模式（自动重启） |
| `npm run start` | 运行 |
| `npm run build` | 打包成 exe |
| `npm test` | 检测逻辑测试 |
| `npx tsx scripts/import-words.ts` | 从开源词库导入敏感词 |
| `npx tsx scripts/test-falsepositive.ts` | 误杀测试（正常语句不应命中） |
| `npx tsx scripts/test-pipeline.ts` | 三层流水线端到端测试 |

---

## 安全与隐私

- **不提交敏感内容**：`config.json`（含真实 key/QQ）、`data/`（含真实命中记录）、`*.env` 均已被 `.gitignore` 忽略。`src/config.ts` 中的值为占位空值。
- LLM 会收到群消息文本用于语义判定，请确认符合你的合规要求；可通过 `l3Enabled: false` 关闭，或用 `sampleRate` 降低送审比例。
- 控制台默认监听 `0.0.0.0`，公网部署务必设置 `dashboard.token` 并配合防火墙。

---

## 许可

私有项目，未授权请勿分发。
