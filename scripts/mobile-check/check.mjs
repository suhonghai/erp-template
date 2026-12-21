#!/usr/bin/env node
// 手机适配检查脚本
// 在 375 / 390 / 768 / 1440 四个宽度打开页面，截图，并检查：
//   横向超出屏幕、能点的地方小于 44×44、字太小、文字被截断/溢出、文字重叠、
//   只能鼠标悬停才能用、电脑上有手机上找不到的内容、电脑版有没有被改动。
// 不需要安装任何包：只要 Node 18+ 和电脑上装了 Chrome / Edge / Chromium。
//
// 用法：
//   node check.mjs <页面.html 或 http://地址> [更多页面……] [选项]
//   （网站有好几个页面就一起列上，每个页面都会检查）
//   --save-baseline        改之前先跑一次，记下电脑版（1440）的样子
//   --baseline <页面或文件夹> 直接拿原版做电脑版对照（不用先存底图；多个页面时给原版文件夹）
//   --config <文件>        要点开检查的菜单、弹窗等（默认找页面旁边的 mobile-check.json）
//   --out <文件夹>         截图和报告放哪（默认页面旁边的 mobile-check-output/）
//   --widths 375,390,768,1440
//   --quick                改的过程中用：只查 375 和 1440，快一半；最后一次要去掉它查全
//   --scale 2              截图清晰度（默认 1）
//   --chrome <路径>        手动指定浏览器

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// ---------------------------------------------------------------- 参数

const argv = process.argv.slice(2);
const opt = { widths: [375, 390, 768, 1440], scale: 1 };
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const next = () => argv[++i];
  if (a === '--save-baseline') opt.saveBaseline = true;
  else if (a === '--baseline') opt.baseline = next();
  else if (a === '--config') opt.config = next();
  else if (a === '--out') opt.out = next();
  else if (a === '--widths') opt.widths = next().split(',').map(Number).filter(Boolean);
  else if (a === '--scale') opt.scale = Number(next()) || 1;
  else if (a === '--chrome') opt.chrome = next();
  else if (a === '--quick') opt.quick = true;
  // ★ 本地扩展（不影响任何检查逻辑）：给需要登录的网站注入 Cookie / localStorage。
  //   用法：--auth <json文件>，内容形如
  //   { "cookies": [{"name":"SESSION","value":"...","domain":"localhost","path":"/","httpOnly":true}],
  //     "localStorage": {"键":"值"} }
  else if (a === '--auth') opt.authFile = next();
  else if (a === '-h' || a === '--help') { printHelp(); process.exit(0); }
  else positional.push(a);
}
if (!positional[0]) { printHelp(); process.exit(2); }
if (opt.quick && !argv.includes('--widths')) opt.widths = [375, 1440];

