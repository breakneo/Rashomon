/**
 * 卷宗陆《甘露之变》全套美术（30 张 c6_*.jpg）与专属 70s 配乐（c6_bgm_loop.mp3）生成脚本
 * - 美术：Google Gemini Image（gemini-3.1-flash-image-preview），角色 4 表情以 calm 为参考图保真重绘
 * - 配乐：Google Lyria 3 Pro（lyria-3-pro-preview），纯器乐晚唐冬夜宫廷悬疑配乐，-18 LUFS 循环
 * 用法：node scripts/gen_case_ganlu_media.mjs [--only-bgm] [--only-art] [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'art', 'raw6');
const PUB_ART = path.join(ROOT, 'public', 'art');
const PUB_BGM = path.join(ROOT, 'public', 'audio', 'bgm');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(PUB_ART, { recursive: true });
fs.mkdirSync(PUB_BGM, { recursive: true });

const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

const FORCE = process.argv.includes('--force');
const ONLY_BGM = process.argv.includes('--only-bgm');
const ONLY_ART = process.argv.includes('--only-art');

const STYLE_PORTRAIT =
  'Cinematic historical drama film still, realistic portrait photography, Late Tang Dynasty China (835 AD, Chang\'an Daming Palace winter), warm flickering candlelight key light, cold wintry blue moonlight rim light, dark warm umber palace wood background with soft vignette, 85mm lens, shallow depth of field, chest-up portrait centered, slight 3/4 angle looking toward camera, realistic skin texture and Tang Dynasty silk/armor craftsmanship, strictly NO text, NO calligraphy, NO watermarks, NO borders.';

const STYLE_SCENE =
  'Cinematic historical drama film still, ultra-realistic cinematography, Late Tang Dynasty China (835 AD, Chang\'an Daming Palace in bitter winter wind and light snow), rich architectural accuracy of Tang wooden brackets and vermilion pillars, dramatic contrast of warm palace lanterns/candlelight against cold blue winter twilight, atmospheric mist and film grain, strictly NO text, NO subtitles, NO watermarks, NO borders.';

const CHARS = {
  han: 'A 40-year-old Tang Dynasty Left Jinwu Guard General (Chinese military officer), rugged resolute face with neat short beard and thick eyebrows, wearing a black Tang dynasty futou military cap and ornate dark iron-and-gilt Ming-guang scale armor over a deep crimson Tang military robe',
  qiu: 'A 55-year-old Tang Dynasty senior powerful palace eunuch (Left Shence Army Protector-General), pale smooth beardless face with narrow calculating eyes and austere thin lips, wearing a black stiff-winged Tang futou official hat and a dark purple-red silk round-collar Tang eunuch robe embroidered with subtle gold cloud motifs and jade belt',
  shu: 'A 45-year-old Tang Dynasty Chancellor (Grand Councilor scholar-official), refined lean scholarly face with neatly trimmed goatee beard and sharp dignified eyes, wearing a black Tang dynasty futou official hat and a deep purple silk round-collar Tang court robe with white inner collar and jade waist belt',
};

const MOODS = {
  guarded: 'Keep the exact same person, face, age, Tang Dynasty hat, robe/armor, lighting, and background completely identical. Change ONLY the facial expression: brows slightly furrowed, lips pressed tightly together, chin tucked in, eyes suspicious and guardedly scrutinizing the camera.',
  sweating: 'Keep the exact same person, face, age, Tang Dynasty hat, robe/armor, lighting, and background completely identical. Change ONLY the facial expression: glistening cold sweat beads on forehead and temples, eyes darting sideways nervously, stiff tense mouth, visibly panicked and guilty.',
  broken: 'Keep the exact same person, face, age, Tang Dynasty hat, robe/armor, lighting, and background completely identical. Change ONLY the facial expression: pale ashen face drenched in cold sweat, brows knitted sharply upward in despair, reddened eyes, lips parted in shock and utter defeat.',
};

const RELATED = {
  c6_rel_wenzong:
    'A 27-year-old Tang Dynasty Emperor (Emperor Wenzong), slender handsome melancholic young Chinese emperor with sorrowful helpless eyes, wearing a black-and-gold Tang imperial yishan crown and a deep amber-gold silk dragon-patterned round-collar Tang robe',
  c6_rel_lixun:
    'A 35-year-old ambitious Tang Dynasty young Chancellor (Li Xun), sharp intense eyes, lean determined face with light mustache, wearing a black Tang futou hat and deep crimson Tang official robe dusted with winter frost',
};

const SCENES_16_9 = {
  c6_cover:
    'Wide cinematic movie poster composition of Tang Dynasty Daming Palace Hanyuan Hall on a freezing winter dawn, monumental raised Tang palace pavilions with vermilion pillars and snow-dusted roofs on the right, howling wind blowing open a heavy dark curtain in the courtyard revealing glinting spears of hidden armored soldiers, warm flickering palace lanterns glowing through cold blue mist, generous dark atmospheric negative space on the left for title layout.',
  c6_open_1:
    'Grand aerial establishing shot of Tang Dynasty Chang\'an Daming Palace Hanyuan Hall at icy winter dawn, sweeping stone ramparts and massive crimson eaves under swirling winter wind and frost, rows of court officials in purple and crimson robes ascending toward the hall while pale morning lanterns flicker.',
  c6_open_2:
    'Dramatic courtyard scene inside the Tang Left Jinwu Guard compound beside a gnarled winter pomegranate tree, a sudden fierce winter gust lifting a heavy canvas curtain to reveal dozens of armored Tang soldiers gripping gleaming polearms in the shadows, while a startled general stands frozen in cold sweat under lantern light.',
  c6_open_3:
    'Chaotic dramatic moment outside Tang Xuanzheng Palace gates in winter snow, imperial palanquin curtains slashed open, fierce Shence palace troops rushing forward with drawn Tang hengdao blades, scattered crimson silk court sashes and broken jade belts lying in the snowy courtyard.',
  c6_slot_0:
    'Tang Dynasty Hanyuan Hall grand morning court interior, towering vermilion columns, morning frost mist drifting past carved doors, officials standing in solemn rows before the throne dais while a military general steps forward holding an ivory tablet.',
  c6_slot_1:
    'Close-up dramatic view of a winter courtyard pomegranate tree behind the Left Jinwu Guard hall, heavy dark drapery billowing violently in freezing wind to expose rows of steel halberds and iron armor concealed behind the curtain.',
  c6_slot_2:
    'Massive scarlet-and-bronze Xuanzheng Palace inner gate slamming shut in swirling winter wind, imperial wooden palanquin with torn purple silk curtain disappearing inside while armored eunuch-led Shence guards form a wall of blades.',
  c6_slot_3:
    'Dimly lit grim Tang Dynasty Left Shence Army prison chamber at night, flickering oil lamps casting harsh shadows over stone walls, wooden interrogation desk with iron shackles, inkstone, and bloodstained parchment scrolls.',
  c6_ev_dew:
    'Dramatic studio macro still life on a dark Tang lacquered wood desk under warm candlelight: a pruned winter pomegranate branch glistening with thick sticky amber honey-syrup drops beside a half-charred secret silk-paper pact bearing two distinct red cinnabar personal seal stamps.',
  c6_ev_armor:
    'Dramatic studio macro still life on dark lacquered wood under candlelight: an open Tang military roster scroll listing three hundred concealed soldiers beside a gleaming steel Tang hengdao sword and a slashed scrap of imperial purple silk palanquin curtain stained with faint crimson marks.',
  c6_ev_confession:
    'Dramatic studio macro still life on dark lacquered wood under candlelight: a crumpled Tang confession parchment splattered with dark ink and crimson bloodstains bearing a trembling smudged thumbprint, placed right beside an intact celadon Tang teacup still holding clear tea and an official attendance ledger.',
  c6_end_truth:
    'Late night inside the Tang Imperial Historiography Archive stone chamber, a solitary historian\'s hands carefully placing a freshly brushed crimson-sealed chronicle scroll into a carved sandalwood archive box illuminated by a steadfast warm candle flame, dignified and timeless.',
  c6_end_official:
    'Cold bright winter morning after snow over Daming Palace courtyard, silent Tang court officials kneeling low in fear while armored Shence guards stand watch atop the high stone terrace under a pale indifferent sky, oppressive solemnity.',
  c6_end_scapegoat:
    'Bleak winter execution road outside Chang\'an under a solitary withered willow tree in falling snow, a lone stripped military general led away in chains by guards into the cold grey mist, stark tragic composition.',
  c6_end_sealed:
    'Quiet dust-covered wooden shelf inside an abandoned Tang archive room, a hemp-bound unopened case scroll beside a burned-down candle sending up a thin wisp of cold blue smoke, wintry window light slanting across the dust.',
  c6_end_partial:
    'Half-illuminated historian\'s desk at dawn in Chang\'an, an unfinished Tang chronicle scroll with half the page written in crisp ink and half left blank in shadow, flickering nearly-spent candle flame beside cold winter snow outside the lattice window.',
};

async function callGeminiImage(parts, aspectRatio) {
  const models = ['gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'];
  let lastErr = '';
  for (const model of models) {
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                responseModalities: ['IMAGE'],
                imageConfig: { aspectRatio },
              },
            }),
          }
        );
        if (!resp.ok) {
          const t = (await resp.text()).slice(0, 200);
          lastErr = `${model} HTTP ${resp.status}: ${t}`;
          if (resp.status === 429) await new Promise((r) => setTimeout(r, 12000 * attempt));
          else await new Promise((r) => setTimeout(r, 2500 * attempt));
          continue;
        }
        const j = await resp.json();
        const imgPart = j?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
        if (!imgPart?.data) {
          lastErr = `${model} no image data`;
          await new Promise((r) => setTimeout(r, 2500 * attempt));
          continue;
        }
        return { buf: Buffer.from(imgPart.data, 'base64'), mime: imgPart.mimeType || 'image/png', model };
      } catch (e) {
        lastErr = `${model} ${e?.message || e}`;
        await new Promise((r) => setTimeout(r, 2500 * attempt));
      }
    }
  }
  throw new Error(`Image generation failed: ${lastErr}`);
}

function saveAndResize(name, buf, mime, isPortrait) {
  const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'png';
  const tmpFile = path.join(os.tmpdir(), `${name}_${Date.now()}.${ext}`);
  const rawJpg = path.join(RAW_DIR, `${name}.jpg`);
  const pubJpg = path.join(PUB_ART, `${name}.jpg`);
  fs.writeFileSync(tmpFile, buf);
  // 统一落盘 raw JPG 与前端压缩 JPG（完全对齐卷宗叁 960x536 与 540x724 规格）
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', tmpFile, '--out', rawJpg], { stdio: 'ignore' });
  const maxDim = isPortrait ? '724' : '960';
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', maxDim, rawJpg, '--out', pubJpg], { stdio: 'ignore' });
  fs.unlinkSync(tmpFile);
  return { rawKb: (fs.statSync(rawJpg).size / 1024).toFixed(0), pubKb: (fs.statSync(pubJpg).size / 1024).toFixed(0) };
}

async function generateBgm() {
  const outMp3 = path.join(PUB_BGM, 'c6_bgm_loop.mp3');
  if (!FORCE && fs.existsSync(outMp3) && fs.statSync(outMp3).size > 200000) {
    console.log('SKIP c6_bgm_loop.mp3 (already exists)');
    return;
  }
  const prompt =
    'Pure instrumental traditional Chinese Late Tang Dynasty Chang\'an imperial palace winter conspiracy soundtrack. STRICTLY NO vocals, NO singing, NO humming, NO lyrics. Tense brooding guqin zither plucks in E minor pentatonic, dramatic crisp Tang pipa lute tremolos, mournful lone bamboo xiao flute, deep distant bronze palace bell and muted war drum pulse, faint cold winter wind ambiance, cinematic historical courtroom mystery underscore, solemn dark atmosphere, 74 BPM.';
  const model = 'lyria-3-pro-preview';
  console.log(`Generating c6_bgm_loop.mp3 via ${model}...`);
  for (let attempt = 1; attempt <= 4; attempt++) {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['AUDIO'] },
        }),
      }
    );
    if (!resp.ok) {
      const t = (await resp.text()).slice(0, 220);
      console.warn(`  BGM attempt ${attempt} HTTP ${resp.status}: ${t}`);
      await new Promise((r) => setTimeout(r, 8000 * attempt));
      continue;
    }
    const json = await resp.json();
    const audioPart = json?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
    if (!audioPart?.data) {
      console.warn(`  BGM attempt ${attempt} no audio data`);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
      continue;
    }
    const buf = Buffer.from(audioPart.data, 'base64');
    const mime = audioPart.mimeType || 'audio/mpeg';
    const ext = mime.includes('wav') ? 'wav' : mime.includes('pcm') || mime.includes('L16') ? 'pcm' : 'mp3';
    const tmpRaw = path.join(os.tmpdir(), `lyria_c6_${Date.now()}.${ext}`);
    fs.writeFileSync(tmpRaw, buf);
    const inputArgs = ext === 'pcm' ? ['-f', 's16le', '-ar', '48000', '-ac', '2', '-i', tmpRaw] : ['-i', tmpRaw];
    let dur = 70;
    if (ext !== 'pcm') {
      try {
        dur = parseFloat(
          execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', tmpRaw]).toString().trim()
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
      outMp3,
    ]);
    fs.unlinkSync(tmpRaw);
    console.log(`OK c6_bgm_loop.mp3 via ${model} (raw=${dur.toFixed(1)}s -> loop=${clipDur.toFixed(1)}s, ${(fs.statSync(outMp3).size / 1024).toFixed(1)}KB)`);
    return;
  }
  throw new Error('FAILED to generate c6_bgm_loop.mp3');
}

async function generateArt() {
  let doneCount = 0;
  const total = 30;

  async function ensureOne(name, isPortrait, fn) {
    const pubJpg = path.join(PUB_ART, `${name}.jpg`);
    const rawJpg = path.join(RAW_DIR, `${name}.jpg`);
    if (!FORCE && fs.existsSync(pubJpg) && fs.statSync(pubJpg).size > 8000 && fs.existsSync(rawJpg)) {
      doneCount += 1;
      console.log(`[${doneCount}/${total}] SKIP ${name}.jpg`);
      return;
    }
    const res = await fn();
    const sizes = saveAndResize(name, res.buf, res.mime, isPortrait);
    doneCount += 1;
    console.log(`[${doneCount}/${total}] OK ${name}.jpg via ${res.model} (raw=${sizes.rawKb}KB, pub=${sizes.pubKb}KB)`);
  }

  // 1) 三位当堂证人（先出 calm，再基于 calm 原图保真编辑 guarded/sweating/broken，3 并发）
  await Promise.all(
    Object.entries(CHARS).map(async ([cid, desc]) => {
      const calmName = `c6_npc_${cid}_calm`;
      await ensureOne(calmName, true, () =>
        callGeminiImage([{ text: `${desc}, calm composed expression. ${STYLE_PORTRAIT}` }], '3:4')
      );
      const calmRaw = fs.readFileSync(path.join(RAW_DIR, `${calmName}.jpg`)).toString('base64');
      for (const [mood, moodPrompt] of Object.entries(MOODS)) {
        const name = `c6_npc_${cid}_${mood}`;
        await ensureOne(name, true, () =>
          callGeminiImage(
            [
              { inlineData: { mimeType: 'image/jpeg', data: calmRaw } },
              { text: moodPrompt },
            ],
            '3:4'
          )
        );
      }
    })
  );

  // 2) 2 张关联人物 + 16 张 16:9 场景/封面/物证/结局（3 并发限速执行）
  const tasks = [
    ...Object.entries(RELATED).map(([name, desc]) => ({
      name,
      isPortrait: true,
      aspect: '3:4',
      prompt: `${desc}, dignified historical film portrait. ${STYLE_PORTRAIT}`,
    })),
    ...Object.entries(SCENES_16_9).map(([name, desc]) => ({
      name,
      isPortrait: false,
      aspect: '16:9',
      prompt: `${desc} ${STYLE_SCENE}`,
    })),
  ];

  let idx = 0;
  const workers = Array.from({ length: 3 }, async () => {
    while (idx < tasks.length) {
      const t = tasks[idx++];
      await ensureOne(t.name, t.isPortrait, () => callGeminiImage([{ text: t.prompt }], t.aspect));
    }
  });
  await Promise.all(workers);
  console.log(`ALL ${doneCount} ART ASSETS READY!`);
}

if (!ONLY_ART) await generateBgm();
if (!ONLY_BGM) await generateArt();
