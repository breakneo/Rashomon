/**
 * 为《罗生门》卷宗肆：秦 · 《沙丘之谋》生成专属 70s 纯器乐循环背景音乐
 * - 使用 Google Lyria 3 Pro (lyria-3-pro-preview)
 * - 输出：public/audio/bgm/c4_bgm_loop.mp3（-18 LUFS 统一响度 + 首尾淡入淡出）
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'audio', 'bgm');
fs.mkdirSync(OUT_DIR, { recursive: true });

const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

const FORCE = process.argv.includes('--force');
const OUT_MP3 = path.join(OUT_DIR, 'c4_bgm_loop.mp3');

if (!FORCE && fs.existsSync(OUT_MP3) && fs.statSync(OUT_MP3).size > 200000) {
  console.log('SKIP c4_bgm_loop.mp3 (already exists)');
  process.exit(0);
}

const PROMPT =
  'Pure instrumental ancient Qin Dynasty imperial intrigue and desert palace mystery soundtrack (210 BC Shaqiu Palace conspiracy). ' +
  'STRICTLY NO vocals, NO singing, NO humming, NO chanting, NO lyrics. ' +
  'Solemn resonant ancient bronze bianzhong chime bells, dark brooding low guqin and se zither plucks in D minor pentatonic, ' +
  'haunting mournful clay xun ocarina flute melody, deep muted Qin war drum heartbeat pulse, subtle dry summer night wind ambiance, ' +
  'tense cinematic historical courtroom conspiracy underscore, ominous imperial gravitas, 68 BPM.';

const MODELS = ['lyria-3-pro-preview', 'lyria-3.5', 'lyria-3-clip-preview'];

let done = false;
for (const model of MODELS) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;
  console.log(`Generating c4_bgm_loop.mp3 via ${model}...`);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }] }],
        generationConfig: { responseModalities: ['AUDIO'] },
      }),
    });
    if (!resp.ok) {
      const errText = (await resp.text()).slice(0, 260);
      console.warn(`  ${model} HTTP ${resp.status}: ${errText}`);
      continue;
    }
    const json = await resp.json();
    const parts = json?.candidates?.[0]?.content?.parts || [];
    const audioPart = parts.find((p) => p?.inlineData?.data)?.inlineData;
    if (!audioPart) {
      console.warn(`  ${model} returned no audio inlineData`);
      continue;
    }
    const buf = Buffer.from(audioPart.data, 'base64');
    const mime = audioPart.mimeType || 'audio/mpeg';
    const ext = mime.includes('wav') ? 'wav' : mime.includes('pcm') || mime.includes('L16') ? 'pcm' : 'mp3';
    const tmpRaw = path.join(os.tmpdir(), `lyria_c4_${Date.now()}.${ext}`);
    fs.writeFileSync(tmpRaw, buf);
    const inputArgs = ext === 'pcm' ? ['-f', 's16le', '-ar', '48000', '-ac', '2', '-i', tmpRaw] : ['-i', tmpRaw];
    let dur = 70;
    if (ext !== 'pcm') {
      try {
        dur =
          parseFloat(
            execFileSync('ffprobe', [
              '-v', 'error', '-show_entries', 'format=duration',
              '-of', 'default=noprint_wrappers=1:nokey=1', tmpRaw,
            ])
              .toString()
              .trim()
          ) || 70;
      } catch {
        dur = 70;
      }
    }
    const clipDur = Math.min(dur, 70);
    const fadeOutStart = Math.max(2, clipDur - 2.4);
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      ...inputArgs,
      '-t', clipDur.toFixed(2),
      '-af', `loudnorm=I=-18:TP=-2:LRA=11,afade=t=in:st=0:d=1.4,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2.4`,
      '-ar', '44100', '-ac', '2', '-b:a', '96k',
      OUT_MP3,
    ]);
    fs.unlinkSync(tmpRaw);
    const kb = (fs.statSync(OUT_MP3).size / 1024).toFixed(1);
    console.log(`OK c4_bgm_loop.mp3 via ${model} (raw=${dur.toFixed(1)}s -> loop=${clipDur.toFixed(1)}s, ${kb}KB, mime=${mime})`);
    done = true;
    break;
  } catch (err) {
    console.warn(`  ${model} error:`, err?.message || err);
  }
}

if (!done) {
  console.error('FAILED to generate c4_bgm_loop.mp3 on all Lyria models');
  process.exit(1);
}