function printHelp() {
  const lines = fs.readFileSync(new URL(import.meta.url)).toString().split('\n').slice(1);
  console.log(lines.slice(0, lines.findIndex(l => !l.startsWith('//'))).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
}

function toUrl(p) {
  if (/^(https?|file):\/\//i.test(p)) return p;
  const abs = path.resolve(p);
  if (!fs.existsSync(abs)) { console.error(`找不到页面：${abs}`); process.exit(2); }
  return pathToFileURL(abs).href;
}

const pages = positional.map(toUrl);
// ★ 本地扩展：读登录态注入配置（见 --auth 说明）
let auth = null;
if (opt.authFile) {
  try { auth = JSON.parse(fs.readFileSync(path.resolve(opt.authFile), 'utf8')); }
  catch (e) { console.error(`--auth 文件读不了或格式不对：${e.message}`); process.exit(2); }
}
const isLocal = pages[0].startsWith('file://');
const pageDir = isLocal ? path.dirname(new URL(pages[0]).pathname) : process.cwd();
const rootOut = path.resolve(opt.out || path.join(isLocal ? decodeURIComponent(pageDir) : process.cwd(), 'mobile-check-output'));
const pageFile = u => decodeURIComponent(new URL(u).pathname).split('/').pop() || 'index.html';
const pageKey = u => pageFile(u).replace(/\.html?$/i, '') || 'index';
// 当前在查的页面；多个页面时每个页面一个子文件夹
let pageUrl = pages[0], outDir = rootOut, baselineDir = path.join(rootOut, 'baseline');

// mobile-check.json 里的状态可以用 "page" 只用在某个页面
function pageMatch(st) {
  if (!st.page) return true;
  const list = Array.isArray(st.page) ? st.page : [st.page];
  const u = decodeURIComponent(pageUrl);
  // ★ 本地扩展：hash 路由（SPA）的页面标识取 # 后面的路径，
  //   例如 #/system/user → "system-user"。
  //   不能用 pageFile()：hash 路由的 pathname 永远是 "/"，所有页面都叫 index，
  //   一个 "page": "index" 会命中每一个页面。
  if (u.includes('#')) {
    const hashKey = (u.split('#')[1] || '').replace(/^\//, '').replace(/\/+$/, '').replace(/\//g, '-');
    // ★ 只按 hash 路径匹配：endsWith 会把 "#/profile/index" 误判成 "index"（首页）
    // ★ 本地扩展："*" 表示这个状态对所有页面都跑（通用交互，比如打开菜单抽屉）
    return list.includes('*') || list.some(x => x === hashKey);
  }
  return list.includes('*') || list.some(x => x === pageFile(pageUrl) || x === pageKey(pageUrl) || u.endsWith(x));
}

// --baseline 给的是原版页面或原版文件夹，找到和当前页面同名的那一页
function baselineFor(u) {
  const b = opt.baseline;
  if (/^https?:\/\//i.test(b)) return pages.length === 1 ? b : new URL(new URL(u).pathname.split('/').pop(), b.replace(/[^/]*$/, '')).href;
  const abs = path.resolve(b);
  const isDir = fs.existsSync(abs) && fs.statSync(abs).isDirectory();
  const f = isDir ? path.join(abs, pageFile(u)) : (pages.length === 1 ? abs : path.join(path.dirname(abs), pageFile(u)));
  return fs.existsSync(f) ? pathToFileURL(f).href : null;
}

let config = { states: [] };
const cfgPath = opt.config ? path.resolve(opt.config)
  : [path.join(decodeURIComponent(pageDir), 'mobile-check.json'), path.join(process.cwd(), 'mobile-check.json')].find(f => fs.existsSync(f));
if (cfgPath) {
  try { config = JSON.parse(fs.readFileSync(cfgPath, 'utf8')); }
  catch (e) { console.error(`mobile-check.json 格式不对：${e.message}`); process.exit(2); }
  config.states = config.states || [];
}

const VIEWPORTS = { 375: 812, 390: 844, 414: 896, 360: 780, 768: 1024, 820: 1180, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 };
const isTouch = w => w < 1024;
const UA_PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const UA_TABLET = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

// ---------------------------------------------------------------- 找浏览器

function findChrome() {
  const c = [];
  if (opt.chrome) c.push(opt.chrome);
  if (process.env.CHROME_PATH) c.push(process.env.CHROME_PATH);
  const home = os.homedir();
  if (process.platform === 'darwin') {
    for (const base of ['/Applications', path.join(home, 'Applications')]) {
      c.push(`${base}/Google Chrome.app/Contents/MacOS/Google Chrome`,
        `${base}/Chromium.app/Contents/MacOS/Chromium`,
        `${base}/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`,
        `${base}/Brave Browser.app/Contents/MacOS/Brave Browser`,
        `${base}/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary`);
    }
  } else if (process.platform === 'win32') {
    const roots = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env['LOCALAPPDATA']].filter(Boolean);
    for (const r of roots) {
      c.push(`${r}\\Google\\Chrome\\Application\\chrome.exe`, `${r}\\Microsoft\\Edge\\Application\\msedge.exe`,
        `${r}\\Chromium\\Application\\chrome.exe`, `${r}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`);
    }
  } else {
    for (const d of (process.env.PATH || '').split(':')) {
      for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']) c.push(path.join(d, n));
    }
  }
  // Playwright / Puppeteer 下载过的浏览器也能用
  for (const cache of [path.join(home, 'Library/Caches/ms-playwright'), path.join(home, '.cache/ms-playwright'), path.join(home, 'AppData/Local/ms-playwright')]) {
    try {
      for (const d of fs.readdirSync(cache).filter(n => n.startsWith('chromium')).sort().reverse()) {
        c.push(path.join(cache, d, 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'), path.join(cache, d, 'chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium'),
          path.join(cache, d, 'chrome-linux/chrome'), path.join(cache, d, 'chrome-win/chrome.exe'));
      }
    } catch { /* 没有就跳过 */ }
  }
  return c.find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } });
}

// ---------------------------------------------------------------- 和浏览器对话（DevTools 协议，走管道，不需要额外的包）

class Browser {
  async launch() {
    const exe = findChrome();
    if (!exe) {
      console.error('没找到 Chrome / Edge / Chromium。请先安装 Chrome，或用 --chrome <路径> 指定浏览器。');
      process.exit(2);
    }
    this.profile = fs.mkdtempSync(path.join(os.tmpdir(), 'mobile-check-'));
    const args = ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${this.profile}`, '--no-first-run',
      '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking',
      '--hide-scrollbars', '--mute-audio', '--force-color-profile=srgb', '--allow-file-access-from-files',
      '--disable-features=Translate,MediaRouter', 'about:blank'];
    this.proc = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
    this.proc.on('error', e => { console.error(`浏览器启动失败：${e.message}`); process.exit(2); });
    let stderr = '';
    this.proc.stdio[2].on('data', d => { stderr += d; });
    this.proc.on('exit', code => {
      if (!this.closing) {
        console.error(`浏览器意外退出（${code}）\n${stderr.slice(-800)}`);
        // ★ 本地扩展：浏览器崩了也要把临时 profile 删掉（每个约 60MB），不然会越堆越多
        try { fs.rmSync(this.profile, { recursive: true, force: true }); } catch { /* 忽略 */ }
        process.exit(2);
      }
    });
    this.out = this.proc.stdio[3];
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Set();
    let buf = '';
    this.proc.stdio[4].on('data', chunk => {
      buf += chunk.toString('utf8');
      let i;
      while ((i = buf.indexOf('\0')) >= 0) {
        const raw = buf.slice(0, i);
        buf = buf.slice(i + 1);
        let msg;
        try { msg = JSON.parse(raw); } catch { continue; }
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
        } else if (msg.method) {
          for (const l of this.listeners) l(msg);
        }
      }
    });
    this.exe = exe;
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.out.write(JSON.stringify(msg) + '\0');
    });
  }
  waitEvent(method, sessionId, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.listeners.delete(l); reject(new Error(`等待 ${method} 超时`)); }, timeout);
      const l = msg => {
        if (msg.method === method && (!sessionId || msg.sessionId === sessionId)) {
          clearTimeout(t); this.listeners.delete(l); resolve(msg.params);
        }
      };
      this.listeners.add(l);
    });
  }
  async newPage(width) {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this, targetId, sessionId, width);
    await page.init();
    return page;
  }
  async close() {
    this.closing = true;
    try { await Promise.race([this.send('Browser.close'), sleep(1500)]); } catch { /* 忽略 */ }
    const exited = this.proc.exitCode !== null ? Promise.resolve() : new Promise(r => this.proc.once('exit', r));
    try { this.proc.kill(); } catch { /* 忽略 */ }
    await Promise.race([exited, sleep(3000)]);
    // 浏览器的子进程有时还握着管道，不关掉的话脚本写完报告也不退出
    for (const st of this.proc.stdio) { try { st && st.destroy(); } catch { /* 忽略 */ } }
    try { this.proc.unref(); } catch { /* 忽略 */ }
    try { fs.rmSync(this.profile, { recursive: true, force: true }); } catch { /* 忽略 */ }
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

class Page {
  constructor(browser, targetId, sessionId, width) {
    Object.assign(this, { browser, targetId, sessionId, width });
    this.height = VIEWPORTS[width] || Math.round(width * 1.6);
    this.touch = width ? isTouch(width) : false;
  }
  s(method, params) { return this.browser.send(method, params, this.sessionId); }
  async init() {
    await this.s('Page.enable');
    await this.s('Runtime.enable');
    // ★ 本地扩展：截图前冻结动画 / 过渡。
    //   逐像素对比（电脑版「没变」判定）对动画相位极其敏感 ——
    //   同一页面两次截图，行内入场动画差 100ms 就会整片标红。
    //   冻结后对比的是「最终状态」，这才是要检查的东西。
    try {
      await this.s('Page.addScriptToEvaluateOnNewDocument', {
        source: `(function(){try{
          document.addEventListener('DOMContentLoaded',function(){
            var st=document.createElement('style');
            st.textContent='*,*::before,*::after{animation-duration:0s !important;animation-delay:0s !important;transition-duration:0s !important;transition-delay:0s !important}';
            (document.head||document.documentElement).appendChild(st);
          });
        }catch(e){}})();`,
      });
    } catch { /* 忽略 */ }
    // ★ 本地扩展：注入登录态（Cookie + localStorage），让需要登录的 SPA 能渲染出真实页面
    if (auth) {
      try { await this.s('Network.enable'); } catch { /* 忽略 */ }
      for (const c of (auth.cookies || [])) {
        try {
          await this.s('Network.setCookie', {
            name: c.name, value: c.value,
            domain: c.domain || 'localhost', path: c.path || '/',
            httpOnly: !!c.httpOnly, sameSite: c.sameSite || 'Lax',
            secure: !!c.secure,
          });
        } catch { /* 忽略单个 cookie 失败 */ }
      }
      const ls = auth.localStorage || {};
      const src = Object.entries(ls).map(([k, v]) =>
        `try{localStorage.setItem(${JSON.stringify(k)},${JSON.stringify(String(v))})}catch(e){}`).join('');
      if (src) { try { await this.s('Page.addScriptToEvaluateOnNewDocument', { source: src }); } catch { /* 忽略 */ } }
    }
    if (!this.width) return;
    await this.s('Emulation.setDeviceMetricsOverride', {
      width: this.width, height: this.height, deviceScaleFactor: opt.scale, mobile: this.touch,
      screenWidth: this.width, screenHeight: this.height,
    });
    if (this.touch) {
      await this.s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await this.s('Emulation.setUserAgentOverride', { userAgent: this.width <= 600 ? UA_PHONE : UA_TABLET, platform: 'iPhone' });
    }
  }
  async goto(url, quick = false) {
    const loaded = this.browser.waitEvent('Page.loadEventFired', this.sessionId, 45000);
    const r = await this.s('Page.navigate', { url });
    if (r.errorText) throw new Error(`打不开页面：${r.errorText}（${url}）`);
    // ★ 本地扩展：同文档跳转（只变了 #hash 的 SPA 路由）不会触发 load 事件，
    //   而脚本后面会反复 goto 同一个地址 → 会一直等超时。这里强制刷新一次。
    if (!r.loaderId) { try { await this.s('Page.reload', { ignoreCache: false }); } catch { /* 忽略 */ } }
    try {
      await loaded;
    } catch (e) {
      // 兜底：load 没来，但文档已经 complete 的话照常继续
      const st = await this.eval('document.readyState').catch(() => null);
      if (st !== 'complete') throw e;
    }
    await this.eval(`(async () => {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 5000); })));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    })()`);
    await this.inject();
    // ★ 本地扩展（修正）：等表格/页面的 loading 遮罩**消失**。
    //   ⚠️ 不能一上来就判断「遮罩在不在」然后 break ——
    //   本地接口几十毫秒就返回，遮罩还没插进 DOM 时第一次判断就是 false，
    //   页面在数据到达前就被拍了，桌面版快照里是「Total 0」「暂无数据」，
    //   手机版（后拍、有数据）就报「电脑上有、手机上找不到的文字」。
    //   所以先给遮罩一点出现的时间，再等它消失。
    try {
      let appeared = false;
      for (let i = 0; i < 20; i++) {          // 最多等 ~1.5s 遮罩出现
        if (await this.eval(`!!document.querySelector('.el-loading-mask')`)) { appeared = true; break; }
        await sleep(75);
      }
      if (appeared) {
        for (let i = 0; i < 60; i++) {        // 最多等 ~9s 遮罩消失
          if (!await this.eval(`!!document.querySelector('.el-loading-mask')`)) break;
          await sleep(150);
        }
      } else {
        await sleep(500);                    // 本来就没有遮罩 → 等首屏渲染稳定
      }
    } catch { /* 忽略 */ }
    if (quick) { await sleep(250); return; }
    // 先从上滚到下一遍，触发"滚到才出现"的动画和懒加载，再回到顶部
    await this.eval(`(async () => {
      const h = document.documentElement.scrollHeight, step = 600;
      for (let y = 0; y < h; y += step) { window.scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 60)); }
      window.scrollTo({ top: 0, behavior: 'instant' });
    })()`);
    await sleep(500);
  }
  async inject() { await this.eval(`window.__mfVP = ${JSON.stringify(this.width ? { w: this.width, h: this.height } : null)}; (${pageLib.toString()})()`); }
  async eval(expression) {
    const r = await this.s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`页面脚本出错：${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }
  call(fn, arg) { return this.eval(`window.__mf.${fn}(${JSON.stringify(arg ?? null)})`); }
  async shot({ full = false, height } = {}) {
    const params = { format: 'png' };
    if (full) {
      params.captureBeyondViewport = true;
      params.clip = { x: 0, y: 0, width: this.width, height: Math.min(height, 16000), scale: 1 };
    }
    const { data } = await this.s('Page.captureScreenshot', params);
    return data;
  }
  async tap(x, y) {
    await this.s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await sleep(40);
    await this.s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  async click(x, y) {
    await this.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }
  async hover(x, y) { await this.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); }
  async runSteps(steps) {
    for (const step of steps || []) {
      if (step.wait) { await sleep(step.wait); continue; }
      const action = step.click ? 'click' : step.tap ? 'tap' : step.hover ? 'hover' : step.scroll ? 'scroll' : null;
      const target = step.click || step.tap || step.hover || step.scroll;
      if (!action) continue;
      const pos = await this.call('locate', target);
      if (!pos) throw new Error(`找不到要点的东西：${target}`);
      if (action === 'scroll') { await sleep(300); continue; }
      if (action === 'hover') await this.hover(pos.x, pos.y);
      else if (this.touch) await this.tap(pos.x, pos.y);
      else await this.click(pos.x, pos.y);
      await sleep(step.after ?? 600);
    }
  }
  async close() { try { await this.browser.send('Target.closeTarget', { targetId: this.targetId }); } catch { /* 忽略 */ } }
}

// ---------------------------------------------------------------- 在页面里运行的检查代码

