// ============ 打包构建脚本 ============
// 步骤：
//  1. esbuild 把 src/main.ts 打成单文件 CJS (dist/nosay.cjs)，HTML/词表等全部内联
//  2. @yao-pkg/pkg 把 CJS + node 运行时 + better-sqlite3 原生 .node 打成单个 exe
//  3. 产出便携目录 release/ ：nosay.exe + config.json + 词库导入说明
//
// 用法：node scripts/build.mjs
import { build } from 'esbuild'
import { execSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const release = path.join(root, 'release')

function log(m) { console.log('\x1b[36m[build]\x1b[0m ' + m) }

// —— 清理 ——
fs.rmSync(dist, { recursive: true, force: true })
fs.mkdirSync(dist, { recursive: true })

// —— 1. esbuild bundle ——
log('esbuild 打包 → dist/nosay.cjs')
await build({
  entryPoints: [path.join(root, 'src/main.ts')],
  outfile: path.join(dist, 'nosay.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  // better-sqlite3 含原生 .node，标记 external，由 pkg 以 asset 形式带入
  external: ['better-sqlite3'],
  minify: false,
  sourcemap: false,
  logLevel: 'info',
})

// —— 2. 给 dist 一份精简 package.json，pkg 据此寻找 better-sqlite3 ——
const pkgJson = {
  name: 'nosay',
  version: JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8')).version,
  bin: 'nosay.cjs',
  pkg: {
    // 把原生模块与其 .node 二进制作为 asset 一并打入
    assets: [
      'node_modules/better-sqlite3/build/Release/*.node',
    ],
    scripts: [
      'node_modules/better-sqlite3/**/*.js',
    ],
    targets: ['node22-win-x64'],
    outputPath: '..',
  },
}
fs.writeFileSync(path.join(dist, 'package.json'), JSON.stringify(pkgJson, null, 2))

// dist 需要能 require('better-sqlite3')，做一个软链/复制
const distNm = path.join(dist, 'node_modules')
fs.rmSync(distNm, { recursive: true, force: true })
fs.mkdirSync(distNm, { recursive: true })
// 复制 better-sqlite3 及其运行时依赖（bindings / file-uri-to-path）
for (const dep of ['better-sqlite3', 'bindings', 'file-uri-to-path']) {
  const from = path.join(root, 'node_modules', dep)
  const to = path.join(distNm, dep)
  if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true })
}

// —— 3. pkg 生成 exe ——
log('pkg 生成 release/nosay.exe（首次会下载 node 运行时，稍候）')
fs.mkdirSync(release, { recursive: true })
execSync(
  `npx pkg "${path.join(dist, 'nosay.cjs')}" ` +
  `--config "${path.join(dist, 'package.json')}" ` +
  `--target node22-win-x64 ` +
  `--output "${path.join(release, 'nosay.exe')}"`,
  { stdio: 'inherit', cwd: dist },
)

// —— 4. 便携包附属文件 ——
log('生成 release/config.json 与说明')
// config.json：从 defaultConfig 导出一份模板（脱敏 key）
const cfgTemplate = {
  ws: { host: '0.0.0.0', port: 5140, path: '/onebot', token: '' },
  selfId: '你的机器人QQ号',
  guildMode: 'whitelist',
  guilds: ['要管控的群号'],
  ignoreUsers: [],
  reviewers: ['审核员QQ号1', '审核员QQ号2'],
  l1Enabled: true,
  l2Enabled: true,
  l3Enabled: true,
  llm: {
    apiKey: '你的阿里云DashScope-Key',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    sampleRate: 1,
    minLength: 4,
    timeoutMs: 15000,
  },
  initialWords: ['测试敏感词'],
  dbPath: 'data/nosay.db',
  dashboard: { enabled: true, host: '0.0.0.0', port: 5141, token: '' },
}
fs.writeFileSync(path.join(release, 'config.json'), JSON.stringify(cfgTemplate, null, 2))

// 携带已建好的词库 db（含 1495 词），异地开箱即用
const srcDb = path.join(root, 'data', 'nosay.db')
if (fs.existsSync(srcDb)) {
  fs.mkdirSync(path.join(release, 'data'), { recursive: true })
  fs.copyFileSync(srcDb, path.join(release, 'data', 'nosay.db'))
  log('已带入现有词库 data/nosay.db')
}

const readme = `# nosay 敏感消息检测系统 — 便携版

## 直接运行（目标机器无需安装任何环境）
1. 解压整个文件夹到任意目录
2. 用记事本打开 config.json，填写：
   - selfId：机器人 QQ 号
   - guilds：要管控的群号
   - reviewers：审核员 QQ 号（命中后私聊通知他们）
   - llm.apiKey：阿里云 DashScope 的 Key
3. 双击 nosay.exe 运行（或在 cmd 里运行，能看到日志）
4. LLBot/LLOneBot 设置反向 WebSocket，地址填： ws://本机IP:5140/onebot

## 后台控制台
运行后浏览器打开： http://localhost:5141
可查看：词库统计、命中记录、命中趋势、增删敏感词、标记已处理。

## 文件说明
- nosay.exe     主程序（已内置 Node 运行时与数据库引擎）
- config.json   配置（改完重启 exe 生效）
- data/nosay.db 数据库（词库 + 命中记录，自动创建/更新）

## 开机自启（可选）
把 nosay.exe 的快捷方式放进：
  shell:startup  （Win+R 输入此命令打开启动文件夹）
`
fs.writeFileSync(path.join(release, '使用说明.txt'), readme)

log('完成！产物在 release/ 目录：')
for (const f of fs.readdirSync(release)) log('  - ' + f)
