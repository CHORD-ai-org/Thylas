#!/usr/bin/env node
/**
 * shoot.mjs — headless-Chrome evidence capture.
 *
 * Same harness shape as ui-checks.mjs (Chrome over CDP, no npm deps) but for
 * eyes instead of assertions: drives a page through its scroll range so lazy
 * sections mount, then writes full-page and per-section PNGs.
 *
 *   node scripts/shoot.mjs <url> <outDir> [--w=1440] [--h=900] [--dpr=2]
 *                          [--full] [--sections] [--wait=1200] [--theme=dark]
 *                          [--click=selector] [--scroll=N] [--name=slug]
 *
 *   --w / --h      viewport size (default 1440x900)
 *   --dpr          device pixel ratio (default 2 → crisp type)
 *   --full         write <name>-full.png (captureBeyondViewport)
 *   --sections     write numbered viewport shots every --scroll px (default 900)
 *   --wait         settle time after load, ms (default 1200)
 *   --theme        set localStorage.theme / data-theme before load
 *   --click        click a selector once, then settle again
 *   --path         SPA route to visit after load (e.g. /files)
 *
 * Exit 0 on success, 2 on harness error.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const positional = argv.filter((a) => !a.startsWith('--'));
const flag = (name, dflt) => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return dflt;
  const eq = hit.indexOf('=');
  if (eq === -1) return true;
  /* slice, not split: an expression may contain '=' of its own. */
  return hit.slice(eq + 1);
};

const url = positional[0];
const outDir = resolve(positional[1] ?? '.workbuddy/shots');
if (!url) {
  console.error('usage: node scripts/shoot.mjs <url> <outDir> [--flags]');
  process.exit(2);
}

const W = Number(flag('w', 1440));
const H = Number(flag('h', 900));
const DPR = Number(flag('dpr', 2));
const WAIT = Number(flag('wait', 1200));
const NAME = String(flag('name', 'shot'));
const THEME = flag('theme', null);
const CLICK = flag('click', null);
/* Git Bash rewrites `--path=/files` into a Windows path before node sees it,
   so routes may be given bare ("files") and are normalised here. */
const ROUTE_RAW = flag('path', null);
const ROUTE = ROUTE_RAW && ROUTE_RAW !== true
  ? (/^([a-z]+:|\/)/i.test(ROUTE_RAW) ? ROUTE_RAW : `/${ROUTE_RAW}`)
  : null;
const STRIDE = Number(flag('scroll', Math.round(H * 0.92)));
const wantFull = Boolean(flag('full', false));
const wantSections = Boolean(flag('sections', false));

mkdirSync(outDir, { recursive: true });

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].filter(Boolean).find((p) => existsSync(p));

if (!CHROME) {
  console.error('No Chrome/Edge binary found. Set CHROME_PATH.');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9400 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'thylas-shoot-'));
const chrome = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-color-profile=srgb',
  '--font-render-hinting=none',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  `--window-size=${W},${H}`,
  'about:blank',
], { stdio: 'ignore' });

const cleanup = () => { try { chrome.kill(); } catch {} };
process.on('exit', cleanup);

let page = null;
for (let i = 0; i < 60 && !page; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    page = list.find((t) => t.type === 'page') ?? null;
  } catch { await sleep(200); }
}
if (!page) { console.error('Chrome did not expose a page target.'); cleanup(); process.exit(2); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let msgId = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  const p = m.id && pending.get(m.id);
  if (p) { pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
});
const send = (method, params = {}) => {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { resolve: res, reject: rej }));
};
const js = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  return r.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: false });