function pageLib() {
  const doc = document, html = doc.documentElement, body = doc.body;
  let csMap = new Map();
  const cs = e => { let c = csMap.get(e); if (!c) { c = getComputedStyle(e); csMap.set(e, c); } return c; };
  const ROOT = a => a === body || a === html;
  // 手机上内容太宽时，浏览器会把"布局视口"撑大（innerWidth 变大），所以用设定的屏幕宽高
  const VW = () => (window.__mfVP && window.__mfVP.w) || html.clientWidth;
  const VH = () => (window.__mfVP && window.__mfVP.h) || innerHeight;
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();

  const describe = e => {
    const parts = [];
    let cur = e;
    for (let i = 0; cur && cur.nodeType === 1 && cur !== body && i < 3; i++, cur = cur.parentElement) {
      let s = cur.tagName.toLowerCase();
      if (cur.id) { parts.unshift(s + '#' + cur.id); break; }
      const cls = [...cur.classList].filter(c => !/^(active|show|open|on|is-|has-)/.test(c)).slice(0, 2);
      if (cls.length) s += '.' + cls.join('.');
      parts.unshift(s);
    }
    return parts.join(' > ');
  };
  const textOf = e => norm(e.innerText || e.textContent || e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('placeholder') || e.value || '').slice(0, 24);
  const hiddenChain = e => {
    for (; e && e.nodeType === 1; e = e.parentElement) {
      const c = cs(e);
      if (c.display === 'none' || c.visibility === 'hidden' || c.visibility === 'collapse' || parseFloat(c.opacity) < 0.05 || c.contentVisibility === 'hidden') return true;
    }
    return false;
  };
  const posOf = e => {
    for (; e && e !== body && e.nodeType === 1; e = e.parentElement) {
      const p = cs(e).position;
      if (p === 'fixed' || p === 'sticky') return p;
    }
    return null;
  };
  // 元素真正露在外面的部分（被祖先 overflow 裁掉的不算），完全看不到就返回 null
  const visRect = (e, r, loose) => {
    const W = VW();
    r = r || e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    if (hiddenChain(e)) return null;
    let L = r.left, T = r.top, R = r.right, B = r.bottom;
    if (cs(e).position !== 'fixed') {
      for (let a = e.parentElement; a && !ROOT(a); a = a.parentElement) {
        const c = cs(a);
        if (c.display === 'contents') continue; // 这种外壳没有自己的框，不会裁东西
        // 只有 hidden / clip 会真的把东西裁掉；auto / scroll 的区域滑一下就能看到
        const cx = c.overflowX === 'hidden' || c.overflowX === 'clip', cy = c.overflowY === 'hidden' || c.overflowY === 'clip';
        if (cx || cy) {
          const ar = a.getBoundingClientRect();
          if (cx) { L = Math.max(L, ar.left); R = Math.min(R, ar.right); }
          if (cy) { T = Math.max(T, ar.top); B = Math.min(B, ar.bottom); }
          if (R - L < 1 || B - T < 1) return null;
        }
        if (c.position === 'fixed') break;
      }
    }
    const fixed = posOf(e) === 'fixed';
    // loose：在正常文档流里、只是跑到屏幕右边的内容（横向滑动能看到），算"还在"；收在屏幕外的固定抽屉不算
    if ((R <= 0.5 || L >= W - 0.5) && !(loose && !fixed)) return null;
    if (fixed) {
      // 固定定位的层（抽屉、弹窗、底部面板）整个移出屏幕 = 收起来了；层里面往下滑才能看到的内容不算看不到
      let f = e;
      while (f && f !== body && cs(f).position !== 'fixed') f = f.parentElement;
      const fr = f.getBoundingClientRect();
      if (fr.bottom <= 0.5 || fr.top >= VH() - 0.5 || fr.right <= 0.5 || fr.left >= W - 0.5) return null;
    }
    return { left: L, top: T, right: R, bottom: B };
  };
  const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const rectOut = r => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.right - r.left), h: Math.round(r.bottom - r.top) });

  function textNodes(loose) {
    const out = [];
    const tw = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!/\S/.test(n.nodeValue)) continue;
      const p = n.parentElement;
      if (!p || p.closest('script,style,noscript,template,svg')) continue;
      const vr = visRect(p, null, loose);
      if (!vr) continue;
      const c = cs(p);
      if (c.clip && c.clip !== 'auto') continue;
      const rg = doc.createRange();
      rg.selectNodeContents(n);
      const rects = [...rg.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5);
      if (!rects.length) continue;
      const u = { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 };
      for (const r of rects) { u.left = Math.min(u.left, r.left); u.top = Math.min(u.top, r.top); u.right = Math.max(u.right, r.right); u.bottom = Math.max(u.bottom, r.bottom); }
      if (u.right <= 0 || (u.left >= VW() && !loose)) continue;
      out.push({ n, el: p, rects, u, pos: posOf(p) });
    }
    return out;
  }

  function texts() {
    csMap = new Map();
    const set = new Set();
    // 表头（日期、状态、操作……）是列名不是内容：表格改成卡片后常常不再单独显示，不算"找不到"
    for (const t of textNodes(true)) { if (t.el.closest('thead')) continue; const s = norm(t.n.nodeValue); if (s.length >= 2) set.add(s); }
    for (const e of body.querySelectorAll('*')) {
      for (const ps of ['::before', '::after']) {
        const c = getComputedStyle(e, ps).content;
        if (!c || c === 'none' || c === 'normal') continue;
        let s = '';
        const m = c.match(/^attr\(([\w-]+)\)$/);
        if (m) s = e.getAttribute(m[1]) || '';
        else if (c.startsWith('"')) { try { s = JSON.parse(c); } catch { s = c.slice(1, -1); } }
        s = norm(s);
        if (s.length >= 2 && visRect(e, null, true)) set.add(s);
      }
    }
    return [...set];
  }

  function analyze(o) {
    csMap = new Map();
    const W = VW();
    const touch = o.touch;
    const problems = [], infos = [];
    const add = (type, e, extra = {}) => {
      const r = extra.r || e.getBoundingClientRect();
      problems.push({ type, sel: describe(e), text: textOf(e), rect: rectOut(r), fixed: posOf(e) === 'fixed', detail: extra.detail || '' });
    };
    const all = [...body.querySelectorAll('*')].filter(e => !(e.closest('svg') && e.tagName.toLowerCase() !== 'svg'));

    // 1. 横向超出屏幕
    const off = new Set(), scrollers = new Set();
    for (const e of all) {
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.right <= W + 1 && r.left >= -1) continue;
      if (r.left >= W - 0.5 || r.right <= 0.5) continue; // 整个在屏幕外 = 收起来的抽屉，不算
      if (posOf(e) === 'fixed') continue; // 浮层（弹窗、抽屉、固定栏）超出屏幕，算在"弹窗/浮层超出屏幕"里
      if (hiddenChain(e)) continue;
      let clipper = null;
      if (cs(e).position !== 'fixed') {
        for (let a = e.parentElement; a && !ROOT(a); a = a.parentElement) {
          const c = cs(a);
          if (c.display === 'contents') continue;
          if (c.overflowX !== 'visible') { const ar = a.getBoundingClientRect(); if (ar.right <= W + 1 && ar.left >= -1) { clipper = a; break; } }
          if (c.position === 'fixed') break;
        }
      }
      if (clipper) {
        const c = cs(clipper);
        if ((c.overflowX === 'auto' || c.overflowX === 'scroll') && clipper.scrollWidth > clipper.clientWidth + 1) scrollers.add(clipper);
        continue;
      }
      let dup = false;
      for (let a = e.parentElement; a; a = a.parentElement) if (off.has(a)) { dup = true; break; }
      off.add(e);
      if (dup) continue;
      const over = r.right > W + 1 ? `右边超出屏幕 ${Math.round(r.right - W)}px` : `左边超出屏幕 ${Math.round(-r.left)}px`;
      add('overflow', e, { detail: `${over}（宽 ${Math.round(r.width)}px）` });
    }
    const docW = Math.max(html.scrollWidth, body.scrollWidth);
    const rootHides = [cs(html).overflowX, cs(body).overflowX].some(v => v === 'hidden' || v === 'clip');
    if (docW > W + 1 && !problems.some(p => p.type === 'overflow')) {
      problems.push({ type: 'overflow', sel: 'html', text: '', rect: { x: 0, y: 0, w: W, h: 40 }, fixed: false, detail: `页面能左右滑动（内容宽 ${docW}px）` });
    }
    for (const s of scrollers) {
      const sr = s.getBoundingClientRect();
      // 一行标签、一排小按钮左右滑是正常做法；整张表格或列表要左右滑才算问题（第一列固定住的对比表除外）
      const sticky = [...s.querySelectorAll('th, td, [role=cell], [role=columnheader]')].slice(0, 60).some(c => cs(c).position === 'sticky');
      if (sr.height > 100 && !sticky) add('scroll', s, { detail: `内容宽 ${s.scrollWidth}px，屏幕里只露出 ${Math.round(sr.width)}px，要左右滑着看` });
      else infos.push({ type: 'scroller', sel: describe(s), text: textOf(s), rect: rectOut(sr), detail: `内容宽 ${s.scrollWidth}px，要左右滑着看` });
    }

    const tn = textNodes();

    if (touch) {
      // 2. 能点的地方太小
      const TAP = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=radio],[role=switch],[onclick],[tabindex]:not([tabindex="-1"]),label:has(input,select,textarea)';
      const cands = new Set(body.querySelectorAll(TAP));
      for (const e of all) if (cs(e).cursor === 'pointer' && e.parentElement && cs(e.parentElement).cursor !== 'pointer') cands.add(e);
      for (const t of cands) {
        if (t.closest('svg') && t.tagName.toLowerCase() !== 'svg') continue;
        if (t.matches('input[type=checkbox],input[type=radio]')) {
          const lab = t.closest('label') || (t.id && doc.querySelector(`label[for="${CSS.escape(t.id)}"]`));
          if (lab && visRect(lab)) continue;
        }
        let nested = false;
        for (let p = t.parentElement; p && p !== body; p = p.parentElement) if (cands.has(p) && p.tagName !== 'LABEL') { nested = true; break; }
        if (nested) continue;
        if (cs(t).pointerEvents === 'none') continue;
        const r = t.getBoundingClientRect();
        if (!visRect(t, r)) continue;
        if (t.tagName === 'A' && cs(t).display === 'inline') {
          const around = norm(t.parentElement.innerText).length - norm(t.innerText).length;
          if (around >= 4) continue; // 段落里的文字链接，按惯例不算
        }
        if (r.width < 43.5 || r.height < 43.5) add('tap', t, { detail: `${Math.round(r.width)}×${Math.round(r.height)}px` });
      }

      // 3. 字太小
      const small = new Map();
      for (const t of tn) {
        const fs = parseFloat(cs(t.el).fontSize);
        if (fs < 11.95 && !small.has(t.el)) small.set(t.el, fs);
      }
      for (const [e, fs] of small) add('font', e, { detail: `${fs}px` });
      for (const e of body.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=submit]):not([type=button]),select,textarea')) {
        if (!visRect(e)) continue;
        const fs = parseFloat(cs(e).fontSize);
        if (fs < 15.95) add('input', e, { detail: `${fs}px（小于 16px 时 iPhone 一点输入框就会把整页放大）` });
      }

      // 4. 文字被截断 / 溢出
      const cut = new Map();
      for (const t of tn) {
        const { el, u } = t;
        let why = null;
        for (let a = el; a && !ROOT(a); a = a.parentElement) {
          const c = cs(a);
          if (c.display === 'contents') continue;
          const ox = c.overflowX, oy = c.overflowY;
          const clipX = ox === 'hidden' || ox === 'clip', clipY = oy === 'hidden' || oy === 'clip';
          if (clipX || clipY) {
            const ar = a.getBoundingClientRect();
            const L = ar.left + (parseFloat(c.borderLeftWidth) || 0), R = ar.right - (parseFloat(c.borderRightWidth) || 0);
            const T = ar.top + (parseFloat(c.borderTopWidth) || 0), B = ar.bottom - (parseFloat(c.borderBottomWidth) || 0);
            if (clipX && (u.right > R + 1.5 || u.left < L - 1.5)) { why = c.textOverflow === 'ellipsis' || cs(el).textOverflow === 'ellipsis' ? '文字被省略号截断' : '文字左右被裁掉'; break; }
            if (clipY && (u.bottom > B + 1.5 || u.top < T - 1.5)) { why = c.webkitLineClamp && c.webkitLineClamp !== 'none' ? '文字被限制行数截断' : '文字下面被裁掉'; break; }
          }
          if ((ox === 'auto' || ox === 'scroll') && (oy === 'auto' || oy === 'scroll')) break;
          if (c.position === 'fixed') break;
        }
        if (!why) {
          let blk = el;
          while (blk && !ROOT(blk) && (cs(blk).display === 'inline' || cs(blk).display === 'contents')) blk = blk.parentElement;
          if (blk && !ROOT(blk)) {
            const br = blk.getBoundingClientRect();
            if (u.right > br.right + 2 || u.left < br.left - 2) why = '文字超出所在的框';
          }
        }
        if (why && !cut.has(el)) cut.set(el, why);
      }
      for (const [e, why] of cut) add('clip', e, { detail: why });

      // 5. 文字重叠
      // 浮层（Element Plus 的下拉/气泡浮层 .el-popper、弹窗遮罩 .el-overlay、
      //   .el-message-box、.el-message、.el-notification）是 teleport 到 body 的，
      //   盖在正文上是设计意图，不是缺陷 —— 同一层里两个文字块真乱叠才是问题。
      //   所以先算每个元素「所属的弹层根」，两者不在同一层就跳过。
      const LAYER_SEL = '.el-popper,.el-overlay,.el-message-box,.el-message,.el-notification';
      const layerOf = (el) => { try { return el.closest(LAYER_SEL) || null; } catch { return null; } };
      const boxes = [];
      for (const t of tn) if (!t.pos) for (const r of t.rects) boxes.push({ el: t.el, r });
      boxes.sort((a, b) => a.r.top - b.r.top);
      const seen = new Set();
      for (let i = 0; i < boxes.length; i++) {
        const A = boxes[i];
        for (let j = i + 1; j < boxes.length; j++) {
          const B = boxes[j];
          if (B.r.top >= A.r.bottom) break;
          if (A.el === B.el) continue;
          const ix = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
          const iy = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
          if (ix <= 2 || iy <= 2) continue;
          if (ix * iy < 0.15 * Math.min(A.r.width * A.r.height, B.r.width * B.r.height)) continue;
          if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
          // 浮层盖住正文 = 正常，不算重叠；浮层内部自己乱叠、或同层乱叠 = 照常报
          const la = layerOf(A.el), lb = layerOf(B.el);
          if (la !== lb && (la || lb)) continue;
          const key = describe(A.el) + '|' + describe(B.el) + '|' + textOf(A.el);
          if (seen.has(key)) continue;
          seen.add(key);
          const u = { left: Math.min(A.r.left, B.r.left), top: Math.min(A.r.top, B.r.top), right: Math.max(A.r.right, B.r.right), bottom: Math.max(A.r.bottom, B.r.bottom) };
          add('overlap', A.el, { r: u, detail: `和「${textOf(B.el)}」叠在一起` });
        }
      }

      // 6. 弹窗、抽屉这类浮在页面上的层超出屏幕，又不能滑动查看
      const roots = new Set();
      for (const e of all) {
        if (cs(e).position !== 'fixed') continue;
        let top = e;
        for (let a = e.parentElement; a && a !== body; a = a.parentElement) if (cs(a).position === 'fixed') top = a;
        roots.add(top);
      }
      const outRep = new Set();
      // 内容太宽时手机浏览器会把视口撑大，浮层跟着变大：这算在"横向超出"里，不在这里重复算
      const LW = Math.max(W, innerWidth), LH = Math.max(VH(), innerHeight);
      for (const F of roots) {
        if (hiddenChain(F)) continue;
        const fr = F.getBoundingClientRect();
        if (fr.width < 1 || fr.height < 1 || fr.bottom <= 0.5 || fr.top >= VH() - 0.5 || fr.right <= 0.5 || fr.left >= W - 0.5) continue;
        for (const e of [F, ...F.querySelectorAll('*')]) {
          if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue;
          const r = e.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) continue;
          const outV = r.bottom > LH + 1 || r.top < -1, outH = r.right > LW + 1 || r.left < -1;
          if (!outV && !outH) continue;
          if (hiddenChain(e) || !visRect(e, r)) continue;
          let reach = false;
          for (let a = e.parentElement; a && !reach; a = a.parentElement) {
            const c = cs(a);
            if (outV && (c.overflowY === 'auto' || c.overflowY === 'scroll') && a.scrollHeight > a.clientHeight + 1) reach = true;
            if (outH && (c.overflowX === 'auto' || c.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 1) reach = true;
            if (a === F) break;
          }
          if (reach) continue;
          let dup = false;
          for (let a = e.parentElement; a; a = a.parentElement) if (outRep.has(a)) { dup = true; break; }
          outRep.add(e);
          if (dup) continue;
          const dirs = [r.bottom > LH + 1 ? `下面超出 ${Math.round(r.bottom - LH)}px` : '', r.top < -1 ? `上面超出 ${Math.round(-r.top)}px` : '',
            r.right > LW + 1 ? `右边超出 ${Math.round(r.right - LW)}px` : '', r.left < -1 ? `左边超出 ${Math.round(-r.left)}px` : ''].filter(Boolean).join('，');
          add('modal', e, { detail: `浮在页面上的层超出屏幕（${dirs}），又不能滑动查看` });
        }
      }

      // 7. 图片被拉伸变形（没有用 object-fit，框的比例和图片本身的比例不一样）
      for (const img of body.querySelectorAll('img')) {
        if (!img.complete || !img.naturalWidth || !img.naturalHeight) continue;
        if (/\.svg(\?|#|$)/i.test(img.currentSrc || img.src)) continue; // SVG 会自己保持比例
        const r = img.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || !visRect(img, r)) continue;
        const c = cs(img);
        if (c.objectFit && c.objectFit !== 'fill') continue;
        const cw = r.width - (parseFloat(c.paddingLeft) || 0) - (parseFloat(c.paddingRight) || 0) - (parseFloat(c.borderLeftWidth) || 0) - (parseFloat(c.borderRightWidth) || 0);
        const ch = r.height - (parseFloat(c.paddingTop) || 0) - (parseFloat(c.paddingBottom) || 0) - (parseFloat(c.borderTopWidth) || 0) - (parseFloat(c.borderBottomWidth) || 0);
        if (cw < 4 || ch < 4) continue;
        const k = (cw / ch) / (img.naturalWidth / img.naturalHeight);
        const nat = (img.naturalWidth / img.naturalHeight).toFixed(2), now = (cw / ch).toFixed(2);
        if (Math.abs(k - 1) > 0.06) add('stretch', img, { detail: (k > 3 || k < 1 / 3) ? `图片被严重拉伸（原图宽高比 ${nat}，现在显示成 ${now}）` : k > 1 ? `图片被横着拉宽了 ${Math.round((k - 1) * 100)}%` : `图片被竖着拉长了 ${Math.round((1 / k - 1) * 100)}%` });
      }
    }
    return { problems, infos, docW, docH: Math.max(html.scrollHeight, body.scrollHeight), rootHides, scrollY: Math.round(scrollY), W };
  }

  // 固定在顶部 / 底部的栏挡住内容：在顶上看顶栏，滑到最底下看底栏
  async function covered() {
    const W = VW(), H = VH();
    const out = [];
    const bars = () => [...body.querySelectorAll('*')].filter(e => {
      if (cs(e).position !== 'fixed' || hiddenChain(e)) return false;
      for (let a = e.parentElement; a && a !== body; a = a.parentElement) if (cs(a).position === 'fixed') return false;
      const r = e.getBoundingClientRect();
      if (r.width < 40 || r.height < 20 || r.height > H * 0.35 || r.right <= 0 || r.left >= W) return false;
      return r.top <= 2 || r.bottom >= H - 2;
    });
    const content = () => {
      const list = [];
      for (const t of textNodes()) if (!t.pos) list.push({ el: t.el, rects: t.rects });
      for (const e of body.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[onclick]')) {
        if (posOf(e)) continue;
        const r = e.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || !visRect(e, r)) continue;
        list.push({ el: e, rects: [r] });
      }
      return list;
    };
    const seen = new Set();
    const check = where => {
      csMap = new Map();
      const bs = bars().filter(b => { const r = b.getBoundingClientRect(); return where === 'top' ? r.top <= 2 : r.bottom >= H - 2; });
      if (!bs.length) return;
      for (const c of content()) {
        if (seen.has(c.el)) continue;
        for (const b of bs) {
          if (b.contains(c.el)) continue;
          const br = b.getBoundingClientRect();
          const hit = c.rects.some(r => Math.min(r.right, br.right) - Math.max(r.left, br.left) > 2 && Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top) > Math.min(8, r.height * 0.4));
          if (!hit) continue;
          seen.add(c.el);
          const r = c.el.getBoundingClientRect();
          out.push({ type: 'covered', sel: describe(c.el), text: textOf(c.el), rect: rectOut(r), docY: Math.round(r.top + scrollY), fixed: false,
            detail: where === 'top' ? `在页面最上面就被固定的顶栏「${textOf(b)}」盖住` : `滑到最底下，还被固定的底栏「${textOf(b)}」盖住` });
          break;
        }
      }
    };
    window.scrollTo({ top: 0, behavior: 'instant' });
    await frame();
    check('top');
    window.scrollTo({ top: html.scrollHeight, behavior: 'instant' });
    await frame();
    await new Promise(r => setTimeout(r, 200));
    check('bottom');
    window.scrollTo({ top: 0, behavior: 'instant' });
    await frame();
    return out;
  }

  // 按钮看得见却点不到：中心点被别的东西（透明遮罩、伪元素、叠上来的区块）盖住
  async function blocked() {
    const W = VW(), H = VH();
    const TAP = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[onclick],label:has(input,select,textarea)';
    const out = [];
    const done = new Set();
    const docH = Math.max(html.scrollHeight, body.scrollHeight);
    for (let y = 0; y < docH; y += Math.round(H * 0.8)) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await frame();
      csMap = new Map();
      for (const t of body.querySelectorAll(TAP)) {
        if (done.has(t) || cs(t).pointerEvents === 'none') continue;
        if (t.matches('input[type=checkbox],input[type=radio]') && t.closest('label')) continue;
        const r = t.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        if (r.width < 4 || r.height < 4 || cx < 1 || cx > W - 1 || cy < 1 || cy > H - 1) continue;
        if (!visRect(t, r)) continue;
        done.add(t);
        const stack = document.elementsFromPoint(cx, cy);
        const i = stack.findIndex(e => e === t || t.contains(e));
        if (i <= 0) continue; // 点得到（或者中心不在它身上，比如折行的文字链接，不判断）
        const top = stack[0];
        // 正常显示的固定栏、抽屉暂时盖在上面，滑一下就开了（滑到底还被挡的算在"被固定栏挡住"里）
        const fixedTop = posOf(top);
        if (fixedTop && !hiddenChain(top)) continue;
        const what = t.contains(top) ? '' : top.contains(t) ? `「${describe(top)}」的伪元素或背景盖在它上面` : `「${describe(top)}」盖在它上面${hiddenChain(top) ? '（这一层是透明的，看不见）' : ''}`;
        out.push({ type: 'blocked', sel: describe(t), text: textOf(t), rect: rectOut(r), docY: Math.round(r.top + scrollY), fixed: false, detail: `看得见但点不到：${what || '被别的东西盖住'}` });
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    await frame();
    return out;
  }

  // A:hover B 是 A 里面的 B；A:hover + B / A:hover ~ B 是 A 后面的兄弟
  const related = (t, x, sib) => sib ? !!(t.parentElement && t.parentElement.contains(x) && !t.contains(x) && !x.contains(t)) : (t !== x && t.contains(x));

  // 找出"鼠标悬停才出现"的东西：CSS 里 A:hover B { 显示出来 }
  function hoverCases() {
    csMap = new Map();
    const cases = [];
    const seen = new Set();
    const PROPS = ['display', 'visibility', 'opacity', 'max-height', 'height', 'transform', 'clip-path', 'pointer-events', 'translate', 'scale', 'top', 'left', 'right', 'bottom'];
    const split = s => { const out = []; let depth = 0, cur = ''; for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()).filter(Boolean); };
    const walk = rules => {
      for (const r of rules) {
        if (r instanceof CSSMediaRule) { if (matchMedia(r.media.mediaText).matches) walk(r.cssRules); continue; }
        if (!(r instanceof CSSStyleRule)) { if (r.cssRules) walk(r.cssRules); continue; }
        if (!r.selectorText.includes(':hover')) continue;
        if (!PROPS.some(p => r.style.getPropertyValue(p))) continue;
        for (const sel of split(r.selectorText)) {
          const idx = sel.lastIndexOf(':hover');
          if (idx < 0) continue;
          const rest = sel.slice(idx + 6);
          if (!/^(\s+|\s*[>+~]\s*)[^\s]/.test(rest) || rest.includes('::') || /:(before|after)\b/.test(rest)) continue;
          const trigSel = sel.slice(0, idx).replace(/:hover/g, '');
          const targSel = (sel.slice(0, idx) + rest).replace(/:hover/g, '');
          let trigs, targs;
          try { trigs = [...doc.querySelectorAll(trigSel)]; targs = [...doc.querySelectorAll(targSel)]; } catch { continue; }
          let used = 0;
          const sib = /^\s*[+~]/.test(rest);
          trigs.forEach((t, i) => {
            if (used >= 2 || !visRect(t)) return;
            // 眼下被别的层盖着（比如抽屉开着时底下的顶栏），这时本来就点不到，不在这个状态里测
            const tr = t.getBoundingClientRect(), cx = tr.left + tr.width / 2, cy = tr.top + Math.min(tr.height / 2, 22);
            if (cx > 0 && cx < VW() && cy > 0 && cy < VH()) {
              const st = document.elementsFromPoint(cx, cy);
              if (st.findIndex(e => e === t || t.contains(e)) !== 0) return;
            }
            const mine = targs.filter(x => related(t, x, sib));
            if (!mine.length || mine.some(x => visRect(x))) return;
            const key = trigSel + '#' + i;
            if (seen.has(key)) return;
            seen.add(key);
            used++;
            cases.push({ trigSel, targSel, index: i, label: textOf(t), sel: describe(t), sib });
          });
        }
      }
    };
    for (const sh of doc.styleSheets) { try { walk(sh.cssRules); } catch { /* 跨域样式表读不到 */ } }
    return cases.slice(0, 8);
  }

  // 把所有 :hover 规则去掉，模拟手机上没有鼠标
  function stripHover() {
    let n = 0;
    const split = s => { const out = []; let depth = 0, cur = ''; for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()).filter(Boolean); };
    const strip = (list, owner) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i];
        if (r instanceof CSSStyleRule && r.selectorText.includes(':hover')) {
          const keep = split(r.selectorText).filter(s => !s.includes(':hover'));
          if (keep.length) r.selectorText = keep.join(', '); else owner.deleteRule(i);
          n++;
        } else if (r.cssRules) strip(r.cssRules, r);
      }
    };
    for (const sh of doc.styleSheets) { try { strip(sh.cssRules, sh); } catch { /* 跨域 */ } }
    return n;
  }

  function hoverTarget(c) {
    csMap = new Map();
    const t = doc.querySelectorAll(c.trigSel)[c.index];
    if (!t) return null;
    t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const r = t.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 22) };
  }

  function hoverRevealed(c) {
    csMap = new Map();
    const t = doc.querySelectorAll(c.trigSel)[c.index];
    if (!t) return false;
    const targs = [...doc.querySelectorAll(c.targSel)].filter(x => related(t, x, c.sib));
    return targs.some(x => visRect(x));
  }

  // 按 "text=文字" 或 CSS 选择器找到要点的东西，返回它的中心点
  function locate(spec) {
    csMap = new Map();
    let el = null;
    if (spec.startsWith('text=')) {
      const want = norm(spec.slice(5));
      let best = null, bestScore = 1e9;
      for (const e of body.querySelectorAll('*')) {
        const t = norm(e.innerText);
        const al = norm(e.getAttribute('aria-label') || e.getAttribute('title') || '');
        let score;
        if (t === want || al === want) score = 0;
        else if (t.includes(want) && t.length <= want.length + 12) score = t.length;
        else continue;
        if (!visRect(e)) continue;
        if (score < bestScore || (score === bestScore && best && best.contains(e))) { best = e; bestScore = score; }
      }
      el = best;
    } else {
      try { el = [...doc.querySelectorAll(spec)].find(e => visRect(e)) || null; } catch { el = null; }
    }
    if (!el) return null;
    for (let c = el, i = 0; c && i < 4; c = c.parentElement, i++) {
      if (c.matches('a,button,[role=button],summary,label,[onclick],input,select,textarea') || cs(c).cursor === 'pointer') { el = c; break; }
    }
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  window.__mf = { analyze, texts, covered, blocked, hoverCases, stripHover, hoverTarget, hoverRevealed, locate };
}

