/**
 * 启动独立无头 Chrome（不触碰任何桌面浏览器窗口）
 * 截取《罗生门》小红书专用高清竖屏图（2x Retina，3:4 黄金比例）：
 * 1) xhs_01_cover.png：手机端竖屏首页水墨宫门封面
 * 2) xhs_02_clash.png：手机端实战对质界面（贾琰改口变脸冒汗 + 实时字幕 + 吸底操作坞）
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'submission');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL = process.env.TARGET_URL || 'http://127.0.0.1:7860/';

fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForWs(port, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // retry
    }
    await sleep(200);
  }
  throw new Error('等待无头 Chrome CDP 超时');
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          ws.close();
        },
      });
    });
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
    ws.addEventListener('error', reject);
  });
}

async function run() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-shots-'));
  const port = 9333 + Math.floor(Math.random() * 400);
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--hide-scrollbars',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    const wsUrl = await waitForWs(port);
    const cdp = await createCdpClient(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // 小红书竖屏：430 x 636 @ 2x => 860 x 1272（完整呈现宫门封面与全部按钮）
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 430,
      height: 636,
      deviceScaleFactor: 2,
      mobile: true,
    });

    await cdp.send('Page.navigate', { url: URL });
    await sleep(1400);

    // 校验零横向溢出
    const overflow1 = await cdp.send('Runtime.evaluate', {
      expression: 'document.documentElement.scrollWidth <= window.innerWidth',
      returnByValue: true,
    });
    console.log('Shot 1 zero-overflow:', overflow1.result?.value);

    // 图 1：首页水墨宫门封面（3:4）
    const shot1 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const out1 = path.join(OUT_DIR, 'xhs_01_cover.png');
    fs.writeFileSync(out1, Buffer.from(shot1.data, 'base64'));
    console.log('Saved:', out1);

    // 真实点击进入游戏：启卷入局 -> 跳过开场 -> 秉烛开卷 -> 选贾琰亥时二刻 + 雪地玉斧印痕 -> 举证对质
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const btn = document.querySelector('.cover-start-btn');
        if (btn) btn.click();
      })()`,
    });
    await sleep(600);
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const skip = document.querySelector('.opening-skip');
        if (skip) skip.click();
      })()`,
    });
    await sleep(500);
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const btns = [...document.querySelectorAll('button')];
        const b = btns.find(x => x.textContent && x.textContent.includes('秉烛开卷'));
        if (b) b.click();
      })()`,
    });
    await sleep(500);

    // 点选「空手踏雪出宫回府」(贾琰 亥时二刻) + 「雪地玉斧印痕」并点击「举证对质」
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const btns = [...document.querySelectorAll('button')];
        const slip = btns.find(x => x.textContent && x.textContent.includes('空手踏雪出宫回府'));
        const ev = btns.find(x => x.textContent && x.textContent.includes('雪地玉斧印痕'));
        if (slip) slip.click();
        if (ev) ev.click();
      })()`,
    });
    await sleep(300);
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const clash = document.querySelector('.clash-submit-btn');
        if (clash) clash.click();
      })()`,
    });
    await sleep(1000);

    // 调整为 430 x 720 竖屏完整展示：顶栏 + 实时对质字幕 + 贾琰心虚冒汗改口 + 王继恩完整卡片含解锁密档
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 430,
      height: 720,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' });
    await sleep(400);

    const overflow2 = await cdp.send('Runtime.evaluate', {
      expression: 'document.documentElement.scrollWidth <= window.innerWidth',
      returnByValue: true,
    });
    console.log('Shot 2 zero-overflow:', overflow2.result?.value);

    const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const out2 = path.join(OUT_DIR, 'xhs_02_clash.png');
    fs.writeFileSync(out2, Buffer.from(shot2.data, 'base64'));
    console.log('Saved:', out2);

    cdp.close();
  } finally {
    chrome.kill('SIGKILL');
    await sleep(150);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // 忽略临时目录清理竞争
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
