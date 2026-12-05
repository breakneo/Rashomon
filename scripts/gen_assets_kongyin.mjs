/**
 * 朝堂大狱（新 4 阶）《洪武空印案》专属明初洪武十五年暮春南京应天府户部与都察院写实古风美术批量生成脚本（统一 ky_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：明 · 洪武十五年暮春（公元 1382 年春）南京应天府（金陵）户部清吏司与都察院审录堂，
 *   江南暮春阴雨湿寒（rain），冷灰蓝江南春雨雾气与深红漆柱、暖琥珀蜂蜡烛光强烈对比；
 *   严守明初洪武服制（明代黑色圆角双翅乌纱帽 wushamao、明代盘领宽袖圆领官袍、革带、明代儒生黑色方巾与交领宽袖长衫、
 *   明太祖乌纱翼善冠与团龙黄袍、全员蓄长发束冠），严禁任何清代剃发辫子/马蹄袖/顶戴红缨暖帽/朝珠/民国服饰/玻璃煤油灯/现代物件；
 *   严格无任何文字、招牌字、牌匾字、水印、边框
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、明初服饰、光影与背景一致
 * - 原始图落盘 art/raw2/ky_*.jpg，自动用 macOS sips 规范压缩至 public/art/ky_*.jpg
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
  'Cinematic historical drama film still, painterly realistic oil-and-ink historical portrait photography, Early Ming dynasty Nanjing Yingtianfu (1382 CE, Hongwu 15th year, late spring) Ministry of Revenue and Censorate hall during cold damp Jiangnan spring rain, cool misty slate-grey spring rain visible through dark carved Ming wooden lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, dark cedar timber pillars and plain bare muted ochre-grey wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Early Ming dynasty 1382 attire and full-hair hairstyles (Ming black gauze winged official hat wushamao with two horizontal rounded side wings, Ming round-collar wide-sleeve official robe yuanlingpao with leather belt, or Ming scholar black four-cornered cap fangjin with cross-collar wide-sleeve linen robe; STRICTLY NO Qing shaved forehead or queue braid, NO Qing conical red-tassel hat or finial knob, NO Qing horse-hoof cuffs, NO Qing court beads, NO modern clothes, NO glasses, NO glass kerosene lamps). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, atmospheric realistic oil-and-ink historical photography, Early Ming dynasty Nanjing Yingtianfu (1382 CE, Hongwu 15th year, late spring) Ministry of Revenue archive halls, official post-station, and Censorate interrogation chamber in cold damp Jiangnan spring rain, dark grey clay-tiled curved Ming eaves glistening in steady rain, dark vermilion and weathered cedar wooden columns, wet bluestone courtyards with damp spring moss and falling pale willow catkins, warm flickering amber beeswax pillar candles in bronze stands and traditional plain carved wooden palace lanterns with translucent silk panels (STRICTLY NO modern buildings, NO electric lights, NO glass hurricane/kerosene lamps, NO Qing dynasty queues or hats, NO modern clothes). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed wooden plaques (leave all lintel and wall spaces completely bare plain wood or empty plaster), NO couplets, NO wall scrolls with text, NO banners with letters, NO watermarks, NO borders.';

const CHARS = {
  xuzhen:
    'A 36-year-old Early Ming dynasty prefectural fiscal escort junior official man (Xu Zhen, Prefectural Registrar of Chuzhou), travel-worn lean anxious face with dark tired rings under worried honest eyes, short neat dark mustache and chin whiskers, wearing an authentic Early Ming black gauze official hat (wushamao with horizontal rounded side wings) and a rain-dampened plain dark slate-green 8th-rank Ming round-collar wide-sleeve silk-cotton official robe (yuanlingpao) with white inner collar edge and dark leather belt, humble stressed provincial official bearing',
  wangde:
    'A 48-year-old Early Ming dynasty Ministry of Revenue chief clerk senior official man (Wang De, Secretary of Zhejiang Bureau), sharp gaunt calculating austere face with cold narrowed suspicious eyes and deep frown lines, neatly trimmed thin graying mustache and short pointed beard, wearing an authentic Early Ming black gauze stiff-winged official hat (wushamao) and a rich dark indigo-blue 6th-rank Ming round-collar wide-sleeve brocade official robe (yuanlingpao) with carved horn belt, haughty guarded metropolitan bureaucrat bearing',
  zhengshili:
    'A 42-year-old Early Ming dynasty upright Jiangnan scholar petitioner man (Zheng Shili of Ninghai), thin resolute noble scholarly face with clear righteous deep-set eyes and firm jaw, neat modest dark beard and mustache, wearing an authentic Early Ming black folded cloth scholar cap (fangjin / four-cornered flat cap) over full tied hair and a clean washed muted sky-grey-blue Ming cross-collar wide-sleeve cotton-silk scholar robe (changshan) with dark cotton trim and simple cloth sash, dignified fearless principled literati bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, Early Ming hat (wushamao or fangjin), Early Ming wide-sleeve robe, damp spring rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: brows knitted tightly, lips pressed cold and firm, chin slightly drawn back, guarded defensive eyes staring warily at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard, Early Ming hat (wushamao or fangjin), Early Ming wide-sleeve robe, damp spring rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense strained mouth, visibly cornered and rattled.',
  broken:
    'Keep the EXACT same person, face, age, beard, Early Ming hat (wushamao or fangjin), Early Ming wide-sleeve robe, damp spring rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained grief-stricken face, eyebrows raised inward in deep anguish and emotional collapse, natural clear tear-filled glistening eyes with a few teardrops on cheeks (keep the whites of the eyes completely natural white, STRICTLY NO red bloodshot eyes or red eyeshadow), mouth slightly parted in helpless despair, light cold sweat on temples.',
};

const RELATED = {
  ky_rel_zhuyuanzhang:
    'A 55-year-old Early Ming dynasty founding Emperor (Emperor Hongwu, Zhu Yuanzhang), commanding resolute weathered square-jawed imperial face with piercing fierce stern eyes radiating absolute sovereign wrath, strong short graying beard and mustache, wearing an authentic Early Ming black silk imperial winged crown cap (yishanguan with two upward-folded back flaps) and a majestic dark golden-yellow Ming round-collar wide-sleeve imperial dragon robe with jade-plated leather belt, overwhelming Early Ming monarch majesty',
  ky_rel_zhengshiyuan:
    'A 47-year-old Early Ming dynasty upright provincial surveillance official man (Zheng Shiyuan), gaunt weary dignified scholar-official face with calm unyielding eyes despite hardship, neat dark graying beard, wearing an authentic Early Ming black gauze winged official hat (wushamao) and a dark crimson-maroon 5th-rank Ming round-collar wide-sleeve silk official robe with plain leather belt, solemn honorable Early Ming official bearing',
  ky_rel_fangxiaoru:
    'A 26-year-old Early Ming dynasty renowned young Confucian scholar man (Fang Xiaoru of Ninghai), clear luminous refined scholarly face with earnest luminous eyes and quiet moral steel, clean-shaven or very faint youthful beard, wearing an authentic Early Ming black cloth scholar cap (fangjin) and a crisp pale celadon-white Ming cross-collar wide-sleeve scholar robe with dark woven edge trim, noble early Ming literati bearing',
  ky_rel_yeziqi:
    'A 54-year-old Early Ming dynasty seasoned Jiangnan literatus elder man (Ye Ziqi of Longquan), weathered contemplative deep-eyed scholar face marked by prison reflection and quiet sorrow, flowing neatly kept graying beard, wearing an authentic Early Ming simple dark cloth scholar headwrap cap (rujin) and a humble faded earthy-brown Ming cross-collar wide-sleeve scholar robe, austere observant chronicler bearing',
};

const SCENES = {
  ky_cover: [
    '16:9',
    'Full-bleed edge-to-edge widescreen 16:9 image filling the ENTIRE frame completely (STRICTLY NO black bars, NO letterboxing, NO top or bottom black margins, NO cinematic frame borders). Atmospheric wide cinematic view of Early Ming dynasty Nanjing Yingtianfu Ministry of Revenue and Censorate courtyard under steady cold late-spring rain at dusk (1382 CE): grand dark clay-tiled curved Ming hall roofs, damp vermilion wooden pillars, wet bluestone steps reflecting warm amber light from two plain hexagonal silk palace lanterns on the right side (STRICTLY NO characters on lanterns or eaves, completely blank bare wooden lintels without plaques), soft rain mist enveloping distant Ming city ramparts and weeping spring willows, leaving moody cool slate-blue spring rain negative space on the left side for poster composition',
  ],
  ky_open_1: [
    '16:9',
    'Moody wide cinematic shot of a rain-drenched Early Ming dynasty official courier post-station and canal wharf outside Nanjing city walls in cold late-spring rain (1382 CE): wet stone steps, dark grey tiled roofs dripping rain, two Ming junior officials in wet dark blue rain capes and woven bamboo hats disembarking from a wooden riverboat carrying leather-bound wooden document chests through pale blue-grey Jiangnan spring mist, glowing warm beeswax lanterns inside the timber gatehouse (STRICTLY NO text, NO plaques, NO Qing queues)',
  ],
  ky_open_2: [
    '16:9',
    'Dramatic wide cinematic shot inside the dim damp Early Ming dynasty Ministry of Revenue rear archive storehouse in Nanjing during a violent spring rainstorm at night: towering dark timber archive shelves stacked with thread-bound blank ledger bundles, an overturned open wooden dispatch box on a heavy rosewood table spilling several crisp completely blank white cotton-paper ledger sheets each bearing ONLY a single small abstract solid vermilion-red square ink stamp shape (STRICTLY NO readable seal characters or text), lit dramatically by flickering amber beeswax candles while armored Early Ming guards stand silhouetted at the rain-swept doorway',
  ],
  ky_open_3: [
    '16:9',
    'Solemn cinematic wide shot inside the Early Ming dynasty Censorate interrogation hall in Nanjing at night during cold spring rain: heavy dark cedar pillars, bare plain plaster and dark timber screen wall with ZERO inscribed plaques or wall scrolls, a long dark lacquered magistrate desk illuminated by tall burning amber beeswax pillar candles in bronze candlesticks holding stacked blank cotton-paper audit ledgers, a wooden courier tally box, red paper rejection slips (completely blank of characters), and a black ceramic inkstone, steady silver spring rain streaking outside dark carved lattice windows',
  ],
  ky_slot_0: [
    '1:1',
    'Quiet unoccupied interior of an Early Ming dynasty Nanjing official post-station guest room on a dreary late-spring rainy morning (STRICTLY NO people): damp wooden window lattice overlooking misty rain courtyard, a simple dark wooden table beside a rain-spotted waxed-cloth travel satchel partially open revealing neatly folded completely blank cotton-paper sheets with faint solid red square wax-ink stamps (NO legible characters) and a coiled leather courier scroll case, illuminated by one warm beeswax candle',
  ],
  ky_slot_1: [
    '1:1',
    'Cold damp unoccupied interior of the Early Ming dynasty Ministry of Revenue Zhejiang Bureau auditing room during steady spring rain (STRICTLY NO people): dark heavy timber shelves packed with stacked plain blank ledger volumes, a long ink-stained dark wooden clerk desk strewn with three narrow blank crimson-red paper rejection strips sticking out of a thick thread-bound account book beside an antique brass abacus, porcelain inkstone, and flickering beeswax pillar candle (STRICTLY NO text, NO legible characters)',
  ],
  ky_slot_2: [
    '1:1',
    'Tense ominous unoccupied view of the Early Ming dynasty Ministry of Revenue rear archive storehouse doors during a heavy late-spring downpour at night (STRICTLY NO people): heavy dark iron-studded double wooden doors sealed cleanly with ONLY two long wide diagonal X-crossed blank cream-white paper official seal strips across the center door seam stamped with a single neat abstract solid vermilion square block (STRICTLY NO cluttered small scattered paper scraps, NO readable characters), secured by an authentic antique Ming dynasty horizontal cylindrical brass-and-iron bar bolt lock through iron door rings (STRICTLY NO modern U-shackle padlock), one dim traditional plain carved wooden Ming lantern casting warm amber light over wet bluestone steps (STRICTLY NO glass kerosene lamps, NO plaques)',
  ],
  ky_slot_3: [
    '1:1',
    'Solemn dim unoccupied interrogation desk inside the Early Ming dynasty Censorate night tribunal hall during cold spring rain (STRICTLY NO people): dark lacquered judicial bench with burning beeswax pillar candles in bronze stands casting warm pools of light over an unstitched dark blue cotton sleeve pouch beside a neatly folded weathered blank thread-bound pocket notebook, bamboo writing brush on a ceramic rest, and rain-streaked carved lattice doors behind (STRICTLY NO text anywhere)',
  ],
  ky_ev_box: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming weathered wooden desk lit ONLY by a simple open-flame beeswax pillar candle in a bronze saucer (STRICTLY NO glass lamp, NO kerosene lamp): seven stacked crisp completely blank ivory-white Ming cotton-paper fiscal sheets neatly folded at the center crease, each bearing ONLY a single abstract solid vermilion-red square ink stamp block at the seam (STRICTLY NO legible seal characters, NO Chinese characters, NO letters), resting beside an opened antique wooden courier travel pass folder tied with hemp cord and an unintelligible abstract brush-line map fragment (STRICTLY NO readable text or numbers)',
  ],
  ky_ev_ledger: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming lacquered clerk table under warm open-flame beeswax candlelight: an opened aged thread-bound Early Ming Ministry of Revenue audit ledger of soft yellowish xuan paper covered solely with faint abstract unintelligible vertical ink brush strokes, showing three crisp narrow blank crimson-red paper rejection slips tucked along the top edge, a visibly scraped rough paper patch overwritten with darker wet fresh black ink lines, and a small red ink circle mark in the margin, next to a small bronze scraping knife and bamboo brush (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  ky_ev_memorial: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming scholar rosewood desk under warm beeswax candlelight: an unfolded accordion-style Early Ming scholar memorial manuscript written on pale buff xuan paper covered solely with neat abstract unintelligible vertical ink brush strokes (STRICTLY NO readable Chinese characters or letters), resting beside a bound dark-blue cloth Ming statutory code volume opened to blank unmarked pages with a crimson silk ribbon bookmark and a traditional ceramic inkstone with wet ink stick (STRICTLY NO legible characters, NO numbers, NO modern objects)',
  ],
  ky_end_truth: [
    '16:9',
    'Solemn luminous cinematic wide shot of Early Ming dynasty Nanjing city gate and Censorate courtyard at cool clear spring dawn just as the heavy rain ceases: soft pale golden morning sunlight breaking through clearing grey clouds to gild wet dark clay tiled Ming eaves, glistening bluestone courtyards, and fresh green weeping spring willows, while on a stone balustrade foreground a neatly bound crimson-cord Ming cotton-paper archive dossier rests serenely in crisp morning light (STRICTLY NO text, NO plaques, NO modern structures)',
  ],
  ky_end_curved: [
    '16:9',
    'Oppressive dim interior of the Early Ming dynasty imperial chronicle archive hall in Nanjing under relentless cold spring rain: rows of neatly stacked blank dark-blue thread-bound official court record volumes sealed with fresh red wax strips resting untouched on a long heavy rosewood table while tall beeswax candles burn motionless behind tightly shut carved lattice doors, heavy bureaucratic silence burying the truth',
  ],
  ky_end_scapegoat: [
    '16:9',
    'Bleak rain-soaked grey brick alley outside a plain unmarked Early Ming prison gatehouse in Nanjing under pouring cold spring rain (walls and archway are 100% bare plain bricks and dark timber, STRICTLY NO stone plaque, NO text anywhere): a lone weathered Ming junior official in soaked plain dark-green robe wearing a heavy wooden cangue led away by two Early Ming guards carrying plain oiled-paper umbrellas while towering dark-roofed Ministry halls loom untouched through cold spring mist behind, desaturated melancholic cinematic tone',
  ],
  ky_end_sealed: [
    '16:9',
    'Cold dim Early Ming dynasty Censorate archive vault at dreary rainy twilight: a heavy iron-clasped dark cedar archive chest tightly bound with rough hemp rope and blank aged paper seal strips pushed deep into shadowy timber shelving while a freshly snuffed beeswax pillar candle sends up a thin curling wisp of white smoke on a bare wooden desk in the foreground, haunting unresolved silence',
  ],
  ky_end_partial: [
    '16:9',
    'Half-open dark carved wooden lattice doors of an unoccupied Early Ming dynasty Nanjing Censorate hall looking out over a rain-swept bluestone courtyard and misty spring willow trees at cold dusk (STRICTLY NO people, STRICTLY NO plaques, NO wall scrolls, NO glass lanterns), inside the foreground a dark wooden desk holding an opened weathered thread-bound ledger and blank red paper rejection slips resting half in warm amber beeswax candlelight and half in deep slate-blue shadow',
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
  const calmName = `ky_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`ky_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 KONGYIN ART ASSETS READY!');
