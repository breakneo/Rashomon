/**
 * 离线预烘焙《烛影斧声》全部 24 条固定卡片 24kHz Kokoro 纯男声 MP3
 * 输出至 public/audio/voice/*.mp3 并生成 src/audio/staticVoiceMap.ts 映射表，
 * 让点击任意证词/物证卡在魔搭创空间与 EdgeOne 上均实现 < 80ms 零延迟高清播放。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractSpokenText } from '../server/audioCore.mjs';
import { synthesizeLocalSpeech } from '../server/localTts.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'audio', 'voice');
fs.mkdirSync(OUT_DIR, { recursive: true });

// 全部 24 条固定证词、改口证词、解锁密档与御案物证（与 src/cases/zhuying.ts 逐字一致）
const ITEMS = [
  // 11 条初始证词
  { id: 'slip_j1', npcId: 'jia', text: '“官家（太祖）亲自召晋王入万岁殿饮酒，屏退左右也是官家的意思，王府绝无逾矩。”' },
  { id: 'slip_j2', npcId: 'jia', text: '“屏风后烛影晃动，是官家酒酣托付社稷，晋王惶恐起身推辞罢了。”' },
  { id: 'slip_j3', npcId: 'jia', text: '“亥时二刻，晋王已空手踏雪出东华门回府，从头到尾没碰过那柄柱斧。”' },
  { id: 'slip_j4', npcId: 'jia', text: '“直到子时王继恩来王府叩门，晋王才知道官家驾崩，此前一直在府中。”' },
  { id: 'slip_w1', npcId: 'wang', text: '“老奴守在风雪回廊里，只听见殿里举杯说话，按宫规不敢偷看一眼。”' },
  { id: 'slip_w2', npcId: 'wang', text: '“窗纸上有人影起身避让，接着听见柱斧戳地两声，官家说了句‘好做’。”' },
  { id: 'slip_w3', npcId: 'wang', text: '“娘娘命老奴去请皇子入宫，雪深路滑走错了岔道，老奴就直接去了晋王府。”' },
  { id: 'slip_s1', npcId: 'shen', text: '“戌时三刻卑职在东华门值守，亲眼看见晋王的仪仗被悄悄遣散了大半，只留几名亲随。”' },
  { id: 'slip_s2', npcId: 'shen', text: '“风雪大，听不清殿里说什么。只见太医急急赶来，却被一道死令拦在廊外——那道令是谁下的，卑职不敢说。”' },
  { id: 'slip_s3', npcId: 'shen', text: '“亥时二刻雪地里脚印凌乱，有个满身酒气的高大身影没往宫门走，反而折回了偏殿。”' },
  { id: 'slip_s4', npcId: 'shen', text: '“子时前东华门换防一切照旧，卑职只是按兵部的常规手令办事。”' },
  // 1 条解锁密档
  {
    id: 'slip_w4_secret',
    npcId: 'wang',
    text: '“王府既然把锅甩给老奴，老奴也不瞒了。这是娘娘手谕的残角——娘娘召的是皇子德芳！老奴一出殿门，就被晋王府的亲随拦在雪道上。”',
  },
  // 9 条改口后证词
  {
    id: 'rev_jia_axe',
    npcId: 'jia',
    text: '“……墨迹确是殿下扶起滑落的柱斧时沾上的，可殿下随手就交给了王继恩收着！斧子落进雪里，该问那老太监。”',
  },
  {
    id: 'rev_wang_axe',
    npcId: 'wang',
    text: '“老奴从没碰过那柄斧子！老奴从窗缝里看得清清楚楚——是殿下握着柱斧从屏风后出来的。”',
  },
  {
    id: 'rev_jia_gate',
    npcId: 'jia',
    text: '“门簿没有签押，是因为殿下不胜酒力，亥时二刻在偏殿醒酒，并没有马上出东华门。”',
  },
  {
    id: 'rev_jia_shen3',
    npcId: 'jia',
    text: '“……沈校尉看见的人影确是殿下。殿下怕官家醒来要人，就折回偏殿歇着了。”',
  },
  {
    id: 'rev_wang_edict',
    npcId: 'wang',
    text: '“不是走错路！老奴一出殿门就被晋王府的亲随拦住，硬把老奴‘请’到了晋王跟前。”',
  },
  {
    id: 'rev_shen_gate',
    npcId: 'shen',
    text: '“簿子骗不了人……提前换门钥不是兵部的令，是贾长史派人送来的私令，连拦太医也是同一道令。”',
  },
  {
    id: 'rev_jia_shen4',
    npcId: 'jia',
    text: '“……王继恩不是来王府叩门，是在偏殿阶下找到殿下的。”',
  },
  {
    id: 'rev_jia_gate4',
    npcId: 'jia',
    text: '“门簿上没有殿下出宫的记录……殿下子时确实还在宫中。”',
  },
  {
    id: 'rev_shen_wang',
    npcId: 'wang',
    text: '“老奴……确实看见晋王府的亲随抬手让太医候着，老奴不敢多嘴。”',
  },
  // 3 条御案物证
  {
    id: 'ev_axe',
    npcId: 'narrator',
    text: '雪地柱斧印痕。万岁殿檐下的积雪里留有柱斧斧柄的压痕，斧柄上擦出晋王府专用的徽州松烟墨。',
  },
  {
    id: 'ev_gate',
    npcId: 'narrator',
    text: '东华门更漏簿。宫门值守簿明载：亥时二刻至子时初刻，东华门没有晋王出宫的签押；门钥比惯例早换了半个时辰。',
  },
  {
    id: 'ev_edict',
    npcId: 'narrator',
    text: '未盖玺印的残诏。御案上一张墨迹未干的残诏，没有盖传国玉玺，写受诏皇子名字的地方恰好被打翻的酒浸透晕开。',
  },
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-voice-'));
const mapEntries = {};
let totalBytes = 0;

try {
  for (let i = 0; i < ITEMS.length; i++) {
    const it = ITEMS[i];
    const t0 = Date.now();
    const res = await synthesizeLocalSpeech({ text: it.text, npcId: it.npcId, mood: 'calm' });
    if (!res.ok) throw new Error(`合成失败 ${it.id}: ${res.reason}`);
    const wavPath = path.join(tmpDir, `${it.id}.wav`);
    const mp3Path = path.join(OUT_DIR, `${it.id}.mp3`);
    fs.writeFileSync(wavPath, res.audioBuffer);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wavPath, '-ar', '24000', '-ac', '1', '-b:a', '48k', mp3Path]);
    const size = fs.statSync(mp3Path).size;
    totalBytes += size;
    const key = `${it.npcId}:${extractSpokenText(it.text).slice(0, 220)}`;
    mapEntries[key] = `/audio/voice/${it.id}.mp3`;
    console.log(`[${i + 1}/${ITEMS.length}] ${it.id}.mp3 (${(size / 1024).toFixed(1)}KB) in ${Date.now() - t0}ms`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const tsContent = `/** 由 scripts/prebake_voices.mjs 生成的 24kHz Kokoro 固定卡片语音映射（零服务端耗时） */\nexport const STATIC_VOICE_MAP: Record<string, string> = ${JSON.stringify(mapEntries, null, 2)};\n`;
fs.writeFileSync(path.join(ROOT, 'src', 'audio', 'staticVoiceMap.ts'), tsContent);
console.log(`DONE! 24 MP3s generated, total ${(totalBytes / 1024).toFixed(1)} KB`);
