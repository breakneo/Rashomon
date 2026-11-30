/**
 * 无头 Chrome 走查脚本：首页 → 开场 → 卷首 → 交互式 7 步新手引导 → 对质（完美路径 4 步）→ 成卷 → 结局
 * 覆盖桌面 1440×900、手机 390×844、HUAWEI Pura X 横竖双态（660×520 / 480×720），并校验引导气泡与称谓浮卡不越界、无横向溢出。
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

async function withChrome(width, height, mobile, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-qa-'));
  const port = 9400 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  try {
    const c = await cdpConnect(port);
    await c.send('Page.enable');
    await c.send('Runtime.enable');
    await c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
    const ev = async (expr) => (await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
    const shot = async (label, name, errors) => {
      const r = await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, captureBeyondViewport: false });
      fs.writeFileSync(path.join(OUT, `${label}_${name}.jpg`), Buffer.from(r.result.data, 'base64'));
      const ok = await ev('document.documentElement.scrollWidth <= window.innerWidth + 1');
      if (!ok) errors.push(`${name}: 横向溢出`);
    };
    const clickText = (t) => ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.replace(/\\s/g,'').includes(${JSON.stringify(t)})); if (b) { b.click(); return true; } return false; })()`);
    const clickSel = (s) => ev(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (e) { e.click(); return true; } return false; })()`);
    const pickSlip = async (summary) => {
      await ev(`(() => {
        const tabs = document.querySelector('.mobile-tabs');
        if (!tabs || getComputedStyle(tabs).display === 'none') return;
        const target = [...document.querySelectorAll('.slip, .ev')].find(x => x.textContent.includes(${JSON.stringify(summary)}));
        if (!target) return;
        const row = target.closest('.row');
        if (row) {
          const name = row.querySelector('.npc-name strong')?.textContent;
          const tab = [...document.querySelectorAll('.mobile-tab')].find(b => b.textContent.includes(name));
          if (tab) tab.click();
        } else if (target.closest('.evidence')) {
          const tab = [...document.querySelectorAll('.mobile-tab')].find(b => b.textContent.includes('物证'));
          if (tab) tab.click();
        }
      })()`);
      await sleep(120);
      return ev(`(() => { const b = [...document.querySelectorAll('.slip, .ev')].find(x => x.textContent.includes(${JSON.stringify(summary)})); if (b) { b.click(); return true; } return false; })()`);
    };

    const verifyTourStep = async (stepName, errors) => {
      await sleep(340);
      const box = await ev(`(() => {
        const card = document.querySelector('.tour-card');
        if (!card) return null;
        const r = card.getBoundingClientRect();
        const act = card.querySelector('.tour-actions')?.getBoundingClientRect();
        const spot = document.querySelector('.tour-spot')?.getBoundingClientRect();
        return {
          top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right),
          actBottom: act ? Math.round(act.bottom) : -1,
          spotW: spot ? Math.round(spot.width) : 0, spotH: spot ? Math.round(spot.height) : 0,
          winW: window.innerWidth, winH: window.innerHeight,
          title: card.querySelector('h4')?.textContent || '',
        };
      })()`);
      if (!box || box.top < 2 || box.bottom > box.winH - 2 || box.left < 2 || box.right > box.winW - 2 || box.spotW === 0) {
        errors.push(`新手引导[${stepName}]越界或无高亮: ${JSON.stringify(box)}`);
      }
      return box;
    };

    await fn({ c, ev, shot, clickText, clickSel, pickSlip, verifyTourStep });
    c.close();
  } finally {
    chrome.kill('SIGKILL');
    await sleep(200);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

async function run(label, width, height, mobile) {
  const errors = [];
  await withChrome(width, height, mobile, async ({ c, ev, shot, clickText, clickSel, pickSlip, verifyTourStep }) => {
    await c.send('Page.navigate', { url: URL });
    await sleep(2200);
    await shot(label, '01_home', errors);
    await clickText('启卷');
    await sleep(1800);
    await shot(label, '02_opening', errors);
    await clickText('跳过');
    await sleep(800);
    await shot(label, '03_briefing', errors);
    await clickText('开始勘问');
    await sleep(600);

    // 完整校验 7 步新手引导 + 选好第一组试玩
    await verifyTourStep('step1', errors);
    await shot(label, '04_tour_step1', errors);
    for (let s = 2; s <= 7; s++) {
      await clickText('下一步');
      await verifyTourStep(`step${s}`, errors);
      if (s === 5) await shot(label, '04_tour_step5', errors);
      if (s === 7) await shot(label, '04_tour_step7', errors);
    }
    const starterOk = await clickText('选好第一组试玩');
    if (!starterOk) errors.push('新手引导末步未找到“选好第一组试玩”按钮');
    await sleep(300);

    // 校验顶栏按钮、配音开关实时切换、以及底部语音麦标可见且未溢出
    await clickText('配音开');
    await sleep(120);
    const voiceOffOk = await ev(`[...document.querySelectorAll('.top-tools button')].some(b => b.textContent.includes('配音关'))`);
    await clickText('配音关');
    await sleep(120);
    const voiceOnOk = await ev(`[...document.querySelectorAll('.top-tools button')].some(b => b.textContent.includes('配音开'))`);
    const uiCheck = await ev(`(() => {
      const mic = document.querySelector('.dock-mic');
      const mr = mic?.getBoundingClientRect();
      const tools = [...document.querySelectorAll('.top-tools button')].map(b => b.getBoundingClientRect());
      const topRowOk = tools.every(r => r.right <= window.innerWidth + 1 && r.top < 75);
      const selectedCount = document.querySelectorAll('.dock-slot.on').length;
      return {
        micOk: Boolean(mr && mr.width >= 24 && mr.right <= window.innerWidth),
        topRowOk,
        selectedCount,
      };
    })()`);
    if (!voiceOffOk || !voiceOnOk || !uiCheck?.micOk || !uiCheck?.topRowOk || uiCheck?.selectedCount !== 2) {
      errors.push(`引导后 UI 状态校验失败: voiceOffOk=${voiceOffOk} voiceOnOk=${voiceOnOk} ${JSON.stringify(uiCheck)}`);
    }
    await shot(label, '04_board', errors);

    // 清空引导预选卡后再测词条浮卡（手机端）与四步连环破局
    await clickSel('.dock-slot.on'); await sleep(100);
    await clickSel('.dock-slot.on'); await sleep(100);

    if (mobile) {
      await pickSlip('王继恩叩府才知驾崩');
      await sleep(200);
      await ev(`(() => {
        const g = [...document.querySelectorAll('.reader .gloss')].find(x => x.textContent.includes('官家') || x.textContent.includes('晋王'));
        if (g) g.click();
      })()`);
      await sleep(200);
      const tipBox = await ev(`(() => {
        const p = document.querySelector('.gloss-pop');
        if (!p) return null;
        const r = p.getBoundingClientRect();
        return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), winW: window.innerWidth, winH: window.innerHeight };
      })()`);
      if (!tipBox || tipBox.left < 8 || tipBox.right > tipBox.winW - 8 || tipBox.top < 0 || tipBox.bottom > tipBox.winH) {
        errors.push(`称谓注释气泡越界或未弹出: ${JSON.stringify(tipBox)}`);
      }
      await shot(label, '04_gloss_tip', errors);
      await clickSel('.gloss-pop');
      await sleep(120);
      await clickSel('.dock-slot.on');
      await sleep(120);
    }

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
      if (i === 0) await shot(label, '05_cutscene', errors);
      await clickSel('.cut'); await sleep(200); await clickSel('.cut'); await sleep(900);
      if (i === 0) await shot(label, '06_after_first', errors);
    }
    await shot(label, '07_after_all', errors);
    await clickText('落笔');
    await sleep(800);
    await ev(`(() => { const labels=[...document.querySelectorAll('.verdict-opts label')]; ['晋王当夜没有出宫','晋王曾亲手握着柱斧','召的是皇子德芳','贾琰以晋王府私令安排'].forEach(t=>{const l=labels.find(x=>x.textContent.includes(t)); if(l) l.click();}); })()`);
    await sleep(400);
    await shot(label, '08_verdict', errors);
    await clickText('落印成卷');
    await sleep(4200);
    await shot(label, '09_ending', errors);
    await ev('window.scrollTo(0, document.body.scrollHeight)');
    await sleep(800);
    await shot(label, '10_ending_compare', errors);
    const ending = await ev(`document.querySelector('.compare-head strong')?.textContent`);
    console.log(label, 'ending:', ending, 'errors:', errors.length ? errors : 'none');
    if (errors.length) process.exitCode = 1;
  });
}

async function runPuraCutscene(label, width, height) {
  const errors = [];
  await withChrome(width, height, true, async ({ c, ev, shot, clickText, pickSlip, verifyTourStep }) => {
    await c.send('Page.navigate', { url: URL });
    await sleep(1600);
    await clickText('启卷');
    await sleep(400);
    await clickText('跳过');
    await sleep(600);
    const briefCheck = await ev(`(() => {
      const htmlOx = getComputedStyle(document.documentElement).overflowX;
      const bodyOx = getComputedStyle(document.body).overflowX;
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('开始勘问'));
      if (btn) btn.scrollIntoView({ behavior: 'instant', block: 'center' });
      const r = btn?.getBoundingClientRect();
      return {
        ok: htmlOx === 'visible' && bodyOx === 'visible' && Boolean(r) && r.bottom <= window.innerHeight + 2 && r.top >= 0,
        htmlOx, bodyOx, btnBottom: r ? Math.round(r.bottom) : -1, winH: window.innerHeight,
      };
    })()`);
    if (!briefCheck?.ok) errors.push(`Pura X 玩法页滚动/按钮校验失败: ${JSON.stringify(briefCheck)}`);
    await shot(label, '03_briefing', errors);
    await clickText('开始勘问');
    await sleep(500);
    await verifyTourStep('purax_step1', errors);
    await shot(label, '04_tour', errors);
    await clickText('选好第一组试玩'); // actually step 7 has starter; skip here
    await clickText('跳过引导');
    await sleep(300);

    await pickSlip('晋王空手出宫回府');
    await pickSlip('雪地柱斧印痕');
    await clickText('对质');
    await sleep(3600);
    const metrics = await ev(`(() => {
      const cut = document.querySelector('.cut');
      const dlg = document.querySelector('.cut-dialogue');
      const btn = document.querySelector('.cut-hint-btn');
      if (!cut || !dlg || !btn) return { ok: false, reason: 'missing cut elements' };
      const oy = getComputedStyle(cut).overflowY;
      const canScroll = cut.scrollHeight > cut.clientHeight;
      cut.scrollTop = cut.scrollHeight;
      const scrolled = !canScroll || cut.scrollTop > 0;
      const dr = dlg.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      return {
        ok: oy === 'auto' && scrolled && dr.width > 80 && dr.height > 20 && dr.left >= 0 && dr.right <= window.innerWidth + 1 && br.bottom <= window.innerHeight + 2,
        oy, btnBottom: Math.round(br.bottom), winH: window.innerHeight,
      };
    })()`);
    await shot(label, '05_cutscene', errors);
    if (!metrics?.ok) errors.push(`Pura X 过场校验失败: ${JSON.stringify(metrics)}`);
    console.log(label, 'brief:', JSON.stringify(briefCheck), 'cut:', JSON.stringify(metrics), 'errors:', errors.length ? errors : 'none');
    if (errors.length) process.exitCode = 1;
  });
}

async function runSealedEnding() {
  const errors = [];
  await withChrome(1440, 900, false, async ({ c, ev, shot, clickText }) => {
    await c.send('Page.navigate', { url: URL });
    await sleep(1600);
    await clickText('启卷');
    await sleep(400);
    await clickText('跳过');
    await sleep(500);
    await clickText('开始勘问');
    await sleep(500);
    await clickText('跳过引导');
    await sleep(300);
    await clickText('落笔');
    await sleep(600);
    await ev(`(() => {
      [...document.querySelectorAll('.verdict-item')].forEach(item => {
        const l = [...item.querySelectorAll('.verdict-opts label')].find(x => x.textContent.includes('记为存疑'));
        if (l) l.click();
      });
    })()`);
    await sleep(300);
    await clickText('落印成卷');
    await sleep(4200);
    await ev(`document.querySelector('.compare')?.scrollIntoView({ behavior: 'instant', block: 'start' })`);
    await sleep(500);
    await shot('desktop', '11_sealed_ending', errors);
    const check = await ev(`(() => {
      const txt = document.body.innerText;
      const leaks = ['留在宫中偏殿', '亲手握着柱斧', '被晋王府亲随拦下', '晋王府私令安排', '而非被拦'].filter(k => txt.includes(k));
      const score = document.querySelector('.compare-head strong')?.textContent;
      return { score, leaks, hasHint: txt.includes('尚未查明，留待再勘') };
    })()`);
    if (check.leaks.length > 0 || check.score !== '还原 0 / 4' || !check.hasHint) {
      errors.push(`残卷封存防剧透校验失败: ${JSON.stringify(check)}`);
    }
    console.log('sealed', JSON.stringify(check), 'errors:', errors.length ? errors : 'none');
    if (errors.length) process.exitCode = 1;
  });
}

await run('desktop', 1440, 900, false);
await run('mobile', 390, 844, true);
await runPuraCutscene('purax_wide', 660, 520);
await runPuraCutscene('purax_tall', 480, 720);
await runSealedEnding();
