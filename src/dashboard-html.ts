// 控制台前端单页：纯原生，无 CDN 依赖，离线可用。作为字符串内嵌，便于打包。
export const DASHBOARD_HTML = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>nosay 控制台</title>
<style>
  :root{--bg:#0f1115;--card:#1a1d24;--line:#2a2e38;--fg:#e6e8ec;--mut:#8b909a;--acc:#4f8cff;--danger:#ff5c5c;--ok:#39c07a;--warn:#f5a623}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 -apple-system,"Segoe UI",Roboto,"Microsoft YaHei",sans-serif}
  header{display:flex;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid var(--line);background:var(--card)}
  header h1{font-size:16px;margin:0;font-weight:600}
  header .sp{flex:1}
  header .tok{display:flex;gap:6px;align-items:center}
  input,select,button{font:inherit;color:var(--fg);background:#13161c;border:1px solid var(--line);border-radius:6px;padding:6px 10px;outline:none}
  input:focus,select:focus{border-color:var(--acc)}
  button{cursor:pointer;background:#222732}
  button:hover{border-color:var(--acc)}
  button.primary{background:var(--acc);border-color:var(--acc);color:#fff}
  button.danger{color:var(--danger)}
  button.sm{padding:3px 8px;font-size:12px}
  nav{display:flex;gap:4px;padding:10px 20px 0}
  nav a{padding:8px 14px;border-radius:6px 6px 0 0;cursor:pointer;color:var(--mut);text-decoration:none}
  nav a.on{background:var(--card);color:var(--fg)}
  main{padding:20px}
  .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:18px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px}
  .card .n{font-size:26px;font-weight:700}
  .card .l{color:var(--mut);font-size:12px;margin-top:2px}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:16px}
  .panel h3{margin:0 0 12px;font-size:14px;font-weight:600}
  .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
  th{color:var(--mut);font-weight:600;white-space:nowrap}
  td.txt{max-width:420px;word-break:break-all}
  .tag{display:inline-block;padding:1px 7px;border-radius:10px;font-size:12px;border:1px solid var(--line)}
  .tag.politics{color:#ff8a8a;border-color:#5a2a2a}
  .tag.porn{color:#ff9ad1;border-color:#5a2a4a}
  .tag.abuse{color:#f5c542;border-color:#5a4a1a}
  .tag.ad{color:#7ad1ff;border-color:#234a5a}
  .tag.other{color:var(--mut)}
  .tag.L1{color:#39c07a}.tag.L2{color:#f5a623}.tag.L3{color:#4f8cff}
  .muted{color:var(--mut)}
  .pager{display:flex;gap:8px;align-items:center;margin-top:12px}
  .bars{display:flex;align-items:flex-end;gap:6px;height:120px;padding-top:8px}
  .bars .b{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0}
  .bars .b .bar{width:60%;background:var(--acc);border-radius:3px 3px 0 0;min-height:2px;transition:height .2s}
  .bars .b .v{font-size:11px;color:var(--mut)}
  .bars .b .d{font-size:10px;color:var(--mut);transform:rotate(0);white-space:nowrap}
  .pill{display:flex;gap:10px;flex-wrap:wrap}
  .pill .p{background:#13161c;border:1px solid var(--line);border-radius:8px;padding:8px 12px;font-size:13px}
  .pill .p b{font-size:16px}
  .hide{display:none}
  .empty{padding:30px;text-align:center;color:var(--mut)}
  .done{opacity:.5}
</style>
</head>
<body>
<header>
  <h1>🛡 nosay 控制台</h1>
  <span class="muted" id="hb"></span>
  <span class="sp"></span>
  <span class="tok">
    <input id="token" placeholder="访问令牌(可空)" style="width:160px">
    <button class="sm" onclick="saveTok()">保存</button>
  </span>
</header>
<nav>
  <a data-tab="overview" class="on">概览</a>
  <a data-tab="hits">命中记录</a>
  <a data-tab="words">词库管理</a>
</nav>
<main>
  <!-- 概览 -->
  <section id="tab-overview">
    <div class="cards" id="ovCards"></div>
    <div class="panel">
      <h3>近 14 天命中趋势</h3>
      <div class="bars" id="trend"></div>
    </div>
    <div class="panel">
      <h3>命中分类分布</h3>
      <div class="pill" id="hitCat"></div>
    </div>
    <div class="panel">
      <h3>词库分类分布</h3>
      <div class="pill" id="wordCat"></div>
    </div>
  </section>

  <!-- 命中记录 -->
  <section id="tab-hits" class="hide">
    <div class="panel">
      <div class="row">
        <input id="h_q" placeholder="搜索 原文/QQ/昵称" style="width:200px">
        <select id="h_cat"><option value="">全部分类</option><option value="politics">涉政</option><option value="porn">涉黄</option><option value="abuse">辱骂</option><option value="ad">广告</option><option value="other">其他</option></select>
        <select id="h_handled"><option value="">全部状态</option><option value="0">未处理</option><option value="1">已处理</option></select>
        <button class="primary" onclick="loadHits(1)">查询</button>
      </div>
      <table>
        <thead><tr><th>#</th><th>时间</th><th>群/用户</th><th>分类/层/级</th><th>命中项</th><th class="txt">原文</th><th>状态</th></tr></thead>
        <tbody id="hitsBody"></tbody>
      </table>
      <div class="empty hide" id="hitsEmpty">暂无记录</div>
      <div class="pager" id="hitsPager"></div>
    </div>
  </section>

  <!-- 词库管理 -->
  <section id="tab-words" class="hide">
    <div class="panel">
      <h3>新增敏感词</h3>
      <div class="row">
        <input id="w_word" placeholder="词或正则" style="width:200px">
        <select id="w_cat"><option value="politics">涉政</option><option value="porn">涉黄</option><option value="abuse">辱骂</option><option value="ad">广告</option><option value="other">其他</option></select>
        <select id="w_level"><option value="1">级别1</option><option value="2">级别2</option><option value="3">级别3</option></select>
        <label class="muted"><input type="checkbox" id="w_regex"> 正则</label>
        <button class="primary" onclick="addWord()">添加</button>
        <span id="w_msg" class="muted"></span>
      </div>
    </div>
    <div class="panel">
      <div class="row">
        <input id="wq" placeholder="搜索词" style="width:200px">
        <select id="wcat"><option value="">全部分类</option><option value="politics">涉政</option><option value="porn">涉黄</option><option value="abuse">辱骂</option><option value="ad">广告</option><option value="other">其他</option></select>
        <button class="primary" onclick="loadWords(1)">查询</button>
      </div>
      <table>
        <thead><tr><th>#</th><th>词</th><th>分类</th><th>级别</th><th>正则</th><th>状态</th><th>操作</th></tr></thead>
        <tbody id="wordsBody"></tbody>
      </table>
      <div class="empty hide" id="wordsEmpty">暂无</div>
      <div class="pager" id="wordsPager"></div>
    </div>
  </section>
</main>
<script>
const CAT={politics:'涉政',porn:'涉黄',abuse:'辱骂',ad:'广告',other:'其他'}
let TOKEN=localStorage.getItem('nosay_token')||''
document.getElementById('token').value=TOKEN
function saveTok(){TOKEN=document.getElementById('token').value.trim();localStorage.setItem('nosay_token',TOKEN);refresh()}
async function api(p,opt){
  opt=opt||{}
  opt.headers=Object.assign({'Content-Type':'application/json'},opt.headers||{})
  if(TOKEN)opt.headers['x-token']=TOKEN
  const r=await fetch('/api/'+p,opt)
  if(r.status===401){document.getElementById('hb').textContent='⚠ 令牌错误';throw new Error('401')}
  return r.json()
}
function esc(s){return String(s==null?'':s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}
function fmt(t){const d=new Date(t);const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())}

// tabs
document.querySelectorAll('nav a').forEach(a=>a.onclick=()=>{
  document.querySelectorAll('nav a').forEach(x=>x.classList.remove('on'));a.classList.add('on')
  document.querySelectorAll('main section').forEach(s=>s.classList.add('hide'))
  document.getElementById('tab-'+a.dataset.tab).classList.remove('hide')
  if(a.dataset.tab==='hits')loadHits(1)
  if(a.dataset.tab==='words')loadWords(1)
  if(a.dataset.tab==='overview')loadOverview()
})

async function loadOverview(){
  const o=await api('overview')
  document.getElementById('hb').textContent='● 在线'
  const cards=[
    ['词库总数',o.words],['命中总数',o.hits],['未处理',o.unhandled],['已通知',o.notified],['今日命中',o.today]
  ]
  document.getElementById('ovCards').innerHTML=cards.map(c=>'<div class="card"><div class="n">'+c[1]+'</div><div class="l">'+c[0]+'</div></div>').join('')
  document.getElementById('hitCat').innerHTML=(o.hitsByCategory.length?o.hitsByCategory:[{category:'-',c:0}]).map(x=>'<div class="p"><b>'+x.c+'</b> '+(CAT[x.category]||x.category)+'</div>').join('')
  document.getElementById('wordCat').innerHTML=o.wordsByCategory.map(x=>'<div class="p"><b>'+x.c+'</b> '+(CAT[x.category]||x.category)+'</div>').join('')
  const t=await api('trend?days=14')
  const max=Math.max(1,...t.trend.map(x=>x.c))
  document.getElementById('trend').innerHTML=t.trend.map(x=>{
    const h=Math.round(x.c/max*100)
    return '<div class="b"><div class="v">'+x.c+'</div><div class="bar" style="height:'+h+'px"></div><div class="d">'+x.date.slice(5)+'</div></div>'
  }).join('')
}

let hPage=1
async function loadHits(p){
  hPage=p||hPage
  const q=encodeURIComponent(document.getElementById('h_q').value.trim())
  const cat=document.getElementById('h_cat').value
  const handled=document.getElementById('h_handled').value
  let u='hits?page='+hPage+'&size=20'
  if(q)u+='&q='+q
  if(cat)u+='&category='+cat
  if(handled!=='')u+='&handled='+handled
  const r=await api(u)
  const body=document.getElementById('hitsBody')
  document.getElementById('hitsEmpty').classList.toggle('hide',r.rows.length>0)
  body.innerHTML=r.rows.map(h=>'<tr class="'+(h.handled?'done':'')+'">'
    +'<td>'+h.id+'</td><td class="muted">'+fmt(h.createdAt)+'</td>'
    +'<td>'+esc(h.guildId)+'<br><span class="muted">'+esc(h.userName||'')+' '+esc(h.userId)+'</span></td>'
    +'<td><span class="tag '+h.category+'">'+(CAT[h.category]||h.category)+'</span> <span class="tag '+h.layer+'">'+h.layer+'</span> L'+h.level+'</td>'
    +'<td>'+esc(h.hitWords)+'</td>'
    +'<td class="txt">'+esc(h.content)+'</td>'
    +'<td>'+(h.handled?'<span class="muted">已处理</span>':'<button class="sm" onclick="handle('+h.id+')">标记处理</button>')+'</td>'
    +'</tr>').join('')
  pager('hitsPager',r.total,hPage,20,loadHits)
}
async function handle(id){await api('hits/handle',{method:'POST',body:JSON.stringify({id})});loadHits()}

let wPage=1
async function loadWords(p){
  wPage=p||wPage
  const q=encodeURIComponent(document.getElementById('wq').value.trim())
  const cat=document.getElementById('wcat').value
  let u='words?page='+wPage+'&size=50'
  if(q)u+='&q='+q
  if(cat)u+='&category='+cat
  const r=await api(u)
  const body=document.getElementById('wordsBody')
  document.getElementById('wordsEmpty').classList.toggle('hide',r.rows.length>0)
  body.innerHTML=r.rows.map(w=>'<tr class="'+(w.enabled?'':'done')+'">'
    +'<td>'+w.id+'</td><td class="txt">'+esc(w.word)+'</td>'
    +'<td><span class="tag '+w.category+'">'+(CAT[w.category]||w.category)+'</span></td>'
    +'<td>L'+w.level+'</td><td>'+(w.isRegex?'是':'')+'</td>'
    +'<td>'+(w.enabled?'<span class="tag L1">启用</span>':'<span class="muted">停用</span>')+'</td>'
    +'<td><button class="sm" onclick="toggleWord('+w.id+','+(w.enabled?0:1)+')">'+(w.enabled?'停用':'启用')+'</button> '
    +'<button class="sm danger" onclick="delWord('+w.id+')">删除</button></td>'
    +'</tr>').join('')
  pager('wordsPager',r.total,wPage,50,loadWords)
}
async function addWord(){
  const word=document.getElementById('w_word').value.trim()
  if(!word)return
  const r=await api('words/add',{method:'POST',body:JSON.stringify({
    word,category:document.getElementById('w_cat').value,level:+document.getElementById('w_level').value,isRegex:document.getElementById('w_regex').checked
  })})
  const m=document.getElementById('w_msg')
  m.textContent=r.ok?'✓ 已添加':(r.reason==='duplicate'?'已存在':'失败')
  if(r.ok){document.getElementById('w_word').value='';loadWords(1)}
  setTimeout(()=>m.textContent='',2000)
}
async function toggleWord(id,enabled){await api('words/toggle',{method:'POST',body:JSON.stringify({id,enabled:!!enabled})});loadWords()}
async function delWord(id){if(!confirm('删除词 #'+id+'?'))return;await api('words/remove',{method:'POST',body:JSON.stringify({id})});loadWords()}

function pager(elId,total,page,size,fn){
  const pages=Math.max(1,Math.ceil(total/size))
  const el=document.getElementById(elId)
  el.innerHTML='<button class="sm" '+(page<=1?'disabled':'')+' onclick="('+fn.name+')('+(page-1)+')">上一页</button>'
    +'<span class="muted">第 '+page+' / '+pages+' 页 · 共 '+total+' 条</span>'
    +'<button class="sm" '+(page>=pages?'disabled':'')+' onclick="('+fn.name+')('+(page+1)+')">下一页</button>'
}

function refresh(){loadOverview().catch(e=>document.getElementById('hb').textContent='⚠ 连接失败')}
refresh()
setInterval(()=>{if(!document.getElementById('tab-overview').classList.contains('hide'))refresh()},15000)
</script>
</body>
</html>`
