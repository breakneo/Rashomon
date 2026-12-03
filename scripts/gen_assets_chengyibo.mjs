/**
 * 卷宗拾《诚意伯毒药案》专属写实古风美术批量生成脚本（统一 c10_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 严格对齐明初洪武朝（1375–1380）南京应天府「早春江南细雨」光色与乌纱帽圆领袍服饰，严禁雪夜
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、乌纱帽、官服、背景一致
 * - 支持 --force 全量重绘 或 --only=c10_cover,c10_ev_rx 精准单张重绘
 * - 原始图落盘 art/raw2/c10_*.jpg，自动用 macOS sips 规范压缩至 public/art/c10_*.jpg
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'art', 'raw2');
const PUB_DIR = path.join(ROOT, 'public', 'art');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(PUB_DIR, { recursive: true });

const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key');
  process.exit(1);
}

const FORCE = process.argv.includes('--force');
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const ONLY_SET = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null;

const MODELS = ['gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'];

const PORTRAIT_STYLE =
  'Cinematic historical drama film still, photorealistic portrait photography, early Ming dynasty Hongwu era (1380 CE) Nanjing Yingtianfu judicial chamber on an early spring rainy evening, warm flickering beeswax candle key light, cool misty pale slate-teal spring rain rim light from wooden lattice windows, deep dark lacquered nanmu wood and shadow background with soft vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic early Ming dynasty costume. NO snow, NO winter frost, STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with words, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, early Ming dynasty Hongwu era (1375-1380 CE) Nanjing Yingtianfu imperial palaces and Jiangnan courtyard architecture during early spring light rain, wet dark grey roof tiles, glistening wet blue-stone flagstones, misty pale teal-grey spring rain atmosphere contrasting with warm amber candle lantern light, rich film grain and authentic early Ming historical detail. STRICTLY NO snow, NO ice, NO winter scenery, STRICTLY NO legible Chinese characters, NO readable text, NO plaques with words, NO watermarks, NO borders.';

const CHARS = {
  zhouyi:
    'A 44-year-old early Ming dynasty Imperial Academy of Medicine physician official man (Physician Zhou), slightly gaunt anxious scholar face, thin dark mustache and short goatee, wearing an authentic early Ming black gauze wushamao official hat with two rounded horizontal wings and a muted dark teal-slate round-collar Ming official robe (yuanlingpao) with white inner collar and modest cloth belt, subtle herbal medicine pouch at waist, timid cautious demeanor',
  chenning:
    'A 53-year-old early Ming dynasty harsh Censor-in-Chief and Grand Secretariat faction powerbroker man (Chen Ning), sharp gaunt ruthless face, deep-set cold calculating eyes, neatly trimmed graying beard and mustache, wearing an authentic early Ming black gauze wushamao official hat with rounded wings and a dark crimson-maroon round-collar Ming official robe (yuanlingpao) with embroidered chest rank badge and jade-inlaid belt, intimidating severe bearing',
  tujie:
    'A 41-year-old early Ming dynasty Censor-in-Chief whistleblower scholar-official man (Tu Jie), refined pale tense face, sharp guarded eyes, neat short dark beard, wearing an authentic early Ming black gauze wushamao official hat with rounded wings and a deep indigo-blue round-collar Ming official robe (yuanlingpao) with embroidered rank square and horn belt, restrained nervous yet calculating bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, early Ming wushamao hat, round-collar robe, lighting, background, and framing unchanged. ONLY change the facial expression: brows knitted tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard, early Ming wushamao hat, round-collar robe, lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, beard, early Ming wushamao hat, round-collar robe, lighting, background, and framing unchanged. ONLY change the facial expression: natural pale drained human skin tone (NO green tint, NO zombie look), eyebrows raised in deep anguish and collapse, slightly reddened teary eyes, mouth slightly parted in shock, fine beads of cold sweat, emotionally shattered.',
};

const RELATED = {
  c10_rel_liuji:
    'A 64-year-old early Ming dynasty renowned elder strategist nobleman man (Liu Ji / Earl of Chengyi), frail yet deeply wise dignified gaunt face, long silver-streaked beard, melancholic piercing eyes, wearing a simple dark ink-blue Ming scholar-nobleman cap and loose dark silk robe draped over thin shoulders with a faint wisp of herbal medicine steam in a candlelit rainy Nanjing study',
  c10_rel_zhu:
    'A 52-year-old early Ming dynasty founding Emperor man (Emperor Hongwu Zhu Yuanzhang), strong weathered commanding imperial face, prominent jawline, fierce unreadable watchful eyes, dark royal beard, wearing authentic early Ming black silk yishanguan imperial folded crown and opulent dark-gold dragon-embroidered round-collar Ming imperial robe, seated half in dramatic palace shadow behind warm amber lantern light',
  c10_rel_liulian:
    'A 28-year-old early Ming dynasty young scholar-official man (Liu Lian, eldest son of Liu Ji), earnest pale sorrowful face, clean-shaven or very light youthful stubble, resolute grief-stricken eyes, wearing an authentic early Ming black wushamao hat and dark slate-green round-collar Ming official robe, clutching a sealed dark cloth-wrapped book bundle close to his chest in rainy dim candlelight',
  c10_rel_yangxian:
    'A 36-year-old early Ming dynasty ambitious Zhedong high-ranking civil official man (Yang Xian), sharp handsome aristocratic face, keen proud eyes, short neat dark mustache, wearing an authentic early Ming black wushamao hat and rich dark crimson-violet round-collar Ming official robe with ornate gold-trimmed belt, poised in dramatic side candlelight',
};

const SCENES = {
  c10_cover: [
    '16:9',
    'Early Ming dynasty Nanjing Yingtianfu Chengyi Earl residence courtyard and red-pillared timber pavilion on a misty early spring rainy evening, fine silver spring raindrops falling through pale willow mist onto wet dark grey roof tiles and glistening blue-stone flagstones, warm amber paper lanterns glowing inside the wooden lattice pharmacy room on the right side while vast dark rain-washed courtyard and misty palace roofs recede on the left for movie poster composition, ominous poetic Jiangnan mystery mood, blank wooden eaves with no plaque text',
  ],
  c10_open_1: [
    '16:9',
    'High aerial cinematic wide shot of early Ming dynasty Nanjing Yingtianfu walled capital city in early spring light rain, misty Qinhuai canal and endless wet dark grey tiled roofs surrounded by tender spring willow mist, crimson timber gates of the Grand Secretariat complex glowing faintly with amber lanterns at dusk, zero snow',
  ],
  c10_open_2: [
    '16:9',
    'Interior of a dim early Ming dynasty aristocratic wooden sickroom in Nanjing during spring rain, heavy dark wood bed curtains half drawn, a celadon porcelain medicine bowl steaming faintly with dark bitter herbal decoction on a lacquered tray beside flickering candles, rain streaking outside the lattice window, chilling suspicious atmosphere',
  ],
  c10_open_3: [
    '16:9',
    'Close-up cinematic still life on an early Ming dynasty Censorate dark hardwood judicial desk at rainy twilight, an unrolled aged official dossier scroll with blurred unreadable ink strokes, a cracked celadon porcelain bowl with dark herbal residue, a vermilion cinnabar seal, and a folded sealed letter pouch beside a single trembling beeswax candle, rain mist visible through lattice window behind',
  ],
  c10_slot_0: [
    '1:1',
    'Empty architectural interior of the early Ming dynasty Grand Secretariat council hall in Nanjing during overcast early spring rain, NO people, NO officials, tall vermilion lacquered timber pillars, carved dark nanmu wood folding screen, empty Ming dynasty high-backed wooden armchairs around a long conference table holding tied hemp stacks of blank rolled dossiers and flickering brass candlesticks, misty rain falling onto wet courtyard stones and tender spring blossoms outside the open doorway',
  ],
  c10_slot_1: [
    '1:1',
    'Early Ming dynasty apothecary and herbal decoction side-chamber inside Chengyi Earl mansion in Nanjing on a rainy spring morning, dark earthenware medicine pots simmering over glowing charcoal braziers, wooden herb drawers, a celadon bowl on a tray, cold damp mist drifting through open lattice door',
  ],
  c10_slot_2: [
    '1:1',
    'Rain-swept marble terrace and towering crimson eaves of Fengtian Imperial Audience Hall in early Ming Nanjing, misty spring rain veiling the grand steps, solitary bronze incense burners trailing thin pale smoke, solemn awe-inspiring and chilling imperial distance, no plaque text',
  ],
  c10_slot_3: [
    '1:1',
    'Empty interior of the early Ming dynasty Yingtianfu Censorate retrial courtroom at rainy evening, NO people, NO western hammer gavel, tall dark lacquered judicial bench with a flat rectangular rosewood Chinese judicial slap-block (jingtangmu), inkstone, bamboo tally box, and tall brass candle stands casting long reflections on wet blue-stone floor, misty early spring rain visible through tall open wooden doors behind',
  ],
  c10_ev_rx: [
    '1:1',
    'Detailed overhead close-up of an aged early Ming imperial medical ledger opened on a dark hardwood desk beside a small red vermilion-tinted amendment slip with blurred unreadable calligraphic strokes and tiny red seal stamp, next to a cracked pale-green celadon porcelain bowl containing dark dried bitter herbal medicine dregs and a brass spoon under warm candlelight, strictly no legible characters',
  ],
  c10_ev_danyang: [
    '1:1',
    'Detailed overhead close-up on an early Ming dynasty dark lacquered hardwood desk lit ONLY by a traditional Chinese brass candlestick with beeswax candle (NO glass kerosene lamp, NO modern lamp), showing a wooden official tally token, a half-rolled aged rice-paper scroll stained with soft vermilion red brush smears and a broken red wax seal, plus a small folded slip of aged hemp paper tucked beneath, shallow depth of field with rain-wet courtyard blurred beyond the lattice window, strictly abstract unreadable blurred ink washes only, NO legible characters, NO Latin letters',
  ],
  c10_ev_memorial: [
    '1:1',
    'Detailed overhead close-up of a torn aged yellow-silk-trimmed palace diary draft booklet with unreadable ink brush lines, resting beside a tightly tied dark indigo brocade book pouch sealed with hemp cord and a faint red official cipher seal stamp on a dark wooden desk under candlelight, strictly no legible characters',
  ],
  c10_end_truth: [
    '16:9',
    'Early morning sunlight breaking through clearing Jiangnan spring rain clouds over early Ming Nanjing palace archives, an imperial historian reverently placing a freshly sealed case scroll into a dark stone archive coffer on a wooden desk, golden dawn shafts illuminating wet eaves and gentle mist, solemn historical vindication',
  ],
  c10_end_curved: [
    '16:9',
    'Grand crimson courtyard of early Ming Nanjing imperial palace after spring rain, workers quietly lowering an uninscribed dark wooden signboard from the Grand Secretariat gate under pale overcast sky while ceremonial incense rises undisturbed, cold ironic political grandeur, no readable text',
  ],
  c10_end_scapegoat: [
    '16:9',
    'Bleak rainy early spring morning outside Nanjing stone city gate, a lone bound low-ranking physician in plain grey robes being escorted away into misty rain by Ming guards while towering dark red palace walls stand untouched in the distant haze, desaturated cold slate-teal tone',
  ],
  c10_end_sealed: [
    '16:9',
    'Dim dusty wooden archive shelves inside an empty early Ming Nanjing Censorate storeroom at rainy dusk, thick hemp-tied bundles of old case dossiers locked behind iron latch, a burnt-out candle with a thin wisp of pale smoke curling upward beside rain-streaked lattice window',
  ],
  c10_end_partial: [
    '16:9',
    'Half-open dark wooden lattice doorway of a Nanjing courtyard overlooking rain-slicked blue-stone tiles and misty weeping willows at pale dawn, an overturned celadon medicine cup and a damp half-unrolled scroll resting on the stone threshold, melancholic unfinished mystery mood',
  ],
};

function maxSideFor(name) {
  if (name.includes('_npc_') || name.includes('_rel_') || name.includes('_slot_')) return 640;
  if (name.includes('_cover') || name.includes('_open_')) return 1600;
  if (name.includes('_end_')) return 1400;
  if (name.includes('_ev_')) return 420;
  return 1200;
}

function compressToPublic(name, rawPath) {
  const pubPath = path.join(PUB_DIR, `${name}.jpg`);
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', String(maxSideFor(name)), rawPath, '--out', pubPath], {
    stdio: 'ignore',
  });
  const kb = (fs.statSync(pubPath).size / 1024).toFixed(1);
  console.log(`[OK] ${name}.jpg (${kb}KB)`);
}

async function generateImage(name, prompt, aspectRatio, refImagePath = null) {
  const rawPath = path.join(RAW_DIR, `${name}.jpg`);
  const pubPath = path.join(PUB_DIR, `${name}.jpg`);
  const shouldForce = FORCE || (ONLY_SET && ONLY_SET.has(name));
  if (ONLY_SET && !ONLY_SET.has(name)) {
    return fs.existsSync(rawPath) ? rawPath : null;
  }
  if (!shouldForce && fs.existsSync(pubPath) && fs.statSync(pubPath).size > 8000 && fs.existsSync(rawPath)) {
    console.log(`[SKIP] ${name}.jpg`);
    return rawPath;
  }

  const parts = [];
  if (refImagePath && fs.existsSync(refImagePath)) {
    const b64 = fs.readFileSync(refImagePath).toString('base64');
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } });
  }
  parts.push({ text: prompt });

  let lastErr = '';
  for (const model of MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const body = {
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio },
          },
        };
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!resp.ok) {
          const txt = (await resp.text()).slice(0, 220);
          lastErr = `${model} HTTP ${resp.status}: ${txt}`;
          if (resp.status === 429) await new Promise((r) => setTimeout(r, 12000 * attempt));
          else if (resp.status === 400 && txt.includes('imageConfig')) {
            const fallbackResp = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts }],
                generationConfig: { responseModalities: ['IMAGE'] },
              }),
            });
            if (fallbackResp.ok) {
              const fj = await fallbackResp.json();
              const fp = fj?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
              if (fp?.data) {
                const tmpOut = path.join(os.tmpdir(), `${name}_raw.${(fp.mimeType || '').includes('png') ? 'png' : 'jpg'}`);
                fs.writeFileSync(tmpOut, Buffer.from(fp.data, 'base64'));
                execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', tmpOut, '--out', rawPath], { stdio: 'ignore' });
                fs.unlinkSync(tmpOut);
                compressToPublic(name, rawPath);
                return rawPath;
              }
            }
            break;
          }
          continue;
        }
        const json = await resp.json();
        const imgPart = json?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
        if (!imgPart?.data) {
          lastErr = `${model} no inlineData (${json?.candidates?.[0]?.finishReason || 'unknown'})`;
          await new Promise((r) => setTimeout(r, 3000 * attempt));
          continue;
        }
        const tmpOut = path.join(os.tmpdir(), `${name}_raw.${(imgPart.mimeType || '').includes('png') ? 'png' : 'jpg'}`);
        fs.writeFileSync(tmpOut, Buffer.from(imgPart.data, 'base64'));
        execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', tmpOut, '--out', rawPath], { stdio: 'ignore' });
        fs.unlinkSync(tmpOut);
        compressToPublic(name, rawPath);
        return rawPath;
      } catch (e) {
        lastErr = `${model} err: ${e?.message || e}`;
        await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
    }
  }
  throw new Error(`FAILED ${name}: ${lastErr}`);
}

async function runPool(tasks, concurrency = 3) {
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < tasks.length) {
      const cur = idx++;
      results[cur] = await tasks[cur]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));
  return results;
}

// 1) 三位证人：先生成 calm，再基于 calm 生成 guarded / sweating / broken
const charTasks = Object.entries(CHARS).map(([cid, desc]) => async () => {
  const calmName = `c10_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`c10_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
  }
});

// 2) 四位关联人物
const relTasks = Object.entries(RELATED).map(([name, desc]) => async () => {
  await generateImage(name, `${desc}. ${PORTRAIT_STYLE}`, '1:1');
});

// 3) 封面、开场、时辰、物证、结局
const sceneTasks = Object.entries(SCENES).map(([name, [ar, prompt]]) => async () => {
  await generateImage(name, `${prompt}. ${SCENE_STYLE}`, ar);
});

await runPool([...charTasks, ...relTasks, ...sceneTasks], 3);
console.log('ALL 32 CASE-10 ART ASSETS READY!');
