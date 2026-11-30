/**
 * 无头 Chrome 走查脚本：首页 → 开场 → 卷首 → 对质（完美路径 4 步）→ 定稿 → 结局
 * 输出桌面 / 手机两套截图到 submission/qa/，并校验无横向溢出。
 * 用法：node scripts/qa_shots.mjs [url]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'submission', 'qa');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL = process.argv[2] || 'http://127.0.0.1:7860/';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cdpConnect(port) {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
        let id = 0;
        const pending = new Map();
        ws.onmessage = (e) => {
          const m = JSON.parse(String(e.data));
          if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
        };
        return {
          send: (method, params = {}) => new Promise((r) => { const i2 = ++id; pending.set(i2, r); ws.send(JSON.stringify({ id: i2, method, params })); }),
          close: () => ws.close(),
        };
      }
    } catch { /* retry */ }
    await sleep(200);
  }
  throw new Error('CDP 连接失败');
}

async function run(label, width, height, mobile) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-qa-'));
  const port = 9400 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  const errors = [];
  try {
    const c = await cdpConnect(port);
    await c.send('Page.enable');
    await c.send('Runtime.enable');
    await c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
    const ev = async (expr) => (await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
    const shot = async (name) => {
      const r = await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, captureBeyondViewport: false });
      fs.writeFileSync(path.join(OUT, `${label}_${name}.jpg`), Buffer.from(r.result.data, 'base64'));
      const ok = await ev('document.documentElement.scrollWidth <= window.innerWidth + 1');
      if (!ok) errors.push(`${name}: 横向溢出`);
    };
    const clickText = (t) => ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.replace(/\\s/g,'').includes(${JSON.stringify(t)})); if (b) { b.click(); return true; } return false; })()`);
    const clickSel = (s) => ev(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (e) { e.click(); return true; } return false; })()`);
    const pickSlip = (summary) => ev(`(() => { const b = [...document.querySelectorAll('.slip, .ev')].find(x => x.textContent.includes(${JSON.stringify(summary)})); if (b) { b.click(); return true; } return false; })()`);

    await c.send('Page.navigate', { url: URL });
    await sleep(2500);
    await shot('01_home');
    await clickText('启卷');
    await sleep(2200);
    await shot('02_opening');
    await clickText('跳过');
    await sleep(900);
    await shot('03_briefing');
    await clickText('开始勘问');
    await sleep(900);
    await shot('04_board');

    const steps = [
      ['晋王空手出宫回府', '雪地柱斧印痕'],
      ['听见柱斧戳雪两声', '扶过柱斧'],
      ['按兵部常规换门钥', '东华门更漏簿'],
      ['王继恩叩府才知驾崩', '有人带酒气折返偏殿'],
    ];
    for (let i = 0; i < steps.length; i++) {
      const [a, b] = steps[i];
      const okA = await pickSlip(a);
      const okB = await pickSlip(b);
      if (!okA || !okB) errors.push(`第${i + 1}步选卡失败：${a}/${b}`);
      await clickText('对质');
      await sleep(i === 0 ? 3500 : 3000);
      if (i === 0) await shot('05_cutscene');
      await clickSel('.cut'); await sleep(200); await clickSel('.cut'); await sleep(900);
      if (i === 0) await shot('06_after_first');
    }
    await shot('07_after_all');
    await clickText('落笔');
    await sleep(800);
    await ev(`(() => { ['a_truth','b_truth','c_truth','d_truth'].forEach(()=>{}); const labels=[...document.querySelectorAll('.verdict-opts label')]; ['晋王当夜没有出宫','晋王曾亲手握着柱斧','召的是皇子德芳','贾琰以晋王府私令安排'].forEach(t=>{const l=labels.find(x=>x.textContent.includes(t)); if(l) l.click();}); })()`);
    await sleep(400);
    await shot('08_verdict');
    await clickText('盖印定稿');
    await sleep(4500);
    await shot('09_ending');
    await ev('window.scrollTo(0, document.body.scrollHeight)');
    await sleep(800);
    await shot('10_ending_compare');
    const ending = await ev(`document.querySelector('.compare-head strong')?.textContent`);
    console.log(label, 'ending:', ending, 'errors:', errors.length ? errors : 'none');
    c.close();
  } finally {
    chrome.kill('SIGKILL');
    await sleep(200);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

await run('desktop', 1440, 900, false);
await run('mobile', 390, 844, true);