if (THEME) {
  // Cover both conventions in use: Thylas stores prefs in `thylas:user:v1`,
  // generic pages use a bare `theme` key, and the attribute works either way.
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try{
      const t = ${JSON.stringify(THEME)};
      const K = 'thylas:user:v1';
      const env = JSON.parse(localStorage.getItem(K) || '{}');
      env.version = 1; env.prefs = Object.assign({}, env.prefs, { theme: t });
      localStorage.setItem(K, JSON.stringify(env));
      localStorage.setItem('theme', t);
      document.documentElement.setAttribute('data-theme', t);
    }catch(e){}`,
  });
}

const t0 = Date.now();
await send('Page.navigate', { url });
// network idle or 25s, whichever first
for (let i = 0; i < 125; i++) {
  const ready = await js('document.readyState === "complete"');
  if (ready) break;
  await sleep(200);
}
await sleep(WAIT);

if (ROUTE) {
  const base = new URL(url);
  const target = new URL(ROUTE, base.origin + '/').href;
  try {
    await send('Page.navigate', { url: target });
  } catch (e) {
    console.error(`route navigation failed: ${target} — ${e.message}`);
    process.exit(2);
  }
  for (let i = 0; i < 100; i++) { if (await js('document.readyState === "complete"')) break; await sleep(200); }
  await sleep(WAIT);
}

if (CLICK) {
  await js(`(()=>{const el=document.querySelector(${JSON.stringify(CLICK)}); if(el){el.click();return true;} return false;})()`);
  await sleep(WAIT);
}

// Settle webfonts so type is measured in its final face, not fallback.
await js('document.fonts && document.fonts.ready.then(()=>true)').catch(() => {});
await sleep(300);

const shot = async (file, opts = {}) => {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!opts.beyond, ...opts.clip ? { clip: opts.clip } : {} });
  writeFileSync(join(outDir, file), Buffer.from(r.data, 'base64'));
  return file;
};

const metrics = await send('Page.getLayoutMetrics');
const pageH = Math.ceil(metrics.cssContentSize.height);
const pageW = Math.ceil(metrics.cssContentSize.width);

if (wantFull) {
  // Walk the page so IntersectionObserver-gated sections paint before we capture.
  const steps = Math.min(40, Math.ceil(pageH / H));
  for (let i = 0; i < steps; i++) {
    await js(`window.scrollTo(0, ${i * H})`);
    await sleep(160);
  }
  await js('window.scrollTo(0, 0)');
  await sleep(400);
  // Chrome caps a single capture near 16384px; stitch in viewport-height bands.
  if (pageH <= 14000) {
    await shot(`${NAME}-full.png`, { beyond: true, clip: { x: 0, y: 0, width: pageW, height: pageH, scale: 1 } });
  } else {
    const bands = Math.ceil(pageH / H);
    for (let i = 0; i < bands; i++) {
      await js(`window.scrollTo(0, ${i * H})`);
      await sleep(220);
      await shot(`${NAME}-band${String(i).padStart(2, '0')}.png`);
    }
    await js('window.scrollTo(0, 0)');
  }
}

if (wantSections) {
  let idx = 0;
  for (let y = 0; y < pageH; y += STRIDE) {
    await js(`window.scrollTo(0, ${y})`);
    await sleep(300);
    await shot(`${NAME}-s${String(idx).padStart(2, '0')}.png`);
    idx++;
    if (idx > 60) break;
  }
  await js('window.scrollTo(0, 0)');
}

/* --mouse=x,y dispatches one real click, the way a person would. */
const mouse = flag('mouse', null);
if (typeof mouse === 'string') {
  const [x, y] = mouse.split(',').map(Number);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(400);
}

/* --type="text" writes into the focused field the way a person would: through
   the native value setter, so a controlled React input actually updates. */
const typeText = flag('type', null);
if (typeof typeText === 'string') {
  await js(`(() => {
    const el = document.activeElement;
    if (!el || !('value' in el)) return false;
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(typeText)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(300);
}

/* --eval="expr" prints one expression and exits: the fastest way to ask a
   rendered page a question without a browser devtools session. */
const evalExpr = flag('eval', null);
if (typeof evalExpr === 'string') {
  const value = await js(evalExpr);
  console.log(JSON.stringify(value, null, 2));
  cleanup();
  ws.close();
  process.exit(0);
}

/* --clip=x,y,w,h crops exactly, at 1:1 device pixels: the only honest way to
   compare two pages' craft without a downscale hiding it. */
const clipArg = flag('clip', null);
if (typeof clipArg === 'string') {
  const [x, y, w, h] = clipArg.split(',').map(Number);
  await js(`window.scrollTo(0, 0)`);
  await sleep(200);
  await shot(`${NAME}-clip.png`, { clip: { x, y, width: w, height: h, scale: 1 } });
}

if (!wantFull && !wantSections && typeof clipArg !== 'string') await shot(`${NAME}.png`);

// A compact design report next to the pixels: what the page actually is.
const report = await js(`(() => {
  const cs = (el, p) => el ? getComputedStyle(el)[p] : null;
  const body = document.body;
  const root = document.documentElement;
  const pick = (sel) => document.querySelector(sel);
  const headings = [...document.querySelectorAll('h1,h2,h3')].slice(0, 12).map(h => {
    const s = getComputedStyle(h);
    return { tag: h.tagName, text: (h.innerText || '').trim().slice(0, 70),
      font: s.fontFamily.split(',')[0], size: s.fontSize, weight: s.fontWeight,
      lh: s.lineHeight, ls: s.letterSpacing, color: s.color, mb: s.marginBottom };
  });
  const buttons = [...document.querySelectorAll('a[class*="rounded"],button')].slice(0, 6).map(b => {
    const s = getComputedStyle(b);
    return { text: (b.innerText || '').trim().slice(0, 30), bg: s.backgroundColor, color: s.color,
      radius: s.borderRadius, pad: s.padding, fs: s.fontSize, weight: s.fontWeight, border: s.border };
  });
  const surfaces = [...new Set([...document.querySelectorAll('section,div,header,footer')]
    .map(d => getComputedStyle(d).backgroundColor)
    .filter(c => c && c !== 'rgba(0, 0, 0, 0)'))].slice(0, 14);
  const radii = [...new Set([...document.querySelectorAll('*')].slice(0, 4000)
    .map(d => getComputedStyle(d).borderRadius).filter(r => r && r !== '0px'))].slice(0, 14);
  return {
    title: document.title,
    htmlClass: root.className, themeAttr: root.getAttribute('data-theme'),
    bodyFont: cs(body, 'fontFamily'), bodyBg: cs(body, 'backgroundColor'), bodyColor: cs(body, 'color'),
    bodySize: cs(body, 'fontSize'), bodyLH: cs(body, 'lineHeight'),
    pageW: document.documentElement.scrollWidth, pageH: ${pageH},
    sections: [...document.querySelectorAll('main > *, section')].slice(0, 24).map(s => ({
      tag: s.tagName, cls: (s.className || '').toString().slice(0, 80),
      h: Math.round(s.getBoundingClientRect().height),
      text: (s.innerText || '').trim().slice(0, 60).replace(/\\s+/g, ' '),
    })),
    headings, buttons, surfaces, radii,
    count: { nodes: document.querySelectorAll('*').length, sections: document.querySelectorAll('section').length },
  };
})()`);

writeFileSync(join(outDir, `${NAME}-report.json`), JSON.stringify(report, null, 2));
console.log(`ok ${url}  ${W}x${H}@${DPR}  page ${pageW}x${pageH}  ${Date.now() - t0}ms  -> ${outDir}`);
cleanup();
ws.close();
process.exit(0);
