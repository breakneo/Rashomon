/**
 * 卷宗伍《玄武门密档》专属 70s 循环纯器乐配乐生成脚本
 * 使用 Google lyria-3-pro-preview 生成初唐长安拂晓悬疑史诗纯器乐，自动做 -18 LUFS 响度统一与首尾平滑淡入淡出。
 * 输出：public/audio/bgm/c5_bgm_loop.mp3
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
  console.error('缺少 ~/.config/gemini/api_key');
  process.exit(1);
}

const FORCE = process.argv.includes('--force');
const OUT_MP3 = path.join(OUT_DIR, 'c5_bgm_loop.mp3');
if (!FORCE && fs.existsSync(OUT_MP3) && fs.statSync(OUT_MP3).size > 200000) {
  console.log('SKIP c5_bgm_loop.mp3 (already exists)');
  process.exit(0);
}

const PROMPT =
  'Pure instrumental traditional Chinese Early Tang dynasty Chang\'an imperial palace pre-dawn political thriller soundtrack. STRICTLY NO vocals, NO singing, NO humming, NO lyrics. Resonant Tang pipa lute plucks and tremolo, haunting deep guqin zither bass lines, mournful ancient bili reed flute and lone bamboo xiao melody in D minor pentatonic, tense low distant military war drum heartbeat pulse, subtle pre-dawn wind ambiance, cinematic historical courtroom conspiracy underscore, stately suspenseful dark atmosphere, 74 BPM.';

const MODELS = ['lyria-3-pro-preview'];

for (const model of MODELS) {
  console.log(`Generating c5_bgm_loop.mp3 via ${model}...`);
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }] }],
        generationConfig: { responseModalities: ['AUDIO'] },
      }),
    }
  );
  if (!resp.ok) {
    const errText = (await resp.text()).slice(0, 260);
    console.error(`${model} HTTP ${resp.status}: ${errText}`);
    process.exit(1);
  }
  const json = await resp.json();
  const parts = json?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p?.inlineData?.data)?.inlineData;
  if (!audioPart?.data) {
    console.error(`${model} returned no audio inlineData`);
    process.exit(1);
  }
  const buf = Buffer.from(audioPart.data, 'base64');
  const mime = audioPart.mimeType || 'audio/mpeg';
  const ext = mime.includes('wav') ? 'wav' : mime.includes('pcm') || mime.includes('L16') ? 'pcm' : 'mp3';
  const tmpRaw = path.join(os.tmpdir(), `lyria_c5_${Date.now()}.${ext}`);
  fs.writeFileSync(tmpRaw, buf);
  const inputArgs = ext === 'pcm' ? ['-f', 's16le', '-ar', '48000', '-ac', '2', '-i', tmpRaw] : ['-i', tmpRaw];
  let dur = 70;
  if (ext !== 'pcm') {
    try {
      dur = parseFloat(
        execFileSync('ffprobe', [
          '-v', 'error', '-show_entries', 'format=duration',
          '-of', 'default=noprint_wrappers=1:nokey=1', tmpRaw,
        ]).toString().trim()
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
  console.log(`OK c5_bgm_loop.mp3 via ${model} (raw=${dur.toFixed(1)}s -> loop=${clipDur.toFixed(1)}s, ${kb}KB, mime=${mime})`);
}