// ---------------------------------------------------------------- 拼图、画红框、对比图（在一个空白页里用 canvas 做）

function toolLib() {
  const load = b64 => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + b64; });
  const png = c => c.toDataURL('image/png').split(',')[1];

  // 把几张截图并排拼成一张，画上红框和编号
  async function sheet({ images, labels, boxes, scale }) {
    const imgs = await Promise.all(images.map(load));
    const gap = 24 * scale, head = 36 * scale;
    const W = imgs.reduce((s, i) => s + i.width, 0) + gap * (imgs.length + 1);
    const H = Math.max(...imgs.map(i => i.height)) + head + gap;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#E9ECEF'; g.fillRect(0, 0, W, H);
    let x = gap;
    imgs.forEach((im, k) => {
      g.fillStyle = '#333'; g.font = `600 ${16 * scale}px -apple-system, "PingFang SC", sans-serif`;
      g.fillText(labels[k], x, head - 12 * scale);
      g.drawImage(im, x, head);
      g.strokeStyle = '#B0B6BB'; g.lineWidth = 1; g.strokeRect(x - 0.5, head - 0.5, im.width + 1, im.height + 1);
      for (const b of boxes[k] || []) {
        const bx = x + b.x * scale, by = head + b.y * scale, bw = Math.max(b.w * scale, 6), bh = Math.max(b.h * scale, 6);
        g.save();
        g.beginPath(); g.rect(x, head, im.width, im.height); g.clip();
        g.strokeStyle = '#FF2D2D'; g.lineWidth = 2 * scale; g.strokeRect(bx, by, bw, bh);
        g.restore();
        const lx = Math.min(Math.max(bx, x), x + im.width - 22 * scale), ly = Math.min(Math.max(by - 18 * scale, head), head + im.height - 18 * scale);
        g.fillStyle = '#FF2D2D'; g.fillRect(lx, ly, (String(b.n).length * 8 + 10) * scale, 18 * scale);
        g.fillStyle = '#fff'; g.font = `700 ${12 * scale}px -apple-system, sans-serif`; g.fillText(String(b.n), lx + 5 * scale, ly + 13 * scale);
      }
      x += im.width + gap;
    });
    return png(c);
  }

  // 两张截图逐像素比，返回不同的比例和一张标红的差异图
  async function diff({ a, b }) {
    const [A, B] = await Promise.all([load(a), load(b)]);
    const W = Math.max(A.width, B.width), H = Math.max(A.height, B.height);
    const ca = document.createElement('canvas'); ca.width = W; ca.height = H;
    const cb = document.createElement('canvas'); cb.width = W; cb.height = H;
    const ga = ca.getContext('2d', { willReadFrequently: true }), gb = cb.getContext('2d', { willReadFrequently: true });
    ga.fillStyle = gb.fillStyle = '#000'; ga.fillRect(0, 0, W, H); gb.fillRect(0, 0, W, H);
    ga.drawImage(A, 0, 0); gb.drawImage(B, 0, 0);
    const da = ga.getImageData(0, 0, W, H).data, db = gb.getImageData(0, 0, W, H).data;
    const out = gb.createImageData(W, H), o = out.data;
    let changed = 0, minX = W, minY = H, maxX = 0, maxY = 0;
    for (let i = 0, p = 0; i < da.length; i += 4, p++) {
      const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
      const y = (p / W) | 0, x = p - y * W;
      const outside = x >= Math.min(A.width, B.width) || y >= Math.min(A.height, B.height);
      if (d > 24 || outside) {
        changed++; o[i] = 255; o[i + 1] = 40; o[i + 2] = 40; o[i + 3] = 255;
        if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y;
      } else {
        const l = (db[i] * 0.3 + db[i + 1] * 0.59 + db[i + 2] * 0.11) * 0.35 + 165;
        o[i] = o[i + 1] = o[i + 2] = l; o[i + 3] = 255;
      }
    }
    const res = { changed, total: W * H, ratio: changed / (W * H), wa: A.width, ha: A.height, wb: B.width, hb: B.height };
    if (changed) {
      gb.putImageData(out, 0, 0);
      res.box = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
      res.png = png(cb);
    }
    return res;
  }
  async function crop({ img, y, h }) {
    const im = await load(img);
    const c = document.createElement('canvas'); c.width = im.width; c.height = Math.max(1, Math.round(h));
    c.getContext('2d').drawImage(im, 0, -y);
    return png(c);
  }
  window.__tool = { sheet, diff, crop };
}

