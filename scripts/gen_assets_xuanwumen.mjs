/**
 * 卷宗伍《玄武门密档》32 张初唐电影写实美术批量生成脚本（c5_ 前缀，完全隔离不触碰既有卷宗）
 * 使用 Gemini Image 模型文生图 + 角色 calm 定妆照图生图三连表情编辑，确保同角色四表情五官/服饰/光影高度一致。
 * 输出压缩至 public/art/c5_*.jpg（按用途限制最长边）。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'art', 'c5_raw');
const OUT_DIR = path.join(ROOT, 'public', 'art');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key');
  process.exit(1);
}

const FORCE = process.argv.includes('--force');
const MODELS = ['gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'];

const PORTRAIT_STYLE =
  'Cinematic historical film still, photorealistic live-action portrait photography, Early Tang Dynasty (626 AD, Chang\'an Taiji Palace) authentic historical costume and armor, dramatic chiaroscuro warm torchlight key light with cool misty dawn blue rim light, dark moody palace hall background with subtle vignette, 85mm lens, shallow depth of field, medium close-up chest-up framing, subject centered facing 3/4 towards camera, realistic skin texture, NO text, NO watermark, NO frame, NO modern elements.';

const SCENE_STYLE =
  'Cinematic historical film still, photorealistic cinematography, Early Tang Dynasty (626 AD, Chang\'an Taiji Palace Xuanwumen Gate) grand wooden architecture with dark red pillars and deep eaves, pre-dawn summer mist and warm flickering torchlight contrasting with cold steel-blue morning sky, rich atmospheric detail, NO text, NO watermark, NO border.';

const CHARS = {
  chang:
    'A 38-year-old Early Tang dynasty northern gate military commander (Zhonglangjiang Chang He), stern angular Chinese male face, short neat goatee and mustache, wearing dark lacquered Early Tang Ming-guang iron lamellar armor over deep crimson-brown tunic, black cloth Futou headscarf under an iron helmet rim, cautious guarded calculating eyes',
  yuchi:
    'A 41-year-old Early Tang dynasty fierce veteran general (Yuchi Jingde), rugged dark-skinned powerful Chinese male face, thick eyebrows, full short rugged beard, wearing battle-worn gleaming steel Ming-guang plate armor with bronze chest roundels over dark charcoal war robe, intense fiery loyal eyes, broad muscular shoulders',
  chen:
    'A 54-year-old Early Tang dynasty aristocratic chancellor (Shizhong Chen Shuda, former Southern Chen prince), refined composed dignified Chinese elder statesman face, neatly groomed graying long beard, wearing authentic Early Tang deep purple silk round-collar official robe (Yuanlingpao) with black silk Futou official cap, calm shrewd inscrutable eyes',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same Chinese person, face, age, hair, beard, armor/robe, lighting, background, and composition identical. ONLY change facial expression: brows slightly furrowed, lips pressed tight, chin slightly tucked, eyes narrowed in tense guarded suspicion.',
  sweating:
    'Keep the EXACT same Chinese person, face, age, hair, beard, armor/robe, lighting, background, and composition identical. ONLY change facial expression: visible beads of cold sweat on forehead and temples, eyes glancing nervously sideways, tense stiff mouth, visibly rattled and guilty.',
  broken:
    'Keep the EXACT same Chinese person, face, age, hair, beard, armor/robe, lighting, background, and composition identical. ONLY change facial expression: pale drained complexion, brows pulled tightly upward in anguish, reddened eyes, lips slightly parted, heavy cold sweat, emotionally broken and defeated.',
};

const RELATED = {
  c5_rel_liyuan:
    'A 60-year-old Early Tang dynasty founding emperor (Emperor Gaozu Li Yuan), dignified weathered imperial Chinese face, silver-streaked beard, wearing Tang imperial golden-ochre round-collar dragon silk robe and black winged imperial Futou crown, weary troubled eyes, seated inside a misty palace lakeside pavilion at dawn. ' +
    PORTRAIT_STYLE,
  c5_rel_jiancheng:
    'A 37-year-old Early Tang dynasty Crown Prince (Li Jiancheng), handsome noble refined Chinese male face, neatly trimmed beard, wearing royal crimson-red Tang silk round-collar robe with golden embroidery and black Futou cap, poised yet slightly anxious expression. ' +
    PORTRAIT_STYLE,
  c5_rel_shimin:
    'A 28-year-old Early Tang dynasty Prince of Qin (Li Shimin), sharp commanding charismatic young Chinese warrior-prince face, piercing eagle-like eyes, light trim mustache, wearing ornate dark gilded Tang Ming-guang ceremonial armor over deep navy-black cloak, calm ruthless determination. ' +
    PORTRAIT_STYLE,
  c5_rel_yuanji:
    'A 23-year-old Early Tang dynasty Prince of Qi (Li Yuanji), proud fierce youthful Chinese prince face, sharp impatient eyes, wearing dark scarlet-and-black Tang hunting tunic with light bronze shoulder armor and archer bracers, aggressive restless demeanor. ' +
    PORTRAIT_STYLE,
};

const SCENES = [
  // 1 封面 + 3 开场（16:9，压缩至 1600px）
  {
    name: 'c5_cover',
    aspect: '16:9',
    maxDim: 1600,
    prompt:
      'Epic wide movie poster composition of Early Tang dynasty Chang\'an Xuanwumen massive fortress palace gate at pre-dawn mist, towering timber watchtower and heavy iron-studded vermilion gates on the right side, warm flickering torches lining the gate passage, dark misty open courtyard space on the left for title legibility, armored shadows lurking behind battlements, looming storm-blue dawn clouds. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_open_1',
    aspect: '16:9',
    maxDim: 1600,
    prompt:
      'Sweeping aerial cinematic establishing shot of Early Tang Chang\'an Taiji Palace northern wall and the imposing Xuanwumen gate tower shrouded in cool pre-dawn summer mist, lines of glowing amber torches along the northern palace corridor, tense silence before daybreak. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_open_2',
    aspect: '16:9',
    maxDim: 1600,
    prompt:
      'Dramatic cinematic scene outside Linhu Hall inside Taiji Palace at early dawn: armed Tang ambush soldiers emerging from shadowed palace colonnades drawing recurve bows, terrified rearing warhorses on wet stone courtyard, a shower of feathered arrows slicing through morning mist, torchlight glinting off armor. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_open_3',
    aspect: '16:9',
    maxDim: 1600,
    prompt:
      'Moody cinematic interior of an Early Tang imperial history bureau at night: a wooden writing desk lit by tall beeswax candles, unrolled silk imperial chronicle scroll, inkstone, calligraphy brush, bronze seal, and a blood-stained iron armor clasp resting beside a wet handwritten imperial edict. ' +
      SCENE_STYLE,
  },

  // 4 时辰场景（1:1，压缩至 640px）
  {
    name: 'c5_slot_0',
    aspect: '1:1',
    maxDim: 640,
    prompt:
      'Late night at Xuanwumen northern gate courtyard, Early Tang armored guards silently replacing watchmen in torchlit shadows, wooden tally plaques changing hands near heavy timber gate doors, secretive tense atmosphere. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_slot_1',
    aspect: '1:1',
    maxDim: 640,
    prompt:
      'Pre-dawn narrow palace ambush corridor behind Xuanwumen gate walls, hundreds of crouched Early Tang soldiers in dark Ming-guang armor holding spears and bows waiting in blue morning fog, faint torch embers. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_slot_2',
    aspect: '1:1',
    maxDim: 640,
    prompt:
      'Early dawn stone steps in front of Linhu Hall, scattered feathered Tang arrows lodged in red wooden pillars, fresh crimson drops and churning horse hoofprints across wet flagstones, swirling mist. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_slot_3',
    aspect: '1:1',
    maxDim: 640,
    prompt:
      'Misty imperial Haichi Lake at dawn inside Taiji Palace, ornate Tang royal wooden barge floating on dark still water, a heavily armored Tang general holding a long spear standing menacingly at the bow before trembling robed court officials. ' +
      SCENE_STYLE,
  },

  // 3 件物证（1:1，压缩至 420px）
  {
    name: 'c5_ev_stele',
    aspect: '1:1',
    maxDim: 420,
    prompt:
      'Macro still-life photography in warm candlelight on dark lacquered Tang table: an authentic Early Tang wooden military garrison tally plaque carved with red lacquer notches next to a weathered hemp-paper draft manuscript of a stone stele inscription and a bronze military seal, NO readable modern text, ultra-detailed museum prop. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_ev_arrow',
    aspect: '1:1',
    maxDim: 420,
    prompt:
      'Close-up dramatic film still on wet ancient palace flagstones at dawn: a broken Tang dynasty eagle-feathered war arrow with dark iron arrowhead lying beside deep muddy backward-turning horseshoe prints on rain-damp bluestone, subtle morning mist and warm torch rim light. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_ev_edict',
    aspect: '1:1',
    maxDim: 420,
    prompt:
      'Close-up dramatic film still on wooden boat deck table: a water-spotted yellow silk Tang imperial handwritten decree scroll with trembling hurried ink brushstrokes and smudged edge, resting beside a broken iron Ming-guang armor buckle stained with dried dark crimson blood, warm lantern glow. ' +
      SCENE_STYLE,
  },

  // 5 张独立结局（16:9，压缩至 1400px）
  {
    name: 'c5_end_truth',
    aspect: '16:9',
    maxDim: 1400,
    prompt:
      'Solemn cinematic scene inside a quiet Early Tang imperial archive at sunrise: golden dawn sunbeams cutting through tall wooden lattice windows onto an official historian placing a freshly sealed chronicle scroll into a carved sandalwood archive box, solemn righteous gravitas. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_end_official',
    aspect: '16:9',
    maxDim: 1400,
    prompt:
      'Grand sweeping cinematic morning shot of Early Tang Taiji Palace main square bathed in dazzling golden sunrise after mist clears, hundreds of silk-robed court officials kneeling in symmetrical rows before the soaring golden-eaved imperial hall, glorious yet chilling victor\'s history atmosphere. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_end_scapegoat',
    aspect: '16:9',
    maxDim: 1400,
    prompt:
      'Cold desolate cinematic wide shot of a lone disgraced Tang military commander stripped of his armor walking away down a towering red palace corridor escorted by armored guards into cold grey morning fog, lonely tragic silhouette. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_end_sealed',
    aspect: '16:9',
    maxDim: 1400,
    prompt:
      'Silent melancholic cinematic still-life of an Early Tang archive desk: burnt-down candles emitting thin wisps of white smoke, silk scrolls tied tightly with hemp cord and clay seal left untouched in gathering dust, cold blue light slanting from window. ' +
      SCENE_STYLE,
  },
  {
    name: 'c5_end_partial',
    aspect: '16:9',
    maxDim: 1400,
    prompt:
      'Atmospheric cinematic wide shot of Xuanwumen palace tower half-emerged from heavy morning fog as pale golden sunlight pierces one side while deep shadow still hides the northern archway, half-unrolled chronicle scroll on a stone parapet in foreground. ' +
      SCENE_STYLE,
  },
];

async function generateImage(parts, aspectRatio) {
  let lastErr = '';
  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const body = {
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio },
          },
        };
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        );
        if (!resp.ok) {
          const errText = (await resp.text()).slice(0, 220);
          lastErr = `${model} HTTP ${resp.status}: ${errText}`;
          if (resp.status === 429 || resp.status >= 500) {
            await new Promise((r) => setTimeout(r, 4000 * attempt));
            continue;
          }
          break;
        }
        const json = await resp.json();
        const candParts = json?.candidates?.[0]?.content?.parts || [];
        const imgPart = candParts.find((p) => p?.inlineData?.data)?.inlineData;
        if (!imgPart?.data) {
          lastErr = `${model} no image inlineData (${json?.candidates?.[0]?.finishReason || 'unknown'})`;
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }
        return {
          buf: Buffer.from(imgPart.data, 'base64'),
          mime: imgPart.mimeType || 'image/png',
          model,
        };
      } catch (e) {
        lastErr = `${model} ${e?.message || e}`;
        await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
    }
  }
  throw new Error(lastErr || 'All image models failed');
}

function saveAndCompress(name, buf, mime, maxDim) {
  const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'png';
  const rawPath = path.join(RAW_DIR, `${name}.${ext}`);
  const outPath = path.join(OUT_DIR, `${name}.jpg`);
  fs.writeFileSync(rawPath, buf);
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', String(maxDim), rawPath, '--out', outPath], {
    stdio: 'ignore',
  });
  return { rawPath, outPath, kb: (fs.statSync(outPath).size / 1024).toFixed(1) };
}

async function runCharPipeline(cid) {
  const calmName = `c5_npc_${cid}_calm`;
  const calmOut = path.join(OUT_DIR, `${calmName}.jpg`);
  let calmRawPath = fs.existsSync(path.join(RAW_DIR, `${calmName}.png`))
    ? path.join(RAW_DIR, `${calmName}.png`)
    : path.join(RAW_DIR, `${calmName}.jpg`);

  if (FORCE || !fs.existsSync(calmOut) || fs.statSync(calmOut).size < 5000 || !fs.existsSync(calmRawPath)) {
    const prompt = `${CHARS[cid]}, calm composed expression. ${PORTRAIT_STYLE}`;
    const res = await generateImage([{ text: prompt }], '3:4');
    const saved = saveAndCompress(calmName, res.buf, res.mime, 640);
    calmRawPath = saved.rawPath;
    console.log(`[OK] ${calmName}.jpg (${saved.kb}KB via ${res.model})`);
  } else {
    console.log(`[SKIP] ${calmName}.jpg`);
  }

  const baseB64 = fs.readFileSync(calmRawPath).toString('base64');
  const baseMime = calmRawPath.endsWith('.jpg') ? 'image/jpeg' : 'image/png';

  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    const name = `c5_npc_${cid}_${mood}`;
    const out = path.join(OUT_DIR, `${name}.jpg`);
    if (!FORCE && fs.existsSync(out) && fs.statSync(out).size > 5000) {
      console.log(`[SKIP] ${name}.jpg`);
      continue;
    }
    const res = await generateImage(
      [
        { inlineData: { mimeType: baseMime, data: baseB64 } },
        { text: editPrompt },
      ],
      '3:4'
    );
    const saved = saveAndCompress(name, res.buf, res.mime, 640);
    console.log(`[OK] ${name}.jpg (${saved.kb}KB via ${res.model})`);
  }
}

async function runPool(tasks, concurrency = 3) {
  let idx = 0;
  const errors = [];
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < tasks.length) {
      const cur = idx++;
      try {
        await tasks[cur]();
      } catch (e) {
        console.error(`[FAIL] task #${cur}:`, e?.message || e);
        errors.push(e);
      }
    }
  });
  await Promise.all(workers);
  if (errors.length > 0) {
    throw new Error(`${errors.length} asset task(s) failed`);
  }
}

async function main() {
  const tasks = [];

  // 3 位证人 × 4 表情 = 12 张
  for (const cid of Object.keys(CHARS)) {
    tasks.push(() => runCharPipeline(cid));
  }

  // 4 位关联人物 = 4 张
  for (const [name, prompt] of Object.entries(RELATED)) {
    tasks.push(async () => {
      const out = path.join(OUT_DIR, `${name}.jpg`);
      if (!FORCE && fs.existsSync(out) && fs.statSync(out).size > 5000) {
        console.log(`[SKIP] ${name}.jpg`);
        return;
      }
      const res = await generateImage([{ text: prompt }], '3:4');
      const saved = saveAndCompress(name, res.buf, res.mime, 640);
      console.log(`[OK] ${name}.jpg (${saved.kb}KB via ${res.model})`);
    });
  }

  // 封面 + 3 开场 + 4 时辰 + 3 物证 + 5 结局 = 16 张
  for (const item of SCENES) {
    tasks.push(async () => {
      const out = path.join(OUT_DIR, `${item.name}.jpg`);
      if (!FORCE && fs.existsSync(out) && fs.statSync(out).size > 5000) {
        console.log(`[SKIP] ${item.name}.jpg`);
        return;
      }
      const res = await generateImage([{ text: item.prompt }], item.aspect);
      const saved = saveAndCompress(item.name, res.buf, res.mime, item.maxDim);
      console.log(`[OK] ${item.name}.jpg (${saved.kb}KB via ${res.model})`);
    });
  }

  await runPool(tasks, 3);
  const count = fs.readdirSync(OUT_DIR).filter((f) => f.startsWith('c5_') && f.endsWith('.jpg')).length;
  console.log(`ALL C5 ART DONE! Total c5_*.jpg = ${count}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
