# 部署指南（无环境机器）

目标机器**无需安装 Node.js 或任何运行时**，nosay.exe 已自带。

## 前置条件

目标机器上需要：

1. **LLBot / LLOneBot** 已安装并登录机器人 QQ —— nosay 只是连接它，不含 QQ 本体。
2. 能访问外网（调用阿里云 LLM；若 `l3Enabled: false` 则不需要）。

## 步骤

1. 把整个 `release/` 文件夹拷贝到目标机器任意目录。

2. 用记事本打开 `config.json`，填写：
   - `selfId` —— 机器人 QQ 号
   - `guilds` —— 要管控的群号
   - `reviewers` —— 审核员 QQ 号（命中后私聊通知他们）
   - `llm.apiKey` —— 阿里云 DashScope 的 Key

3. 运行 `nosay.exe`（建议在 cmd 里运行，能看到日志输出）。

4. 在 LLBot / LLOneBot 中设置**反向 WebSocket**，地址填：
   ```
   ws://本机IP:5140/onebot
   ```
   （本机运行填 `ws://127.0.0.1:5140/onebot`）

5. 浏览器打开后台控制台：
   ```
   http://localhost:5141
   ```

## 文件说明

| 文件 | 说明 |
|------|------|
| `nosay.exe` | 主程序，已内置 Node 运行时与数据库引擎 |
| `config.json` | 配置，改完重启 exe 生效 |
| `data/nosay.db` | 数据库（词库 + 命中记录，自动创建/更新） |

## 开机自启（可选）

把 `nosay.exe` 的快捷方式放进启动文件夹：

1. `Win + R` 输入 `shell:startup` 回车
2. 把 nosay.exe 的快捷方式拖进去

> 注意：快捷方式需设置「起始位置」为 exe 所在目录，否则 config.json / data 找不到。
> 更稳妥的长期运行方案是用 [nssm](https://nssm.cc/) 注册成 Windows 服务。

## 常见问题

- **端口被占用 (EADDRINUSE)**：5140 或 5141 被其他程序占用，改 `config.json` 里的端口。
- **控制台中文乱码**：仅命令行 curl 测试会乱码（终端编码问题），浏览器访问正常。
- **LLBot 连不上**：确认防火墙放行 5140 端口，且 `ws.token` 两端一致（或都留空）。
