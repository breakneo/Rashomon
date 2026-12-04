/**
 * 稗官公案《洪福院停棺案》专属北宋明道春雨写实古风美术批量生成脚本（统一 hfy_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：北宋明道元年二月至明道二年春（公元 1032—1033 年），东京开封城西洪福院、内东门与垂拱殿，
 *   春雨霏微青灰冷湿光影与殿内暖橘蜜蜡烛火冷暖对比；严守北宋圆领袍、展脚/软脚幞头、宋代冠服与建筑斗拱形制，
 *   严禁明清官帽补服、清代辫发、汉唐服制、积雪及一切文字牌匾
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、宋服、光影与背景一致
 * - 原始图落盘 art/raw2/hfy_*.jpg，自动用 macOS sips 规范压缩至 public/art/hfy_*.jpg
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
const ONLY_ARG = process.argv.find((a) => a.startsWith('--only='));
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null;

const MODELS = ['gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'];

const PORTRAIT_STYLE =
  'Cinematic historical drama film still, photorealistic portrait photography, Northern Song dynasty Mingdao reign (1032-1033 CE) inside the solemn timber Censorate inquiry hall in Kaifeng (Bianjing) during a continuous misty spring rain, dramatic cool-warm lighting contrast: cool moist celadon-slate spring rain window light on one side behind warm flickering amber beeswax candlelight on the subject face, dark wet lacquered Song timber pillars and carved wooden lattice screen background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered with comfortable headroom, 3/4 turned body looking toward camera, realistic skin texture, authentic Northern Song dynasty historical clothing (Song round-collar silk robes gongfu, Song black lacquered futou official hats or soft cloth headwraps; STRICTLY NO Ming/Qing official hats, NO square chest rank badges buzi, NO Manchu queues, NO Han dynasty caps, NO modern glasses or clothing). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Northern Song dynasty Mingdao reign (1032-1033 CE) in Kaifeng (Bianjing) royal palace courtyards and western-suburb Hongfuyuan Buddhist convent during a soft continuous misty spring rain, moist cool slate-blue and celadon-grey rainy atmosphere contrasted with warm glowing amber beeswax candles in bronze candlesticks and carved wooden oiled-paper Song palace lanterns, authentic Northern Song timber bracket architecture (dougong) with dark wet grey-green roof tiles, wet bluestone courtyards, rain-washed spring willow branches and damp crimson-lacquered wooden doors (STRICTLY NO Ming/Qing Forbidden City golden roofs, NO snow, NO winter ice, NO glass kerosene lamps, NO modern objects). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques, NO banners with letters, NO watermarks, NO borders.';

const CHARS = {
  zhangzhong:
    'A 57-year-old Northern Song dynasty veteran palace attendant and convent coffin guard man (Zhang Zhong), weathered lined humble face with graying temples and sparse short gray-black stubble, anxious cautious deep-set eyes, wearing an authentic Northern Song dynasty rain-dampened muted slate-brown and dark-indigo round-collar coarse silk palace attendant robe tied with a plain dark belt and a soft black cloth Song attendant cap (ruanjiao futou), hunched respectful yet secretly haunted bearing',
  luochongxun:
    'A 54-year-old Northern Song dynasty Chief Palace Eunuch official man (Luo Chongxun, Director of Inner Attendants), smooth pale clean-shaven aristocratic face (STRICTLY NO beard, NO mustache, NO stubble), narrow sharp calculating eyes, subtle cold sly half-smile, wearing an authentic Northern Song dynasty opulent deep aubergine-purple round-collar wide-sleeved court silk robe with subtle tonal cloud embroidery (STRICTLY NO dragon, NO square chest badge), dark carved jade official belt, and an authentic Northern Song black lacquered curved-wing palace eunuch futou cap fitting cleanly inside frame, formidable courtly cunning',
  chentaiyi:
    'A 52-year-old Northern Song dynasty senior imperial court physician official man (Chen Jing, Shangyao Fengyu), refined scholarly composed face with careful observant eyes, neatly trimmed graying mustache and short scholar beard, wearing an authentic Northern Song dynasty dark celadon-green round-collar wide-sleeved official silk robe (qingse gongfu) with dark leather girdle belt and an authentic Northern Song black lacquered straight-winged futou official hat (zhanjiao futou, medium-length horizontal wings fitting cleanly inside frame), restrained conscientious physician dignity',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Song hat/cap, beard (or clean-shaven face if beardless), Northern Song attire, cool spring rain and warm candlelight lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and tense, chin slightly drawn back, guarded defensive suspicious eyes staring at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Song hat/cap, beard (or clean-shaven face if beardless), Northern Song attire, cool spring rain and warm candlelight lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, startled uneasy eyes glancing slightly aside, tense stiff mouth, visibly rattled and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Song hat/cap, beard (or clean-shaven face if beardless), Northern Song attire, cool spring rain and warm candlelight lighting, background, and framing unchanged. ONLY change the facial expression: natural slightly pale human skin tone (NEVER grey, NEVER zombie-like), eyebrows raised in deep anguish and collapse, moist reddened eyes, trembling slightly parted mouth in defeat, emotionally shattered.',
};

const RELATED = {
  hfy_rel_renzong:
    'A 24-year-old Northern Song dynasty young Emperor man (Emperor Renzong Zhao Zhen in 1033 CE), noble handsome youthful imperial face etched with quiet grief and solemn resolve, faint youthful mustache, wearing an authentic Northern Song dynasty deep crimson-scarlet round-collar wide-sleeved imperial court silk robe with subtle woven medallions (NO Qing yellow dragon robe, NO square badge) and an authentic Northern Song black lacquered straight-winged emperor futou hat (zhanjiao futou fitting cleanly inside frame), poignant imperial melancholy',
  hfy_rel_liutaihou:
    'A 64-year-old Northern Song dynasty Empress Dowager woman (Empress Dowager Liu, Zhangxian Mingsu), regal formidable elder imperial face with deep piercing authoritative eyes, refined silver-streaked hair dressed beneath an authentic Northern Song pearl-and-floral imperial empress crown (Song fengguan with delicate white pearls), wearing an authentic Northern Song deep midnight-indigo and crimson embroidered wide-sleeved ceremonial empress court robe (Song huiyi), towering intimidating composure',
  hfy_rel_lvyijian:
    'A 55-year-old Northern Song dynasty Grand Chancellor statesman man (Lv Yijian), dignified sagacious weathered scholar-official face, deep penetrating farsighted eyes, neatly trimmed graying beard and mustache, wearing an authentic Northern Song dynasty deep purple-crimson senior chancellor round-collar wide-sleeved silk official robe (zise gongfu) with gold-inlaid jade official girdle belt and an authentic Northern Song black lacquered straight-winged futou official hat (zhanjiao futou fitting cleanly inside frame), calm resolute statesmanship',
  hfy_rel_zhaoyuanyan:
    'A 48-year-old Northern Song dynasty upright Imperial Prince man (Prince Yan Zhao Yuanyan, Eighth Imperial Uncle), strong principled stern royal face, fearless righteous eyes, full neatly trimmed dark beard, wearing an authentic Northern Song dynasty rich dark crimson-red round-collar wide-sleeved imperial prince silk robe with ornate jade girdle belt and an authentic Northern Song black lacquered straight-winged futou official hat (zhanjiao futou fitting cleanly inside frame), commanding moral authority',
};

const SCENES = {
  hfy_cover: [
    '16:9',
    'Atmospheric Northern Song dynasty misty spring rain night over the quiet western-suburb Hongfuyuan Buddhist convent temple hall in Kaifeng rising on the right side, wet dark-grey curved Song timber eaves with bare dark wooden dougong brackets (STRICTLY NO hanging wooden plaques or signboards beneath the eaves), warm glowing amber oiled-paper palace lanterns hanging beneath the wet eaves illuminating rain-slicked bluestone steps and dark crimson wooden lattice doors, delicate rain-washed willow branches and silver falling spring rain filling the misty left side for cinematic poster negative space, STRICTLY NO text, NO plaques, NO characters',
  ],
  hfy_open_1: [
    '16:9',
    'Wide cinematic establishing shot of a misty spring rain night outside the dark wet crimson wooden Inner East Gate (Neidongmen) of the Northern Song Kaifeng imperial palace, silver rain streaks falling through amber lantern light onto wet bluestone paving, palace attendants in dark Song rain cloaks quietly carrying a plain humble narrow unpainted cedar wooden coffin through a narrow side gateway into the rainy dark, tense secretive palace mystery',
  ],
  hfy_open_2: [
    '16:9',
    'Dramatic rainy midnight courtyard confrontation outside a partially breached grey-brick Song palace wall beside Hongfuyuan convent, wet fallen bricks and rain puddles reflecting flickering amber paper lanterns, an authoritative Northern Song Grand Chancellor in deep purple official robe and straight-winged futou hat standing resolutely under an oiled-paper umbrella confronting a startled palace eunuch beside a grand ornate lacquered imperial coffin waiting in the mist, tense historical drama',
  ],
  hfy_open_3: [
    '16:9',
    'Solemn cinematic wide interior shot inside the candlelit mortuary hall of Hongfuyuan Buddhist convent in spring rain, tall damp Song timber columns, dozens of warm flickering beeswax candles in tall bronze stands casting golden light across a grand opened dark-lacquered imperial coffin draped with folded crimson-and-gold silk ceremonial robes while rain streaks down open wooden lattice doors behind a grieving young Song emperor silhouette, deeply moving mystery atmosphere',
  ],
  hfy_slot_0: [
    '1:1',
    'Quiet warm candlelit interior of a Northern Song imperial inner-palace birth chamber corridor near Neidongmen at misty spring dawn, carved Song timber lattice screens, a neatly folded crimson brocade infant swaddling cloth resting beside a lacquered wooden gift tray holding rolled bolts of fine silk, small silver ingots, and a tied hemp-paper reward register on a low rosewood table lit by beeswax candles, hushed palace secret atmosphere, STRICTLY NO text',
  ],
  hfy_slot_1: [
    '1:1',
    'Dimly lit Northern Song imperial concubine bedchamber during a rainy dusk, sheer celadon silk bed curtains half-drawn beside a dark carved Song wooden table holding a steaming dark ceramic herbal medicine bowl, a folded blank stitched paper pulse ledger, and a small bronze censer trailing faint white smoke while heavy spring rain darkens the closed wooden lattice doors outside, heavy mournful tension, STRICTLY NO text',
  ],
  hfy_slot_2: [
    '1:1',
    'Rain-soaked midnight courtyard of western-suburb Hongfuyuan convent in Northern Song Kaifeng, cold slate-blue spring rain pouring over half-laid damp grey bricks and a freshly demolished gap in a brick courtyard wall, warm amber lantern light catching the contrast between a discarded plain narrow cedar coffin lid and a grand heavy dark-lacquered Song imperial coffin resting under the timber veranda, dramatic rainy suspense, STRICTLY NO text',
  ],
  hfy_slot_3: [
    '1:1',
    'Solemn candlelit interior of Hongfuyuan convent hall on a misty spring morning, cool celadon rainy daylight slanting through tall wooden lattice doors onto warm flickering beeswax candles around an ornate opened dark-lacquered imperial coffin, glimpsing folded shimmering imperial silk ceremonial robes and a sealed ceramic jar of silvery quicksilver resting quietly on a nearby lacquer tray, awe-inspiring revelation mood, STRICTLY NO text',
  ],
  hfy_ev_birth: [
    '1:1',
    'Detailed macro studio close-up on a dark Northern Song lacquered courtroom table in cool rainy window light and warm beeswax candlelight: an aged opened Northern Song stitched yellow-hemp imperial treasury reward ledger showing ONLY faint abstract blurred ink brush strokes and subtle vermilion red seal impressions (STRICTLY NO legible Chinese characters or letters), resting beside a small folded bolt of crimson silk brocade and a polished silver tael ingot, authentic historical evidence still life',
  ],
  hfy_ev_wall: [
    '1:1',
    'Detailed overhead studio close-up on a dark Northern Song wooden evidence table in cool spring rain light and warm candlelight: an unrolled damp Northern Song Palace Guard patrol scroll showing ONLY faint abstract blurred ink brush marks and a weathered wooden night-watch tally token (STRICTLY NO legible Chinese characters or letters), resting beside a wet broken fragment of grey Song courtyard brick with fresh pale lime mortar and rain droplets, authentic historical forensic still life',
  ],
  hfy_ev_coffin: [
    '1:1',
    'Detailed macro studio close-up on a dark Northern Song lacquered table in cool rainy light and warm beeswax candlelight: a gleaming thick-walled Song celadon ceramic apothecary jar tilted slightly beside a dark slate saucer holding a small shimmering bead pool of bright liquid silvery mercury, resting next to a folded corner of ornate embroidered crimson-gold silk ceremonial fabric and an official stitched inspection tally with a vermilion seal impression (STRICTLY NO legible Chinese characters or letters)',
  ],
  hfy_end_truth: [
    '16:9',
    'Majestic cinematic wide shot of the Northern Song Kaifeng imperial palace and Hongfuyuan convent bluestone courtyard at soft clearing dawn just after spring rain, warm golden morning sunlight breaking through pale silver mist over wet dark-grey curved Song roofs and fresh green spring willow trees, an upright Northern Song Censor-in-Chief in dark official robe and straight-winged futou hat standing calmly on the wet stone steps holding a tied crimson-silk memorial scroll, clear solemn historical vindication, STRICTLY NO plaques or text',
  ],
  hfy_end_curved: [
    '16:9',
    'Quiet opulent interior of a Northern Song imperial palace audience side-hall on a dreary overcast rainy afternoon, lit by warm beeswax candles in bronze stands and carved wooden oiled-paper lanterns, a neatly tied official dossier box sealed with red wax resting untouched beside a glowing celadon incense burner and tea service on a dark lacquered desk while endless spring rain falls outside closed wooden lattice doors, stifling gilded court silence, STRICTLY NO calligraphy or text',
  ],
  hfy_end_scapegoat: [
    '16:9',
    'Bleak rain-drenched alley outside damp dark grey-brick Northern Song Kaifeng imperial prison walls during cold spring rain, a solitary elderly Song court physician stripped of his official hat wearing a plain damp celadon inner robe escorted away into the misty rain by two Song yamen bailiffs in dark cloth caps while grand warm-lit imperial palace roofs rise untouched through the distant rain fog, tragic melancholic tone',
  ],
  hfy_end_sealed: [
    '16:9',
    'Dim damp Northern Song imperial Censorate archive storeroom at misty rainy twilight, a narrow shaft of cool slate-grey rainy light cutting across dusty dark timber shelves onto a hemp-tied wooden case chest holding an unrolled blank scroll and sealed ceramic jar locked away untouched, quiet unresolved historical melancholy, STRICTLY NO text or labels',
  ],
  hfy_end_partial: [
    '16:9',
    'Half-open damp dark crimson wooden lattice doors of a Northern Song Kaifeng Censorate hall looking out onto a misty rain-swept bluestone courtyard at dusk, completely plain bare muted plaster and dark Song timber interior walls (STRICTLY NO wall scrolls, NO plaques, NO banners, NO characters anywhere), a single flickering beeswax candle in a bronze dish, an unrolled blank hemp scroll, and a small celadon medicine jar resting on the dark wooden magistrate table in cool-warm rainy shadow',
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
  if (ONLY_SET && !ONLY_SET.has(name)) {
    return rawPath;
  }
  if (!FORCE && fs.existsSync(pubPath) && fs.statSync(pubPath).size > 8000 && fs.existsSync(rawPath)) {
    console.log(`[SKIP] ${name}.jpg`);
    return rawPath;
  }

  const parts = [];
  if (refImagePath) {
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

// 1) 三位证人：先生成 calm，再基于 calm 图生图生成 guarded / sweating / broken
const charTasks = Object.entries(CHARS).map(([cid, desc]) => async () => {
  const calmName = `hfy_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`hfy_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 HONGFUYUAN ART ASSETS READY!');
