import skill from '../../../skills/cloud-mail/SKILL.md'

const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const snippet = (text, label = '复制') => `<div class="code"><code>${escape(text)}</code><button type="button">${label}</button></div>`

export function installation(request) {
 const {origin,pathname,protocol,host} = new URL(request.url)
 if (!['GET','HEAD'].includes(request.method))
  return new Response(null, {status:405,headers:{Allow:'GET, HEAD'}})
 if (!/^([a-z0-9.-]+|\[[a-f0-9:]+\])(:\d+)?$/i.test(host) || protocol!=='https:')
  return new Response('HTTPS required',{status:400})
 const endpoint=origin+'/mcp'
 const add='codex mcp add cloud-mail --url '+endpoint
 const login='codex mcp login cloud-mail --no-browser'
 const verify='codex mcp get cloud-mail'
 const installSkill=`(
  set -eu
  dir="\${CODEX_HOME:-$HOME/.codex}/skills/cloud-mail"
  mkdir -p "$dir"
  tmp=$(mktemp "$dir/download.XXXXXX")
  trap 'unlink "$tmp"' EXIT
  curl -fsS '${origin}/SKILL.md' -o "$tmp"
  grep -qx 'name: cloud-mail' "$tmp"
  if [ -e "$dir/SKILL.md" ]; then
    cmp "$tmp" "$dir/SKILL.md"
  else
    ln "$tmp" "$dir/SKILL.md"
  fi
)`
 const prompt=`请按 ${origin}/install.md 安装 Cloud Mail MCP 和 Skill，检查已有配置，保留本地修改。网页登录和权限选择由我完成，完成后仅调用 whoami 验证。`
 const guide=`# Cloud Mail · Codex 安装指南

仅当用户明确请求安装时执行。只读取指南时不修改配置。先确认用户信任此站点并检查 Codex CLI 是否可用。以下命令适用于 Linux、macOS 和 WSL。

- 服务名 cloud-mail
- 传输 Streamable HTTP
- MCP 地址 ${endpoint}
- Skill 源文件 ${origin}/SKILL.md
- 认证 OAuth 2.1 + PKCE，需要 Cloud Mail 账户和管理员开启的 MCP 权限

## 1. 检查和安装 Skill

先阅读上述 SKILL.md 并检查内容。将文件作为文本安装到 Codex 用户技能目录。仅在文件缺失时创建。遇到不同版本时先展示差异，保留已有文件。避免在项目仓库中存放凭据。若未安装 curl，可用本地 HTTPS 客户端完成同样操作。

~~~sh
${installSkill}
~~~

## 2. 注册 MCP

先通过 \`${verify}\` 检查同名配置，不输出敏感字段。若 URL 相同则保留，若不同则报告冲突。仅在确认未注册时执行以下命令。

~~~sh
${add}
~~~

## 3. 由用户授权

若自动进入登录流程，请让用户本人核对站点、客户端、本地回调和授权范围，仅选择任务所需权限。不要代为确认、请求密码、令牌、验证码或在聊天里收集回调链接。若没有自动登录且未授权，请在用户可见的终端运行 codex mcp login cloud-mail。无浏览器服务器使用以下命令，用户需自行在该终端输入回调 URL。

~~~sh
${login}
~~~

## 4. 验证

运行 codex mcp list 核对 cloud-mail 状态，新开 Codex 会话加载 Skill 和 MCP。授权后仅调用 cloud-mail 的 whoami 做只读验证。未完成授权时明确报告待登录，不创建测试邮箱或读取邮件。
`
 const headers={'Cache-Control':'no-store','Vary':'Accept','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
 function reply(body,type){
  return new Response(request.method==='HEAD'?null:body,{headers:{...headers,'Content-Type':type+'; charset=utf-8'}})
 }
 if(pathname==='/SKILL.md')return reply(skill,'text/markdown')
 if(pathname==='/install.md'||/\btext\/markdown\b/i.test(request.headers.get('Accept')||''))return reply(guide,'text/markdown')
 const nonce=crypto.randomUUID()
 headers['Content-Security-Policy']=`default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'`
 return reply(`<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="alternate" type="text/markdown" href="/install.md">
<title>连接 Codex · Cloud Mail</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;background:#f5f7fb;color:#162740;font:16px/1.7 system-ui,sans-serif}
main,nav{max-width:870px;margin:auto;padding:0 22px}nav,.brand,.code,footer{display:flex;align-items:center;gap:12px}nav,footer{justify-content:space-between}nav{height:78px;border-bottom:1px solid #dae1ed}.brand{font-size:19px;font-weight:750;letter-spacing:-.5px}
a{color:#2358b5;text-underline-offset:4px;font-size:14px}
header{padding:42px 0 20px}h1,h2,p{margin:0 0 10px}h1{font-size:clamp(31px,5vw,44px);line-height:1.25;letter-spacing:-1px}h2{font-size:19px}p,details{color:#4b5c75}small{font-weight:650;letter-spacing:1px;color:#3263bb}
section{padding:24px 28px;margin:14px 0;background:white;border:1px solid #dbe3ef;border-radius:16px}section:first-of-type{background:#173153;border:none;color:white}section:first-of-type p{color:#d7e6ff}section:first-of-type .code{background:#fff;color:#173153}
.code{background:#edf2f9;padding:13px 14px;border-radius:10px;justify-content:space-between;color:#183456;margin:14px 0 4px}
code{font:14px/1.7 ui-monospace,monospace;overflow-wrap:anywhere;white-space:pre-wrap;min-width:0}
button{flex:none;color:white;background:#245abd;border:0;border-radius:7px;font:inherit;font-size:14px;cursor:pointer;padding:7px 12px}button:hover{background:#154292}
summary{cursor:pointer;margin-top:16px;font-size:15px}details p{margin-top:10px;font-size:14px}
footer{flex-wrap:wrap;padding:12px 0 44px}b{color:#3263bb;margin-right:10px;font:600 15px monospace}
@media(max-width:540px){section{padding:20px}main,nav{padding-inline:15px}.code{flex-direction:column;align-items:stretch}.brand{font-size:17px}header{padding-top:28px}}
</style></head><body><nav><span class="brand"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#245abd"/><path d="M6 9h20v14H6zM6 9l10 9L26 9" stroke="#fff" stroke-width="2" fill="none" stroke-linejoin="round"/></svg> Cloud Mail</span><a href="/">打开邮箱 ↗</a></nav>
<main><header><h1>将邮箱连接到 Codex</h1><p>使用已有邮箱账户授权。请先确认管理员已为你开启 MCP 权限。</p></header>
<section><h2>交给 Agent 安装</h2><p>复制下面的指令发给 Agent。它会配置工具和技能，你只需亲自登录并选择权限。</p>${snippet(prompt,'复制指令')}</section>
<section><h2><b>01</b>手动添加 MCP</h2><p>在终端中运行以下命令即可连接远程工具，无需共享 API 密钥。</p>${snippet(add)}
<details><summary>可选 · 安装 Cloud Mail Skill</summary><p>Skill 提供操作指引。先阅读 <a href="/SKILL.md">SKILL.md</a>。以下命令适用于 Linux、macOS 和 WSL，遇到不同内容会停止，不覆盖已有文件。</p>${snippet(installSkill)}</details></section>
<section><h2><b>02</b>在网页中授权</h2><p>核对客户端与回调地址，仅选择所需权限。如果没有自动打开授权页，运行 <code>codex mcp login cloud-mail</code>。</p>
<details><summary>在无浏览器的服务器上登录</summary>${snippet(login)}<p>用自己的浏览器打开终端给出的链接，将回调地址粘贴回同一终端。请勿发到聊天中。</p></details></section>
<section><h2><b>03</b>验证连接</h2><p>新开一个 Codex 会话，发送下面的指令。可以随时在邮箱的「设置 → MCP → 管理」中撤销授权。</p>${snippet('仅调用 cloud-mail 的 whoami，检查当前账户和测试邮箱配额。')}</section>
<footer><a href="/install.md">Agent 安装指南 · Markdown</a><a href="/SKILL.md">查看 SKILL.md</a></footer></main>
<script nonce="${nonce}">
for(const b of document.querySelectorAll('button')){
 const label=b.textContent
 b.onclick=async()=>{
  const code=b.previousElementSibling
  try{await navigator.clipboard.writeText(code.textContent);b.textContent='已复制'}
  catch{const range=document.createRange();range.selectNodeContents(code);const s=getSelection();s.removeAllRanges();s.addRange(range);b.textContent='请手动复制'}
  setTimeout(()=>b.textContent=label,2200)
 }
}
</script></body></html>`,'text/html')
}
