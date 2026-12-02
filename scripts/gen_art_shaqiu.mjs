/**
 * 批量生成《罗生门》卷宗肆：秦 · 《沙丘之谋》全部 30 张写实古风美术资产（c4_ 前缀）
 * - 使用 Google Gemini 图像模型（gemini-3.1-flash-image-preview 主力，gemini-2.5-flash-image 兜底）
 * - 3 位当堂证人先生成 calm 基准胸像，再携参考图编辑生成 guarded / sweating / broken，确保五官服饰严格一致
 * - 原图保存于 art/raw4/c4_*.jpg，自动按《罗生门》前端尺寸规范压缩至 public/art/c4_*.jpg（横图 960x536 / 人像 540x724）
 * 用法：node scripts/gen_art_shaqiu.mjs [--force] [--only=c4_open_1,c4_npc_zhao]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'art', 'raw4');
const PUB_DIR = path.join(ROOT, 'public', 'art');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(PUB_DIR, { recursive: true });

const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

const FORCE = process.argv.includes('--force');
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const ONLY = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null;

const MODELS = ['gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'];

const PORTRAIT_STYLE =
  'Cinematic historical drama film still, photorealistic portrait photography, Qin Dynasty 210 BC Chinese imperial court aesthetics (strictly black and deep crimson-gold Qin robes with broad lapels and jade belt pendants, authentic Qin topknot hair bun or official lacquer crown, NO Qing queues, NO Ming/Song hats). ' +
  'Dramatic warm flickering bronze oil-lamp key light against dark nocturnal timber-and-silk palace interior, subtle cool blue moonlight rim light, shallow depth of field, 85mm lens, medium chest-up portrait centered, realistic skin texture, strictly NO text, NO watermark, NO frame, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Qin Dynasty 210 BC ancient Chinese architecture (solemn dark rammed-earth and black-lacquered timber palace halls with bronze fittings and silk curtains, Shaqiu traveling palace on northern plain in oppressive late summer heat night). ' +
  'High-contrast warm flickering bronze oil-lamp light and deep stormy nocturnal shadows, atmospheric haze, rich historical texture, strictly NO text, NO watermark, NO frame, NO borders.';

const NPCS = [
  {
    id: 'zhao',
    desc:
      'A 48-year-old Qin Dynasty senior palace eunuch (Zhao Gao, Chief of Imperial Carriages and Seals), clean-shaven pale gaunt face, narrow calculating eyes, wearing a black-lacquered Qin official guan cap tied with dark silk ribbons and an ornate black-and-dark-crimson Qin wide-sleeved court robe with a bronze-and-jade seal pouch at his waist, hands clasped calmly inside sleeves',
  },
  {
    id: 'lisi',
    desc:
      'A 68-year-old Qin Dynasty Grand Chancellor (Li Si), dignified weathered face, neatly groomed long grey-streaked beard and mustache, wearing a solemn Qin high minister tall lacquer crown and heavy black-and-bronze embroidered Qin silk court robe with jade belt plaques, commanding yet deeply burdened expression',
  },
  {
    id: 'huhai',
    desc:
      'A 20-year-old Qin Dynasty young prince (Huhai), youthful smooth clean-shaven face, slightly spoiled arrogant features, hair tied in an aristocratic Qin topknot with a gold-inlaid jade hairpin, wearing a luxurious black-and-scarlet embroidered Qin prince silk robe with gold-rimmed collar',
  },
];

const MOOD_PROMPTS = {
  guarded:
    'Keep the exact same person, face, hair, headwear, Qin clothing, lighting, background, and composition completely unchanged. ONLY change the facial expression: brows slightly furrowed, lips pressed tightly together, chin slightly tucked, eyes narrowed with cold defensive suspicion staring directly at the camera.',
  sweating:
    'Keep the exact same person, face, hair, headwear, Qin clothing, lighting, background, and composition completely unchanged. ONLY change the facial expression: glistening beads of cold sweat on forehead and temples, tense anxious eyes darting nervously sideways, stiff uneasy mouth, visibly flustered and guilty.',
  broken:
    'Keep the exact same person, natural warm skin tone, face, hair, headwear, Qin clothing, lighting, background, and composition completely unchanged (strictly keep natural healthy skin color and normal natural white sclera, NO zombie pale skin, NO red eyes). ONLY change the facial expression: eyebrows furrowed upward in acute distress and dread, glistening sweat on forehead, eyes wide and shaken with panic and defeat, mouth slightly parted as if stunned and losing composure.',
};

const RELATED = [
  {
    key: 'c4_rel_yingzheng',
    prompt:
      'A 49-year-old Qin Shi Huang (First Emperor of Qin, Ying Zheng) in his final days at Shaqiu Palace, majestic gaunt pale emperor face with stern weathered gaze and trimmed dark beard, wearing an imperial black-and-gold Qin dragon-patterned silk robe and imperial beaded mian crown resting beside candlelit sickbed drapes, solemn tragic grandeur. ' +
      PORTRAIT_STYLE,
  },
  {
    key: 'c4_rel_fusu',
    prompt:
      'A 30-year-old Crown Prince Fusu of Qin Dynasty stationed at northern frontier Shangjun, noble upright compassionate face with neatly trimmed short beard, hair tied in Qin warrior-prince topknot with bronze crown band, wearing dark iron-scaled Qin lamellar armor over a black-and-crimson cloak under cold northern frontier torchlight, upright and sorrowful dignity. ' +
      PORTRAIT_STYLE,
  },
  {
    key: 'c4_rel_mengtian',
    prompt:
      'A 55-year-old Qin Dynasty veteran frontier general (Meng Tian), weathered sun-bronzed battle-scarred face, iron-grey beard, wearing heavy black-lacquered Qin lamellar iron armor, bronze shoulder guards and dark crimson military cloak inside a northern border command tent with torches, resolute and loyal bearing. ' +
      PORTRAIT_STYLE,
  },
];

const SCENES = [
  // 3 张开场（c4_open_1 兼作首页封面与背景）
  {
    key: 'c4_open_1',
    prompt:
      'Wide establishing cinematic shot of Shaqiu Platform traveling palace of the Qin Dynasty at oppressive stormy summer midnight, imposing dark rammed-earth terrace and black-tiled Qin timber palace hall silhouetted against brooding storm clouds and faint crescent moon, one warm amber bronze lantern glowing behind heavy dark doors, black Qin banners stirring in hot night wind, wide dark atmospheric composition leaving negative space on left for title overlay. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_open_2',
    prompt:
      'Cinematic night exterior of an ornate Qin Dynasty imperial wenliang sleeping carriage parked along a torch-lit imperial post road, heavy black-and-gold embroidered silk curtains tightly shut, wooden crates of dried salted fish stacked beside escort carts in the flickering torchlight, two shadowy Qin court officials whispering near the wheels. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_open_3',
    prompt:
      'Dramatic close-up interior of a candlelit Qin Dynasty historian chamber at night, unrolled blank bamboo slips tied with hemp cord, a bronze writing brush, black inkstone, carved jade imperial seal and cracked red clay seal impression on a dark lacquered desk, tense flickering shadows. ' +
      SCENE_STYLE,
  },
  // 4 张时辰场景
  {
    key: 'c4_slot_0',
    prompt:
      'Interior of Qin Shi Huang imperial sickbed chamber at Shaqiu Palace in late afternoon dusk, heavy black-and-crimson silk canopies around an imperial couch, bronze incense burner smoking softly, a sealed silk scroll resting beside a jade seal on a low lacquered table. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_slot_1',
    prompt:
      'Dimly lit interior of the Qin Chief of Imperial Carriages private silk tent at midnight, two silhouetted figures hunched closely over a low bronze oil lamp inspecting a jade imperial seal and unrolled bamboo slips, conspiratorial nocturnal atmosphere. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_slot_2',
    prompt:
      'Late-night candlelit study inside Grand Chancellor Li Si traveling headquarters tent, tall stacks of Qin legal bamboo scrolls on dark wooden shelves, a single wavering bronze lamp casting long shadows as an official seal hovers over a bamboo edict. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_slot_3',
    prompt:
      'Early hazy summer dawn on an ancient Qin imperial highway, the grand black-curtained imperial wenliang carriage moving slowly surrounded by escort chariots laden with baskets of salted fish and black Qin flags fluttering in dusty morning mist. ' +
      SCENE_STYLE,
  },
  // 3 件关键物证
  {
    key: 'c4_ev_seal',
    prompt:
      'Dramatic still-life close-up on a dark lacquered table under warm side oil-lamp light: a half-charred silk scroll corner retrieved from bronze censer ashes next to a cracked ancient clay seal impression bearing archaic Chinese seal script texture, faint gray ash dust scattered around, forensic historical artifact photography. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_ev_fish',
    prompt:
      'Dramatic still-life close-up on a dark wooden table under warm lantern light: bound Qin bamboo travel ledger slips beside a hemp-tied wooden tally tag and a woven reed basket containing dried salted fish, bronze weight and ink brush resting nearby. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_ev_edict',
    prompt:
      'Dramatic still-life close-up on a dark lacquered desk under warm oil-lamp side lighting: an unrolled formal Qin bamboo-slip imperial edict tied with silk cords, bearing two distinct clay seal impressions pressed onto wooden sealing blocks at its end, alongside a fine bronze-ferrule writing brush. ' +
      SCENE_STYLE,
  },
  // 5 种结局独立图
  {
    key: 'c4_end_truth',
    prompt:
      'Solemn nocturnal scene inside an ancient Qin stone archive vault (Lantai), a lone historian hands carefully placing a tightly bound bamboo chronicle scroll into a bronze-clasped cedar chest under warm steady oil-lamp glow, timeless historical gravitas. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_end_official',
    prompt:
      'Grand wide shot of Xianyang Imperial Palace courtyard at golden sunrise, rows of Qin ministers in black court robes kneeling solemnly before high stone steps and colossal black-and-gold imperial banners, majestic yet chillingly austere official ceremony. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_end_scapegoat',
    prompt:
      'Atmospheric nocturnal corridor of Xianyang Palace, a young Qin prince standing isolated in dim amber shadows while a cunning eunuch silhouette retreats calmly toward the illuminated imperial seal chamber in the background, cold steel-blue and dark amber contrast. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_end_sealed',
    prompt:
      'Dusty quiet corner of a Qin imperial archive room, hemp-bound bamboo scrolls sealed shut with blank clay stamps resting beside an extinguished bronze oil lamp with a thin wisp of smoke rising into a pale moonbeam, desolate unresolved mood. ' +
      SCENE_STYLE,
  },
  {
    key: 'c4_end_partial',
    prompt:
      'Moody dawn over the empty Shaqiu traveling palace courtyard, half-unrolled bamboo slips left on a rain-dampened stone bench as the distant silhouette of the imperial carriage train disappears into hazy dust along the northern highway, bittersweet incomplete resolution. ' +
      SCENE_STYLE,
  },
];

function compressToPublic(rawPath, pubPath, isPortrait) {
  // 横图 960x536，竖图人像 540x724（与卷宗叁像素规格完全一致）
  const maxDim = isPortrait ? 724 : 960;
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', String(maxDim), rawPath, '--out', pubPath], {
    stdio: 'ignore',
  });
}

async function generateImage(prompt, aspectRatio, refImagePath = null) {
  const parts = [];
  if (refImagePath) {
    const refBuf = fs.readFileSync(refImagePath);
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: refBuf.toString('base64') } });
  }
  parts.push({ text: prompt });

  let lastErr = '';
  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 3; attempt++) {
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
          const txt = (await resp.text()).slice(0, 220);
          lastErr = `${model} HTTP ${resp.status}: ${txt}`;
          if (resp.status === 429) {
            await new Promise((r) => setTimeout(r, 12000 * attempt));
            continue;
          }
          break;
        }
        const json = await resp.json();
        const outParts = json?.candidates?.[0]?.content?.parts || [];
        const img = outParts.find((p) => p?.inlineData?.data)?.inlineData;
        if (!img?.data) {
          lastErr = `${model} empty image (${json?.candidates?.[0]?.finishReason || 'unknown'})`;
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        return { buf: Buffer.from(img.data, 'base64'), mime: img.mimeType || 'image/png', model };
      } catch (e) {
        lastErr = `${model} err: ${e?.message || e}`;
        await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
    }
  }
  throw new Error(lastErr || 'all image models failed');
}

function saveImage(buf, mime, rawJpgPath, pubJpgPath, isPortrait) {
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  const tmpPath = path.join(os.tmpdir(), `c4_img_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`);
  fs.writeFileSync(tmpPath, buf);
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', tmpPath, '--out', rawJpgPath], {
    stdio: 'ignore',
  });
  fs.unlinkSync(tmpPath);
  compressToPublic(rawJpgPath, pubJpgPath, isPortrait);
}

async function runPool(tasks, concurrency = 3) {
  let idx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < tasks.length) {
      const cur = idx++;
      await tasks[cur]();
    }
  });
  await Promise.all(workers);
}

async function main() {
  const tasks = [];

  // 1. 3 位证人 × 4 表情 = 12 张（先 calm，再带参考图生成其余 3 种表情）
  for (const npc of NPCS) {
    const baseKey = `c4_npc_${npc.id}`;
    if (ONLY && !ONLY.has(baseKey) && !['calm', 'guarded', 'sweating', 'broken'].some((m) => ONLY.has(`${baseKey}_${m}`))) {
      continue;
    }
    tasks.push(async () => {
      const calmKey = `${baseKey}_calm`;
      const calmRaw = path.join(RAW_DIR, `${calmKey}.jpg`);
      const calmPub = path.join(PUB_DIR, `${calmKey}.jpg`);
      const calmSelected = !ONLY || ONLY.has(baseKey) || ONLY.has(calmKey);
      if ((FORCE && calmSelected) || !fs.existsSync(calmPub) || fs.statSync(calmPub).size < 8000) {
        console.log(`[GEN] ${calmKey} ...`);
        const res = await generateImage(
          `${npc.desc}, calm composed expression looking straight at the camera. ${PORTRAIT_STYLE}`,
          '3:4'
        );
        saveImage(res.buf, res.mime, calmRaw, calmPub, true);
        console.log(`[OK] ${calmKey} via ${res.model} (${(fs.statSync(calmPub).size / 1024).toFixed(1)}KB)`);
      } else {
        console.log(`[SKIP] ${calmKey}`);
      }

      for (const [mood, moodPrompt] of Object.entries(MOOD_PROMPTS)) {
        const key = `${baseKey}_${mood}`;
        if (ONLY && !ONLY.has(baseKey) && !ONLY.has(key)) continue;
        const rawPath = path.join(RAW_DIR, `${key}.jpg`);
        const pubPath = path.join(PUB_DIR, `${key}.jpg`);
        if (!FORCE && fs.existsSync(pubPath) && fs.statSync(pubPath).size >= 8000) {
          console.log(`[SKIP] ${key}`);
          continue;
        }
        console.log(`[EDIT] ${key} (ref=${calmKey}) ...`);
        const res = await generateImage(moodPrompt, '3:4', fs.existsSync(calmRaw) ? calmRaw : calmPub);
        saveImage(res.buf, res.mime, rawPath, pubPath, true);
        console.log(`[OK] ${key} via ${res.model} (${(fs.statSync(pubPath).size / 1024).toFixed(1)}KB)`);
      }
    });
  }

  // 2. 3 位关联人物（3:4 竖图）
  for (const rel of RELATED) {
    if (ONLY && !ONLY.has(rel.key)) continue;
    tasks.push(async () => {
      const rawPath = path.join(RAW_DIR, `${rel.key}.jpg`);
      const pubPath = path.join(PUB_DIR, `${rel.key}.jpg`);
      if (!FORCE && fs.existsSync(pubPath) && fs.statSync(pubPath).size >= 8000) {
        console.log(`[SKIP] ${rel.key}`);
        return;
      }
      console.log(`[GEN] ${rel.key} ...`);
      const res = await generateImage(rel.prompt, '3:4');
      saveImage(res.buf, res.mime, rawPath, pubPath, true);
      console.log(`[OK] ${rel.key} via ${res.model} (${(fs.statSync(pubPath).size / 1024).toFixed(1)}KB)`);
    });
  }

  // 3. 15 张场景 / 开场 / 时辰 / 物证 / 结局（16:9 横图）
  for (const sc of SCENES) {
    if (ONLY && !ONLY.has(sc.key)) continue;
    tasks.push(async () => {
      const rawPath = path.join(RAW_DIR, `${sc.key}.jpg`);
      const pubPath = path.join(PUB_DIR, `${sc.key}.jpg`);
      if (!FORCE && fs.existsSync(pubPath) && fs.statSync(pubPath).size >= 8000) {
        console.log(`[SKIP] ${sc.key}`);
        return;
      }
      console.log(`[GEN] ${sc.key} ...`);
      const res = await generateImage(sc.prompt, '16:9');
      saveImage(res.buf, res.mime, rawPath, pubPath, false);
      console.log(`[OK] ${sc.key} via ${res.model} (${(fs.statSync(pubPath).size / 1024).toFixed(1)}KB)`);
    });
  }

  await runPool(tasks, 3);
  const count = fs.readdirSync(PUB_DIR).filter((f) => f.startsWith('c4_') && f.endsWith('.jpg')).length;
  console.log(`ALL DONE! public/art c4_*.jpg count = ${count}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
