#!/usr/bin/env node
// 手机适配检查的「准备」脚本：登录后端、拿到登录态、再从后端菜单里找出所有要检查的页面。
// 页面是**自动发现**的：后端 sys_menu 里 menuType=C 的记录就是被检查的页面，
// 新页面插了菜单记录就自动纳入检查，不用改任何脚本。
//
// 用法：
//   node prepare.mjs [--api <后端地址>] [--web <前端地址>] [--auth-out <登录态文件>]
//
//   --api       后端基址，默认 http://localhost:8090（也可用环境变量 ERP_API）
//   --web       前端基址，默认 http://localhost:9527（也可用环境变量 ERP_WEB）
//   --auth-out  把登录态（Cookie + localStorage）写到哪个文件，
//               给 check.mjs 的 --auth 用。不给就不写。
//
//   账号密码：环境变量 ERP_USER / ERP_PASSWORD，默认 admin / LocalDev@12345（本地开发凭证）
//
// 输出：stdout 只有一个 JSON 数组（页面清单），诊断信息都走 stderr。

import fs from 'node:fs';
import path from 'node:path';

let API = (process.env.ERP_API || 'http://localhost:8090').replace(/\/+$/, '');
let WEB = (process.env.ERP_WEB || 'http://localhost:9527').replace(/\/+$/, '');
const USER = process.env.ERP_USER || 'admin';
const PASSWORD = process.env.ERP_PASSWORD || 'LocalDev@12345';
const TOKEN_KEY = 'erp-token-2024'; // 与 frontend/src/config/setting.config.js 的 tokenTableName 一致

let authOut = '';
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === '--api') API = process.argv[++i];
  else if (a === '--web') WEB = process.argv[++i];
  else if (a === '--auth-out') authOut = process.argv[++i];
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

// ------------------------------------------------------------ 登录

async function login() {
  const url = `${API}/api/v1/auth/local/login`;
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: USER, password: PASSWORD }),
    });
  } catch (e) {
    fail(`连不上后端（${url}）：${e.message}\n请先启动后端：cd backend && ./mvnw spring-boot:run（端口 8090）`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    fail(`登录失败：HTTP ${res.status}\n${body.slice(0, 300)}`);
  }
  const json = await res.json().catch(() => null);
  if (!json || json.code !== 0) {
    fail(`登录失败：${json ? json.msg : '后端返回的不是 JSON'}\n账号：${USER}`);
  }
  // node 18.14+ 有 getSetCookie()，一次能拿到多个 Set-Cookie
  const raw = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie')].filter(Boolean);
  const cookies = {};
  for (const line of raw) {
    const m = /^([^=]+)=([^;]*)/.exec(line);
    if (m) cookies[m[1].trim()] = m[2].trim();
  }
  if (!cookies.SESSION) fail(`登录成功但没拿到 SESSION Cookie，后端登录方式可能变了。`);
  // CSRF：首次 GET /auth/me 会下发 XSRF-TOKEN（双提交 cookie），后续写操作前端要带 X-XSRF-TOKEN 头
  if (!cookies['XSRF-TOKEN']) {
    try {
      const meRes = await fetch(`${API}/api/v1/auth/me`, { headers: { Cookie: `SESSION=${cookies.SESSION}` } });
      const meCookies = typeof meRes.headers.getSetCookie === 'function'
        ? meRes.headers.getSetCookie()
        : [meRes.headers.get('set-cookie')].filter(Boolean);
      for (const line of meCookies) {
        const m = /^([^=]+)=([^;]*)/.exec(line);
        if (m) cookies[m[1].trim()] = m[2].trim();
      }
    } catch (e) {
      // 拿不到 CSRF cookie 不阻断：仅影响后续写操作
    }
  }
  return cookies;
}

// ------------------------------------------------------------ 菜单 → 页面

async function menuPages(session) {
  const url = `${API}/api/v1/auth/menu`;
  let res;
  try {
    res = await fetch(url, { headers: { Cookie: `SESSION=${session}` } });
  } catch (e) {
    fail(`连不上后端（${url}）：${e.message}\n请先启动后端：cd backend && ./mvnw spring-boot:run（端口 8090）`);
  }
  if (!res.ok) fail(`拿菜单失败：HTTP ${res.status}`);
  const json = await res.json().catch(() => null);
  if (!json || json.code !== 0) fail(`拿菜单失败：${json ? json.msg : '后端返回的不是 JSON'}`);

  const paths = new Set();
  const walk = nodes => {
    for (const n of nodes || []) {
      if (n.menuType === 'C' && n.visible !== false && n.status !== '0' && typeof n.path === 'string' && n.path) {
        paths.add(n.path);
      }
      walk(n.children);
    }
  };
  walk(json.data);
  return [...paths];
}

// ------------------------------------------------------------ 输出

function buildList(menuPaths) {
  // login / register 不在菜单里（它们是 constantRoutes 的隐藏路由），单独补进去
  const all = new Set([...menuPaths, '/login', '/register']);
  const list = [...all].sort();
  // 稳定的顺序：login、register 排前面，其余按路径排序
  const head = list.filter(p => p === '/login' || p === '/register');
  const rest = list.filter(p => p !== '/login' && p !== '/register');
  return [...head, ...rest].map(p => ({
    name: p.replace(/^\//, '').replace(/\/+$/, '').replace(/\//g, '-') || 'root',
    path: p,
    url: `${WEB}/#${p}`,
    needAuth: p !== '/login' && p !== '/register',
  }));
}

function writeAuth(cookies) {
  const auth = {
    cookies: [
      { name: 'XSRF-TOKEN', value: cookies['XSRF-TOKEN'] || '', domain: 'localhost', path: '/', httpOnly: false, sameSite: 'Lax' },
      { name: 'SESSION', value: cookies.SESSION, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' },
    ],
    localStorage: { [TOKEN_KEY]: 'local-dev-token' },
  };
  const file = path.resolve(authOut);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(auth, null, 2));
  console.error(`登录态已写入：${file}`);
}

const cookies = await login();
console.error(`登录成功：${USER}@${API}`);
const pages = buildList(await menuPages(cookies.SESSION));
if (authOut) writeAuth(cookies);
console.error(`发现 ${pages.length} 个页面：${pages.map(p => p.name).join('、')}`);
process.stdout.write(JSON.stringify(pages, null, 2) + '\n');
