/**
 * 使用 Google Lyria 3 Pro / Lyria 3.5 为《罗生门》各卷宗生成专属纯器乐背景音乐
 * - 卷宗壹《烛影斧声》：北宋宫廷雪夜（古琴 + 孤箫 + 远鼓 + 寒风）-> public/audio/bgm/zhuying.mp3
 * - 卷宗贰《十五贯》：明代苏州无锡细雨夜（江南琵琶 + 竹笛 + 评弹弦乐 + 细雨梆子）-> public/audio/bgm/shiwuguan.mp3
 * 自动做 -18 LUFS 响度统一与首尾平滑淡入淡出，供 Web Audio 循环播放。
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
const TRACKS = [
  {
    id: 'zhuying',
    prompt:
      'Pure instrumental traditional Chinese Northern Song dynasty imperial palace mystery soundtrack. STRICTLY NO vocals, NO singing, NO humming, NO lyrics. Slow haunting guqin zither plucks in D minor pentatonic, mournful lone bamboo xiao flute, subtle deep distant temple drum, faint cold winter snow wind ambiance, tense cinematic historical detective drama underscore, dark nocturnal atmosphere, 66 BPM.',
  },
  {
    id: 'shiwuguan',
    prompt:
      'Pure instrumental traditional Chinese Ming dynasty Jiangnan Suzhou rainy night detective soundtrack. STRICTLY NO vocals, NO singing, NO humming, NO lyrics. Delicate crisp Jiangnan pipa lute arpeggios, expressive melancholic bamboo dizi flute, subtle Suzhou pingtan sanxian string accents, soft steady night rain patter ambiance, gentle distant wooden watchman clapper rhythm, bittersweet classical courtroom mystery underscore, 82 BPM.',
  },
  {
    id: 'hongwan',
    prompt:
      'Pure instrumental traditional Chinese Late Ming dynasty Forbidden City autumn night palace intrigue soundtrack. STRICTLY NO vocals, NO singing, NO humming, NO lyrics. Brooding resonant guzheng zither, haunting sorrowful erhu bowed fiddle melody in A minor pentatonic, deep solemn bronze palace bell and muted taiko-style court drum pulse, subtle cold autumn wind, solemn suspenseful historical palace mystery underscore, 72 BPM.',
  },
];

const MODELS = ['lyria-3-pro-preview', 'lyria-3.5', 'lyria-3-clip-preview'];

for (const track of TRACKS) {
  const outMp3 = path.join(OUT_DIR, `${track.id}.mp3`);
  if (!FORCE && fs.existsSync(outMp3) && fs.statSync(outMp3).size > 200000) {
    console.log(`SKIP ${track.id}.mp3 (already exists)`);
    continue;
  }
  let done = false;
  for (const model of MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;
    console.log(`Generating ${track.id}.mp3 via ${model}...`);
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: track.prompt }] }],
          generationConfig: { responseModalities: ['AUDIO'] },
        }),
      });
      if (!resp.ok) {
        const errText = (await resp.text()).slice(0, 220);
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
      const tmpRaw = path.join(os.tmpdir(), `lyria_${track.id}_${Date.now()}.${ext}`);
      fs.writeFileSync(tmpRaw, buf);
      const inputArgs = ext === 'pcm' ? ['-f', 's16le', '-ar', '48000', '-ac', '2', '-i', tmpRaw] : ['-i', tmpRaw];
      let dur = 30;
      if (ext !== 'pcm') {
        try {
          dur = parseFloat(
            execFileSync('ffprobe', [
              '-v', 'error', '-show_entries', 'format=duration',
              '-of', 'default=noprint_wrappers=1:nokey=1', tmpRaw,
            ]).toString().trim()
          ) || 30;
        } catch {
          dur = 30;
        }
      }
      // 若超过 75 秒则截取前 70 秒优质乐段以控制包体大小并平滑首尾淡化循环
      const clipDur = Math.min(dur, 70);
      const fadeOutStart = Math.max(2, clipDur - 2.4);
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error',
        ...inputArgs,
        '-t', clipDur.toFixed(2),
        '-af', `loudnorm=I=-18:TP=-2:LRA=11,afade=t=in:st=0:d=1.4,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2.4`,
        '-ar', '44100', '-ac', '2', '-b:a', '96k',
        outMp3,
      ]);
      fs.unlinkSync(tmpRaw);
      const kb = (fs.statSync(outMp3).size / 1024).toFixed(1);
      console.log(`  OK ${track.id}.mp3 via ${model} (raw=${dur.toFixed(1)}s -> loop=${clipDur.toFixed(1)}s, ${kb}KB, mime=${mime})`);
      done = true;
      break;
    } catch (err) {
      console.warn(`  ${model} error:`, err?.message || err);
    }
  }
  if (!done) {
    console.error(`FAILED to generate ${track.id}.mp3 on all Lyria models`);
    process.exit(1);
  }
}
console.log('ALL BGM TRACKS GENERATED SUCCESSFULLY!');
