/**
 * 使用 Google Lyria 3 Pro (lyria-3-pro-preview) 为郡县奇冤《阿云之狱》生成专属 60–75s 纯中国传统声学古风器乐循环 BGM
 * 风格：北宋熙宁元年山东登州海风冷雨与开封审刑院思辨公案质感（清冷七弦古琴 + 幽远竹笛/洞箫 + 雨夜孤瑟）
 * 输出：public/audio/bgm/bgm_ayun.mp3（-18 LUFS 响度统一 + 首尾平滑淡入淡出）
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
const OUT_MP3 = path.join(OUT_DIR, 'bgm_ayun.mp3');

if (!FORCE && fs.existsSync(OUT_MP3) && fs.statSync(OUT_MP3).size > 200000) {
  console.log('SKIP bgm_ayun.mp3 (already exists)');
  process.exit(0);
}

const PROMPT =
  'Pure traditional Chinese classical acoustic chamber music for a Northern Song dynasty 1068 CE judicial courtroom mystery in rainy coastal Shandong Dengzhou and Kaifeng imperial legal tribunal. STRICTLY NO modern drums, NO drum kit, NO pop rhythm section, NO bassline, NO electronic synthesizers, NO sci-fi sub-bass, NO modern cinematic percussion hits, NO vocals, NO singing, NO choir. Unhurried, contemplative, coolly melancholic, intellectually tense classical Chinese courtroom atmosphere played ONLY on authentic traditional Chinese acoustic instruments: a clear resonant silk-string seven-string guqin zither plucking thoughtful restrained motifs in E Shang pentatonic mode with delicate sliding overtones, accompanied by a solitary mournful Chinese se zither (guzheng-like ancient silk zither) shimmering softly like cold night rain, and a breathy lyrical bamboo dizi and dongxiao flute weaving sparse introspective phrases with generous quiet breathing room. Consistent calm pensive suspenseful acoustic chamber atmosphere from start to finish without any tempo jump or beat drop, 56 BPM.';

const MODELS = ['lyria-3-pro-preview', 'lyria-3.5'];

let done = false;
for (const model of MODELS) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;
  console.log(`Generating bgm_ayun.mp3 via ${model}...`);
  for (let attempt = 1; attempt <= 3; attempt++) {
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
        const errText = (await resp.text()).slice(0, 240);
        console.warn(`  ${model} attempt ${attempt} HTTP ${resp.status}: ${errText}`);
        if (resp.status === 429) await new Promise((r) => setTimeout(r, 15000 * attempt));
        continue;
      }
      const json = await resp.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p) => p?.inlineData?.data)?.inlineData;
      if (!audioPart) {
        console.warn(`  ${model} attempt ${attempt} returned no audio inlineData`);
        continue;
      }
      const buf = Buffer.from(audioPart.data, 'base64');
      const mime = audioPart.mimeType || 'audio/mpeg';
      const ext = mime.includes('wav') ? 'wav' : mime.includes('pcm') || mime.includes('L16') ? 'pcm' : 'mp3';
      const tmpRaw = path.join(os.tmpdir(), `lyria_ayun_${Date.now()}.${ext}`);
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
      const clipDur = Math.max(60, Math.min(dur, 72));
      const actualCut = Math.min(dur, clipDur);
      const fadeOutStart = Math.max(2, actualCut - 2.4);
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error',
        ...inputArgs,
        '-t', actualCut.toFixed(2),
        '-af', `loudnorm=I=-18:TP=-2:LRA=11,afade=t=in:st=0:d=1.4,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2.4`,
        '-ar', '44100', '-ac', '2', '-b:a', '96k',
        OUT_MP3,
      ]);
      fs.unlinkSync(tmpRaw);
      const kb = (fs.statSync(OUT_MP3).size / 1024).toFixed(1);
      console.log(`OK bgm_ayun.mp3 via ${model} (raw=${dur.toFixed(1)}s -> loop=${actualCut.toFixed(1)}s, ${kb}KB)`);
      done = true;
      break;
    } catch (err) {
      console.warn(`  ${model} attempt ${attempt} error:`, err?.message || err);
    }
  }
  if (done) break;
}

if (!done) {
  console.error('FAILED to generate bgm_ayun.mp3');
  process.exit(1);
}