// ---------------------------------------------------------------- 主流程

const TYPES = [
  ['overflow', '页面横向超出屏幕'],
  ['scroll', '表格或列表要左右滑着看'],
  ['tap', '能点的地方小于 44×44'],
  ['font', '字小于 12px'],
  ['input', '输入框字小于 16px'],
  ['clip', '文字被截断或溢出'],
  ['overlap', '文字互相重叠'],
  ['modal', '弹窗或浮层超出屏幕'],
  ['covered', '被固定的顶栏或底栏挡住'],
  ['blocked', '按钮被盖住点不到'],
  ['stretch', '图片被拉伸变形'],
  ['hover', '只能鼠标悬停才能用'],
  ['missing', '电脑上有、手机上找不到的文字'],
];

function slug(s, i) { return `state-${i + 1}`; }

async function main() {
  const browser = new Browser();
  await browser.launch();
  const cleanup = async () => { await browser.close(); };
  process.on('SIGINT', async () => { await cleanup(); process.exit(130); });

  try {
    const tool = await browser.newPage(0);
    await tool.s('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
    await tool.eval(`(${toolLib.toString()})()`);
    const results = [];
    for (const u of pages) {
      pageUrl = u;
      outDir = pages.length > 1 ? path.join(rootOut, pageKey(u)) : rootOut;
      baselineDir = path.join(outDir, 'baseline');
      if (pages.length > 1) console.log(`\n========== ${pageFile(u)} ==========`);
      const r = await runPage(browser, tool);
      if (r) results.push(r);
    }
    if (!opt.saveBaseline && pages.length > 1) writeCombined(results);
    await cleanup();
    process.exitCode = opt.saveBaseline || results.every(r => r.pass) ? 0 : 1;
  } catch (e) {
    console.error(`检查失败：${e.message}`);
    await cleanup();
    process.exitCode = 2;
  }
}

async function runPage(browser, tool) {
    const save = (rel, b64) => { const f = path.join(outDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64')); return rel; };

    const desktopW = Math.max(...opt.widths.filter(w => !isTouch(w)), 0) || 1440;
    const deskStates = config.states.map((s, i) => ({ ...s, i })).filter(s => pageMatch(s) && (s.widths || [375, 390, 768]).includes(desktopW));

    // 只存底图
    if (opt.saveBaseline) {
      fs.mkdirSync(baselineDir, { recursive: true });
      const p = await browser.newPage(desktopW);
      await p.goto(pageUrl);
      const m = await p.call('analyze', { touch: false });
      fs.writeFileSync(path.join(baselineDir, `full-${desktopW}.png`), Buffer.from(await p.shot({ full: true, height: m.docH }), 'base64'));
      for (const st of deskStates) {
        await p.goto(pageUrl, true);
        try { await p.runSteps(st.steps); fs.writeFileSync(path.join(baselineDir, `${slug(st.name, st.i)}-${desktopW}.png`), Buffer.from(await p.shot(), 'base64')); }
        catch (e) { console.log(`  （底图里没法执行「${st.name}」：${e.message}）`); }
      }
      fs.writeFileSync(path.join(baselineDir, 'info.json'), JSON.stringify({ page: pageUrl, width: desktopW, time: new Date().toISOString(), states: deskStates.map(s => s.name) }, null, 2));
      console.log(`已保存电脑版底图：${baselineDir}\n之后每次检查都会和它对比，确认电脑版没被改坏。`);
      return null;
    }

    // 清掉上一次的截图（底图保留）
    for (const w of opt.widths) fs.rmSync(path.join(outDir, String(w)), { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });

    const report = { page: pageUrl, time: new Date().toISOString(), config: cfgPath || null, widths: {}, desktop: null, pass: true };
    const touchWidths = opt.widths.filter(isTouch);

    // 电脑版：截图、记下电脑上看得到的文字，和底图比
    let deskTexts = [];
    if (opt.widths.includes(desktopW)) {
      const p = await browser.newPage(desktopW);
      await p.goto(pageUrl);
      const m = await p.call('analyze', { touch: false });
      deskTexts = await p.call('texts');
      const full = await p.shot({ full: true, height: m.docH });
      save(`${desktopW}/full.png`, full);
      const shots = await screens(p, m.docH, desktopW, 2, []);
      const desk = { width: desktopW, files: [`${desktopW}/full.png`, ...shots], compare: [] };

      let baseFull = null, baseState = {};
      if (opt.baseline) {
        const burl = baselineFor(pageUrl);
        if (!burl) throw new Error(`原版里找不到和 ${pageFile(pageUrl)} 同名的页面：${opt.baseline}`);
        const bp = await browser.newPage(desktopW);
        await bp.goto(burl);
        const bm = await bp.call('analyze', { touch: false });
        baseFull = await bp.shot({ full: true, height: bm.docH });
        for (const st of deskStates) {
          await bp.goto(burl, true);
          try { await bp.runSteps(st.steps); baseState[st.i] = await bp.shot(); } catch { /* 原版没有这个按钮 */ }
        }
        await bp.close();
      } else if (fs.existsSync(path.join(baselineDir, `full-${desktopW}.png`))) {
        baseFull = fs.readFileSync(path.join(baselineDir, `full-${desktopW}.png`)).toString('base64');
        for (const st of deskStates) {
          const f = path.join(baselineDir, `${slug(st.name, st.i)}-${desktopW}.png`);
          if (fs.existsSync(f)) baseState[st.i] = fs.readFileSync(f).toString('base64');
        }
      }
      if (baseFull) {
        const d = await tool.eval(`window.__tool.diff(${JSON.stringify({ a: baseFull, b: full })})`);
        desk.compare.push(diffEntry('默认页面', d, `${desktopW}/desktop-diff.png`));
        for (const st of deskStates) {
          if (!baseState[st.i]) { desk.compare.push({ name: st.name, skipped: '底图里没有这个状态' }); continue; }
          await p.goto(pageUrl, true);
          try {
            await p.runSteps(st.steps);
            const cur = await p.shot();
            save(`${desktopW}/${slug(st.name, st.i)}.png`, cur);
            const ds = await tool.eval(`window.__tool.diff(${JSON.stringify({ a: baseState[st.i], b: cur })})`);
            desk.compare.push(diffEntry(st.name, ds, `${desktopW}/${slug(st.name, st.i)}-diff.png`));
          } catch (e) {
            // ★ 本地扩展：optional 状态在这个页面上没有对应元素 → 跳过，不算「电脑版被改坏」
            if (st.optional && /找不到要点的东西/.test(e.message)) {
              desk.compare.push({ name: st.name, skipped: '这个页面上没有这个元素' });
            } else {
              desk.compare.push({ name: st.name, changed: true, ratio: 1, detail: `改完以后电脑上没法执行这一步：${e.message}` });
            }
          }
        }
      } else {
        desk.noBaseline = true;
      }
      report.desktop = desk;
      await p.close();
    }

    function diffEntry(name, d, file) {
      const sizeChanged = d.ha !== d.hb || d.wa !== d.wb;
      const changed = sizeChanged || d.ratio > 0.0005;
      const e = { name, ratio: d.ratio, changed, slight: !changed && d.changed > 0 };
      if (sizeChanged) e.detail = `页面高度从 ${d.ha}px 变成了 ${d.hb}px`;
      if (d.png) { save(file, d.png); e.file = file; e.box = d.box; }
      return e;
    }

    // 手机和平板
    for (const w of touchWidths) {
      const entry = { problems: [], infos: [], files: [], states: [], counts: {} };
      report.widths[w] = entry;
      const p = await browser.newPage(w);
      await p.goto(pageUrl);
      const m = await p.call('analyze', { touch: true });
      const texts = new Set(await p.call('texts'));
      const keyOf = x => `${x.type}|${x.sel}|${x.text}`;
      const seen = new Set();
      for (const pr of m.problems) { const k = keyOf(pr); if (seen.has(k)) continue; seen.add(k); entry.problems.push({ ...pr, where: 'page', docRect: pr.fixed ? null : { ...pr.rect, y: pr.rect.y + m.scrollY } }); }
      for (const pr of [...await p.call('covered'), ...await p.call('blocked')]) { const k = keyOf(pr); if (seen.has(k)) continue; seen.add(k); entry.problems.push({ ...pr, where: 'page', docRect: { ...pr.rect, y: pr.docY } }); }
      entry.infos.push(...m.infos);
      entry.rootHides = m.rootHides;

      // 悬停测试（默认页面）
      const hov = await hoverTest(p, w, [], '默认页面');

      // 各个状态：菜单、弹窗……
      const myStates = config.states.map((s, i) => ({ ...s, i })).filter(s => pageMatch(s) && (s.widths || [375, 390, 768]).includes(w));
      for (const st of myStates) {
        await p.goto(pageUrl, true);
        const se = { name: st.name, file: `${w}/${slug(st.name, st.i)}.png` };
        try {
          await p.runSteps(st.steps);
          const sm = await p.call('analyze', { touch: true });
          for (const t of await p.call('texts')) texts.add(t);
          const shot = await p.shot();
          const boxes = [];
          for (const pr of sm.problems) {
            const k = keyOf(pr);
            if (seen.has(k)) continue;
            seen.add(k);
            const item = { ...pr, where: st.name };
            entry.problems.push(item);
            boxes.push(item);
          }
          se.boxesPending = boxes;
          se.shot = shot;
          hov.push(...await hoverTest(p, w, st.steps, st.name));
        } catch (e) {
          // ★ 本地扩展：optional 状态在这个页面上没有对应元素 → 跳过，不算缺陷
          if (st.optional && /找不到要点的东西/.test(e.message)) {
            se.skipped = e.message;
            delete se.file;
          } else {
            se.error = e.message;
            entry.problems.push({ type: 'hover', sel: '', text: st.name, rect: null, where: st.name, detail: `打不开「${st.name}」：${e.message}` });
          }
        }
        entry.states.push(se);
      }
      for (const h of hov) { const k = `hover|${h.sel}|${h.text}`; if (!seen.has(k)) { seen.add(k); entry.problems.push(h); } }

      // 电脑上看得到、手机上（包括点开菜单后）都找不到的文字
      if (deskTexts.length) {
        const joined = [...texts].join('\n');
        const missing = deskTexts.filter(t => !texts.has(t) && !joined.includes(t));
        for (const t of missing) entry.problems.push({ type: 'missing', sel: '', text: t.slice(0, 24), rect: null, where: 'page', detail: '' });
      }

      // 编号、截图、画框
      entry.problems.forEach((pr, k) => { pr.n = k + 1; });
      const pageProblems = entry.problems.filter(pr => pr.where === 'page' && pr.rect);
      await p.goto(pageUrl);
      entry.files.push(...await screens(p, m.docH, w, w <= 600 ? 4 : 3, pageProblems));
      for (const se of entry.states) {
        if (!se.shot) continue;
        const boxes = (se.boxesPending || []).filter(b => b.rect).map(b => ({ ...b.rect, n: b.n }));
        const img = await tool.eval(`window.__tool.sheet(${JSON.stringify({ images: [se.shot], labels: [`${w}px · ${se.name}`], boxes: [boxes], scale: opt.scale })})`);
        save(se.file, img);
        delete se.shot; delete se.boxesPending;
      }
      const full = await p.shot({ full: true, height: m.docH });
      entry.files.push(save(`${w}/full.png`, full));
      for (const [t] of TYPES) entry.counts[t] = entry.problems.filter(x => x.type === t).length;
      await p.close();
    }

    // 截一屏一屏的画面，几屏拼成一张
    async function screens(p, docH, w, perSheet, problems) {
      const vh = p.height;
      const shots = [];
      const { cssLayoutViewport: lv } = await p.s('Page.getLayoutMetrics');
      if (lv.clientWidth > w + 1) {
        // 内容比屏幕宽时，手机浏览器会把视口撑大，滚动截不到下面，改成把整页长图切成一屏一屏
        const full = await p.shot({ full: true, height: docH });
        for (let y = 0, k = 0; y < docH && k < 16; y += vh, k++) {
          shots.push({ img: await tool.eval(`window.__tool.crop(${JSON.stringify({ img: full, y: y * opt.scale, h: Math.min(vh, docH - y) * opt.scale })})`), sy: y, k });
        }
      } else {
        for (let y = 0, k = 0; y < docH && k < 16; y += vh, k++) {
          await p.eval(`window.scrollTo({ top: ${y}, behavior: 'instant' })`);
          await sleep(250);
          const sy = await p.eval('Math.round(scrollY)');
          shots.push({ img: await p.shot(), sy, k });
          if (sy + vh >= docH) break;
        }
        await p.eval(`window.scrollTo({ top: 0, behavior: 'instant' })`);
      }
      const files = [];
      for (let s = 0; s < shots.length; s += perSheet) {
        const group = shots.slice(s, s + perSheet);
        const boxes = group.map(g => problems.filter(pr => {
          if (pr.fixed) return g.k === 0;
          const top = pr.docRect.y;
          return top >= g.sy && top < g.sy + vh || (g.k === 0 && top < 0);
        }).map(pr => pr.fixed ? { ...pr.rect, n: pr.n } : { ...pr.docRect, y: pr.docRect.y - g.sy, n: pr.n }));
        for (const pr of problems) { if (!pr.fixed) { const g = group.find(g => pr.docRect.y >= g.sy && pr.docRect.y < g.sy + vh); if (g) pr.screen = `screens-${Math.floor(s / perSheet) + 1}.png 第${g.k + 1}屏`; } else pr.screen = 'screens-1.png 第1屏'; }
        const img = await tool.eval(`window.__tool.sheet(${JSON.stringify({ images: group.map(g => g.img), labels: group.map(g => `${w}px · 第${g.k + 1}屏`), boxes, scale: opt.scale })})`);
        files.push(save(`${w}/screens-${Math.floor(s / perSheet) + 1}.png`, img));
      }
      return files;
    }

    // 悬停测试：去掉所有 :hover 样式，用手指点一下，看藏起来的东西能不能出来
    async function hoverTest(p, w, steps, where) {
      const out = [];
      await p.goto(pageUrl, true);
      await p.runSteps(steps);
      const cases = await p.call('hoverCases');
      for (const c of cases) {
        await p.goto(pageUrl, true);
        await p.runSteps(steps);
        await p.call('stripHover');
        const pos = await p.call('hoverTarget', c);
        if (!pos) continue;
        await p.tap(pos.x, pos.y);
        await sleep(500);
        let ok = false;
        try { ok = await p.call('hoverRevealed', c); } catch { ok = false; } // 点了以后跳走了也算没打开
        if (!ok) out.push({ type: 'hover', sel: c.sel, text: c.label, rect: null, where, detail: `「${c.targSel}」只有鼠标悬停才出现，手指点了也出不来` });
      }
      return out;
    }

    // ------------------------------------------------ 写报告
    let total = 0;
    for (const w of touchWidths) for (const [t] of TYPES) total += report.widths[w].counts[t];
    const deskBad = report.desktop && report.desktop.compare.filter(c => c.changed);
    report.total = total;
    report.desktopChanged = !!(deskBad && deskBad.length);
    report.pass = total === 0 && !report.desktopChanged && !(report.desktop && report.desktop.noBaseline);
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

    const L = [];
    L.push('# 手机适配检查报告', '', `页面：${pageUrl}`, `时间：${new Date().toLocaleString('zh-CN')}`, '');
    if (report.pass) L.push('**结论：全部通过。** 别忘了自己打开截图再看一遍：脚本只能查出能量化的问题，好不好看要靠眼睛。');
    else L.push(`**结论：不合格。** 手机/平板上还有 ${total} 处问题${report.desktopChanged ? '，电脑版也和原来不一样了' : ''}${report.desktop?.noBaseline ? '；没有电脑版底图，没法确认电脑版有没有被改坏（改之前先跑 --save-baseline）' : ''}。`);
    L.push('', `| 检查项 | ${touchWidths.map(w => `${w}`).join(' | ')} |`, `| --- | ${touchWidths.map(() => '---').join(' | ')} |`);
    for (const [t, name] of TYPES) L.push(`| ${name} | ${touchWidths.map(w => report.widths[w].counts[t] || '✓').join(' | ')} |`);
    if (report.desktop) {
      L.push('', `**电脑版（${desktopW}）有没有被改动：**`);
      if (report.desktop.noBaseline) L.push('- 没有底图，没法比。下次改之前先运行一次 `--save-baseline`，或者用 `--baseline 原版页面`。');
      for (const c of report.desktop.compare) {
        if (c.skipped) L.push(`- ${c.name}：跳过（${c.skipped}）`);
        else if (c.changed) L.push(`- ${c.name}：**变了**，${(c.ratio * 100).toFixed(2)}% 的像素不一样${c.detail ? '，' + c.detail : ''}。看 ${c.file || ''}（红色是变了的地方）`);
        else if (c.slight) L.push(`- ${c.name}：基本没变（有极少量像素差异，看 ${c.file}）`);
        else L.push(`- ${c.name}：没变 ✓`);
      }
    }
    const infos = touchWidths.flatMap(w => report.widths[w].infos.map(i => ({ ...i, w })));
    if (infos.length) {
      L.push('', '**提醒（不算不合格）：** 下面这些区域在手机上要左右滑着看。数据很多、必须横向对比的大表可以这样做；其他内容最好改成上下排。');
      const uniq = new Map(); for (const i of infos) { const k = i.sel; if (!uniq.has(k)) uniq.set(k, []); uniq.get(k).push(i.w); }
      for (const [k, ws] of uniq) L.push(`- ${k}（${ws.join('/')}）`);
    }
    if (touchWidths.some(w => report.widths[w].rootHides)) L.push('', '**注意：** 页面用了 `overflow-x: hidden` 把超出的部分藏起来了。藏起来不等于修好：超出的内容在手机上看不到。');
    L.push('', '## 截图（红框编号对应下面的问题）', '');
    if (report.desktop) L.push(`- ${desktopW}：${report.desktop.files.join('、')}${report.desktop.compare.filter(c => c.file).map(c => '、' + c.file).join('')}`);
    for (const w of touchWidths) {
      const e = report.widths[w];
      L.push(`- ${w}：${e.files.join('、')}${e.states.map(s => s.error ? `、（${s.name}：打不开）` : s.skipped ? `、（${s.name}：跳过）` : '、' + s.file + `（${s.name}）`).join('')}`);
    }
    L.push('', '## 问题明细');
    for (const w of touchWidths) {
      const e = report.widths[w];
      if (!e.problems.length) { L.push('', `### ${w}px：没有问题`); continue; }
      L.push('', `### ${w}px`);
      const name = Object.fromEntries(TYPES);
      for (const pr of e.problems) {
        if (pr.type === 'missing') continue;
        L.push(`${pr.n}. [${name[pr.type]}] \`${pr.sel || '-'}\`${pr.text ? `「${pr.text}」` : ''} ${pr.detail}${pr.where !== 'page' ? `（${pr.where}）` : ''}${pr.screen ? ` → ${pr.screen}` : ''}`);
      }
      const miss = e.problems.filter(x => x.type === 'missing');
      if (miss.length) L.push(`- [${name.missing}] 共 ${miss.length} 处：${miss.slice(0, 30).map(x => `「${x.text}」`).join('')}${miss.length > 30 ? '……' : ''}（如果是收进了菜单或折叠区，请在 mobile-check.json 里加上打开它的步骤）`);
    }
    fs.writeFileSync(path.join(outDir, 'report.md'), L.join('\n') + '\n');

    // 终端里的简短结果
    console.log(`\n手机适配检查：${pageUrl}`);
    console.log(['检查项'.padEnd(18, '　'), ...touchWidths.map(w => String(w).padStart(6))].join(''));
    for (const [t, name] of TYPES) console.log([name.padEnd(18, '　'), ...touchWidths.map(w => String(report.widths[w].counts[t]).padStart(6))].join(''));
    if (report.desktop) {
      const c0 = report.desktop.compare;
      console.log(`电脑版（${desktopW}）：${report.desktop.noBaseline ? '没有底图，没法比' : c0.some(c => c.changed) ? '和原来不一样 ✗' : '没变 ✓'}`);
    }
    console.log(report.pass ? '\n结果：全部通过 ✓' : `\n结果：不合格（${total} 处问题${report.desktopChanged ? '，电脑版有改动' : ''}）`);
    console.log(`报告：${path.join(outDir, 'report.md')}`);
    console.log(`截图：${outDir}`);
    return report;
}

// 多个页面时，在最外层写一份总表
function writeCombined(results) {
  const tw = opt.widths.filter(isTouch);
  const L = ['# 手机适配检查总表', '', `时间：${new Date().toLocaleString('zh-CN')}`, ''];
  const allPass = results.every(r => r.pass);
  L.push(allPass ? '**结论：所有页面全部通过。** 每个页面的截图也要打开看一遍。' : `**结论：不合格。** ${results.filter(r => !r.pass).length} 个页面还有问题，详细看各页面文件夹里的 report.md。`, '');
  L.push(`| 检查项（${tw.join('+')} 加起来） | ${results.map(r => pageFile(r.page)).join(' | ')} |`, `| --- |${results.map(() => ' --- |').join('')}`);
  for (const [t, name] of TYPES) L.push(`| ${name} | ${results.map(r => tw.reduce((s, w) => s + (r.widths[w]?.counts[t] || 0), 0) || '✓').join(' | ')} |`);
  L.push(`| 电脑版有没有被改动 | ${results.map(r => !r.desktop ? '-' : r.desktop.noBaseline ? '没有底图' : r.desktopChanged ? '**变了**' : '没变').join(' | ')} |`);
  L.push('', '各页面的报告和截图：', '', ...results.map(r => `- ${pageFile(r.page)}：${pageKey(r.page)}/report.md`));
  fs.writeFileSync(path.join(rootOut, 'report.md'), L.join('\n') + '\n');
  console.log(`\n========== 总表 ==========`);
  for (const r of results) console.log(`${pageFile(r.page).padEnd(28)} ${r.pass ? '全部通过 ✓' : `不合格（${r.total} 处问题${r.desktopChanged ? '，电脑版有改动' : ''}）`}`);
  console.log(`总表：${path.join(rootOut, 'report.md')}`);
}

main().then(() => {
  // 万一还有东西挂着，输出写完后强制退出
  setTimeout(() => process.exit(process.exitCode ?? 0), 1500).unref();
});
