/**
 * 易鼎秘档（新 5 阶）《高平陵洛水盟》专属三国曹魏正始十年正月洛阳风雪写实水墨油画美术批量生成脚本（统一 gpl_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：三国曹魏 · 正始十年正月（公元 249 年冬末正月）洛阳城南洛水浮桥、高平陵行宫与尚书台诏狱，
 *   大雪封津寒风凛冽（blizzard），冷青灰风雪与暖琥珀青铜烛台、烽火松明强烈对比；
 *   严守汉魏规制（汉魏进贤冠 jinxian crown、黑漆武弁/柱后惠文冠、曲裾/直裾交领宽袖深衣朝服、汉魏玄铁鱼鳞扎甲 lamellar armor、
 *   全员蓄长发束髻插冠），严禁任何明代乌纱帽、清代剃发辫子/顶戴暖帽/马蹄袖、现代路灯/玻璃煤油灯、画面任何文字/牌匾字/水印/边框/过度充血红眼！
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、汉魏服饰、光影与背景一致
 * - 原始图落盘 art/raw2/gpl_*.jpg，自动用 macOS sips 规范压缩至 public/art/gpl_*.jpg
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
  'Cinematic historical drama film still, painterly realistic Chinese ink-and-oil historical portrait photography, Three Kingdoms Cao Wei dynasty Luoyang (249 CE, Zhengshi 10th year, deep winter blizzard in the first lunar month), heavy blowing winter snow visible through dark Han-Wei timber lattice behind, contrasted with warm flickering amber beeswax candlelight from an antique Han-Wei bronze lamp illuminating the face from the side, dark cedar pillars and plain bare muted charcoal-ochre wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Late Han to Three Kingdoms Cao Wei dynasty (249 CE) attire and full-hair topknot hairstyles (Han-Wei black lacquer ridged civil official crown jinxian-guan with silk chin-ribbons, Han-Wei deep cross-collar wide-sleeve layered shenyi court robes with woven geometric border trim, or Han-Wei iron-and-lacquered-leather lamellar armor with dark winter cloak; STRICTLY NO Ming winged wushamao hat, NO Ming round-collar robes, NO Qing shaved forehead or queue braid, NO Qing conical red-tassel hat or court beads, NO Song long-eared official hat, NO modern clothes, NO glasses, NO glass kerosene lamps). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, atmospheric painterly realistic Chinese ink-and-oil historical photography, Three Kingdoms Cao Wei dynasty Luoyang and Luo River pontoon bridge (249 CE, Zhengshi 10th year, severe winter snowstorm blizzard), heavy blowing snow and icy river mist enveloping monumental rammed-earth Han-Wei city gates, dark grey heavy-eaved Han-Wei watchtowers (que towers), lacquered dark cedar halls, and snow-draped pine hills, lit ONLY by flickering warm amber pine torches, open-flame bronze braziers, and Han-Wei bronze beeswax lamps (STRICTLY NO modern buildings, NO streetlamps, NO electric lights, NO glass hurricane/kerosene lamps, NO Ming wushamao hats, NO Qing queues or hats, NO modern clothes). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed wooden plaques or banners with letters (leave all lintel, banner, and wall surfaces completely blank and uninscribed), NO watermarks, NO borders.';

const CHARS = {
  huanfan:
    'A 57-year-old Three Kingdoms Cao Wei dynasty elder senior statesman and Minister of Finance (Huan Fan), weathered intense gaunt face with fierce anxious intelligent eyes and deep furrow lines, neatly kept grizzled salt-and-pepper beard and mustache, wearing an authentic Han-Wei black lacquered ridged civil official crown (jinxian-guan with silk chin straps over full tied hair) and a snow-dusted dark crimson-and-black bordered Han-Wei cross-collar wide-sleeve heavy wool-silk court robe (shenyi) with a plain braided cord at the waist, urgent passionate veteran strategist bearing',
  chengxi:
    'A 50-year-old Three Kingdoms Cao Wei dynasty austere judicial official and Grand Tutor legal strategist (Cheng Xi), sharp cold angular calculating face with icy narrowed watchful eyes and thin firm lips, neat dark graying mustache and short sculpted goatee beard, wearing an authentic Han-Wei black lacquered tall judicial official crown (zhuhou huiwen-guan with red silk chin ties over full hair) and a dark obsidian-black Han-Wei cross-collar wide-sleeve court robe edged with muted bronze-ochre geometric trim, ruthless aristocratic cold composure',
  yindamu:
    'A 36-year-old Three Kingdoms Cao Wei dynasty imperial palace guard military colonel (Yin Damu), lean pale haunted face with earnest tormented dark eyes and tense clenched jaw, short trimmed dark mustache and light beard, wearing an authentic Three Kingdoms Han-Wei black lacquered leather-and-iron lamellar chest armor (zha-jia) with bronze-rimmed round chest mirror plate over a dark slate-blue wide-sleeve tunic and a snow-flecked heavy charcoal winter wool cloak draped over shoulders, hair bound in a dark silk military headband and small bronze hair-cap (wubian), deeply conflicted military officer bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, Han-Wei crown/headgear, Han-Wei robe or lamellar armor, blowing winter snow and warm bronze candlelight lighting, background, and framing unchanged. ONLY change the facial expression: brows knitted tightly, lips pressed cold and firm, chin slightly drawn back, guarded defensive eyes staring warily at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard, Han-Wei crown/headgear, Han-Wei robe or lamellar armor, blowing winter snow and warm bronze candlelight lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense strained mouth, visibly cornered and rattled.',
  broken:
    'Keep the EXACT same person, face, age, beard, Han-Wei crown/headgear, Han-Wei robe or lamellar armor, blowing winter snow and warm bronze candlelight lighting, background, and framing unchanged. ONLY change the facial expression: pale drained grief-stricken face, eyebrows raised inward in deep anguish and emotional collapse, natural clear tear-filled glistening eyes with a few teardrops on cheeks (keep the whites of the eyes completely natural white, STRICTLY NO red bloodshot eyes or red eyeshadow), mouth slightly parted in helpless despair, light cold sweat on temples.',
};

const RELATED = {
  gpl_rel_simayi:
    'A 70-year-old Three Kingdoms Cao Wei dynasty Grand Tutor elder statesman and master strategist (Sima Yi), gaunt eagle-sharp weathered face with deep-set piercing inscrutable eyes radiating icy ancient cunning and quiet ruthlessness, long flowing white-and-silver beard and eyebrows, wearing an authentic Han-Wei tall black silk-and-lacquer grand official crown (jinxian-guan) and an opulent dark charcoal-black and deep slate-grey heavy fur-lined Han-Wei cross-collar wide-sleeve chancellor robe with jade girdle pendants, overwhelming wintry sovereign gravity',
  gpl_rel_caoshuang:
    'A 44-year-old Three Kingdoms Cao Wei dynasty Regent General-in-Chief imperial kinsman (Cao Shuang), fleshy pale indecisive aristocratic face with anxious wavering eyes and soft strained brows, neatly trimmed dark beard and mustache, wearing an authentic ornate Han-Wei gilded bronze military-noble crown cap over full tied hair and a sumptuous deep crimson-purple silk Han-Wei wide-sleeve noble robe lined with white fox fur over gilded leather breastplate, pampered hesitant noble general bearing, illuminated from the side ONLY by a simple open-flame cylindrical beeswax pillar candle standing bare on a flat Han-Wei bronze saucer stand (STRICTLY NO glass lamp, NO glass chimney, NO kerosene lamp anywhere in the background)',
  gpl_rel_jiangji:
    'A 61-year-old Three Kingdoms Cao Wei dynasty venerable Grand Commandant elder minister (Jiang Ji), noble weary grief-lined scholar-official face with sorrowful upright eyes burdened by conscience and broken honor, flowing white-streaked beard, wearing an authentic Han-Wei black lacquered ridged civil crown (jinxian-guan) and a solemn muted bronze-brown and dark indigo Han-Wei cross-collar wide-sleeve court robe, dignified sorrowful elder statesman bearing',
  gpl_rel_caofang:
    'An 18-year-old Three Kingdoms Cao Wei dynasty young Emperor (Emperor Cao Fang), refined youthful pale solemn imperial face with wide apprehensive vulnerable eyes carrying heavy loneliness, clean-shaven, wearing an authentic Han-Wei imperial black-and-gold flat-topped ceremonial crown cap (tongtian-guan or Han-Wei imperial crown with subtle pearl strings) and a dark black-and-crimson ceremonial Han-Wei cross-collar imperial silk robe embroidered with muted gold cloud patterns, fragile young monarch bearing',
};

const SCENES = {
  gpl_cover: [
    '16:9',
    'Full-bleed edge-to-edge widescreen 16:9 image filling the ENTIRE frame completely (STRICTLY NO black bars, NO letterboxing, NO top or bottom black margins, NO cinematic frame borders). Epic moody wide cinematic view of the Three Kingdoms Cao Wei Luo River wooden pontoon bridge outside Luoyang south gate during a fierce winter snowstorm blizzard at pre-dawn (249 CE): dark wooden floating boats chained across the icy surging slate-grey Luo River blanketed in blowing white snow, rows of black-armored Han-Wei soldiers holding flickering warm amber pine torches lined along the right bridgehead and towering Han-Wei rammed-earth city gatehouse in the right distance (STRICTLY NO text, NO characters on banners or gates, completely blank dark cloth standards), leaving dramatic cold windswept slate-blue snowstorm negative space on the left side for poster composition',
  ],
  gpl_open_1: [
    '16:9',
    'Dramatic wide cinematic shot of Three Kingdoms Cao Wei Luoyang imperial arsenal armory and Sima Gate at pre-dawn during a heavy winter snowstorm (249 CE): massive dark timber and rammed-earth Han-Wei fortress walls lashed by slanting wind-driven snow, silhouetted black lamellar-armored soldiers pouring out of smashed-open heavy bronze-studded arsenal gates carrying halberds (ji) and shields under glowing amber pine torches and swirling sparks against icy steel-blue winter darkness (STRICTLY NO text, NO plaques, NO Ming/Qing attire)',
  ],
  gpl_open_2: [
    '16:9',
    'Atmospheric wide cinematic shot of a snow-swept Three Kingdoms Cao Wei imperial camp outside Gaoping Mausoleum pine hills at winter midnight (249 CE): a lone dark cloaked rider galloping through blowing snow toward large dark-cloth Han-Wei military tents glowing warmly from bronze fire braziers inside, while in the foreground snow a snapped wooden arrow shaft lies beside footprints near a dim camp lantern, solemn wintry tension (STRICTLY NO text, NO readable flags)',
  ],
  gpl_open_3: [
    '16:9',
    'Solemn cinematic wide shot inside the Three Kingdoms Cao Wei Imperial Secretariat (Shangshutai) night interrogation hall in Luoyang during a howling winter blizzard (249 CE): massive dark lacquered Han-Wei timber columns, bare plain plaster and dark wood walls with ZERO plaques or inscribed scrolls, a low dark lacquered Han-Wei judicial desk holding tied bamboo slip scrolls, unrolled plain white silk cloth, a bronze official seal, and tall open-flame beeswax pillar candles in antique bronze Han-Wei candlesticks casting warm amber pools against cold blue snow blowing outside open carved lattice doors',
  ],
  gpl_slot_0: [
    '1:1',
    'Ominous unoccupied pre-dawn view of the Three Kingdoms Cao Wei Luoyang imperial armory gatehouse during a fierce winter snowstorm (STRICTLY NO people): massive dark bronze-studded timber arsenal doors forced wide open with a broken heavy iron bar lock lying in deep fresh snow, racks of Han-Wei iron halberds (ji) and dark lacquered lamellar armor glinting dimly inside under a single flickering open-flame bronze fire brazier, icy blizzard snow drifting through the doorway (STRICTLY NO text, NO plaques)',
  ],
  gpl_slot_1: [
    '1:1',
    'Cold unoccupied view of the Three Kingdoms Cao Wei Pingchang South City Gate passage of Luoyang during a blowing winter afternoon snowstorm (STRICTLY NO people): monumental rammed-earth and dark grey stone Han-Wei gate archway, heavy wooden gate doors cracked open onto deep snow tracks of a single galloping horse heading south toward misty snow-covered hills, a weathered wooden sentry table beside the gate holding an open plain bamboo tally book with a single small vermilion seal smudge and one dim open-flame bronze lantern (STRICTLY NO text, NO plaques)',
  ],
  gpl_slot_2: [
    '1:1',
    'Tense unoccupied interior of a Three Kingdoms Cao Wei winter military command tent at Gaoping Mausoleum camp at midnight (STRICTLY NO people, STRICTLY NO hanging or tabletop glass lanterns anywhere in the tent): heavy dark wool tent drapes swaying with cold drafts, a single glowing antique three-legged Han-Wei bronze charcoal brazier on the dirt floor casting warm amber light over a low dark lacquered Han-Wei wooden table holding a snapped wooden feathered arrow broken cleanly in two, a folded plain ivory silk cloth damp with melted snow droplets, and a sheathed Han-Wei straight ring-pommel iron sword (huanshoudao) resting abandoned on the table, deep empty dark tent fabric shadows in the rear right corner (STRICTLY NO glass lamp, NO kerosene lantern, NO text, NO legible characters)',
  ],
  gpl_slot_3: [
    '1:1',
    'Bleak dim unoccupied interior of the Three Kingdoms Cao Wei Commandant of Justice (Tingwei) prison interrogation chamber in Luoyang on a bitter snowbound night (STRICTLY NO people): rough damp grey stone walls, a low dark timber interrogation desk lit by a single flickering open-flame bronze tallow lamp beside a dark iron charcoal brazier with glowing dull embers, a bundle of tied bamboo slip records with dark crimson ink brush resting on a stone inkslab, heavy shadows and cold winter mist creeping through a high barred window (STRICTLY NO text, NO modern objects)',
  ],
  gpl_ev_pass: [
    '1:1',
    'Detailed overhead studio close-up on a dark weathered Han-Wei lacquered wooden table lit ONLY by a warm open-flame bronze tallow candlestick (STRICTLY NO glass lamp, NO kerosene lamp): an authentic Three Kingdoms Cao Wei bound bamboo-slip gate tally register tied with hemp cords (covered solely with faint abstract unintelligible dark ink marks, STRICTLY NO legible Chinese characters or letters), resting beside a completely blank smooth pale rectangular wooden tablet (hu-ban) and a crisp solid vermilion-red square clay-wax official seal imprint pressed into a corner ribbon alongside a small antique bronze tortoise-knob official seal (STRICTLY NO readable seal characters or text)',
  ],
  gpl_ev_armory: [
    '1:1',
    'Detailed overhead studio close-up on a dark weathered Han-Wei lacquered table under warm open-flame bronze candlelight: two side-by-side unrolled Han-Wei bamboo-slip registers tied with silk cords (showing only faint abstract unintelligible vertical brush strokes, STRICTLY NO legible Chinese characters or numbers), one resting next to a cast antique dark bronze two-piece tiger-shaped military tally (hufu) and iron lamellar armor scales, the other resting next to a square carved jade-and-vermilion imperial wax-clay seal box with crimson ribbon (STRICTLY NO legible text or characters)',
  ],
  gpl_ev_confession: [
    '1:1',
    'Detailed overhead studio close-up on a dark weathered Han-Wei prison timber desk under warm flickering open-flame bronze lamp light: an unrolled aged Han-Wei bamboo-slip interrogation dossier bound with dark hemp twine (bearing solely faint abstract unintelligible vertical ink brush marks and one vivid crimson-red brush stroke mark along the bottom edge, STRICTLY NO legible Chinese characters, NO letters, NO numbers), resting beside a small pale silk medical wrap stained faintly with soot and ash, a carved dark stone inkslab, and a vermilion-tipped bamboo brush (STRICTLY NO readable text, NO modern objects)',
  ],
  gpl_end_truth: [
    '16:9',
    'Solemn luminous cinematic wide shot of the Three Kingdoms Cao Wei Luo River pontoon bridge and Luoyang south watchtowers at clear freezing winter dawn after the blizzard ceases: pale crisp golden morning sun breaking through parted slate-blue snow clouds to illuminate snow-mantled Han-Wei rammed-earth ramparts and sparkling frozen river mist, while in the foreground on a snow-dusted stone terrace a neatly tied bundle of Han-Wei bamboo slips and folded ivory silk scroll rests serenely beside a quiet bronze seal in clean morning light (STRICTLY NO text, NO plaques, NO modern structures)',
  ],
  gpl_end_curved: [
    '16:9',
    'Oppressive dim interior of the Three Kingdoms Cao Wei imperial stone archive chamber in Luoyang during relentless winter snowfall: rows of tightly bound dark bamboo-slip official chronicle scrolls sealed with fresh red clay seals resting untouched in heavy dark timber racks while bronze beeswax candles burn motionless behind tightly shut wooden doors, heavy wintry bureaucratic silence burying the truth (STRICTLY NO text, NO plaques)',
  ],
  gpl_end_scapegoat: [
    '16:9',
    'Bleak snow-swept grey courtyard outside a plain unmarked Three Kingdoms Cao Wei rammed-earth city gate in Luoyang under heavy falling winter snow (walls and archway 100% bare plain earth-brick and dark timber, STRICTLY NO stone plaque, NO text anywhere): a lone weathered elder Han-Wei official in a dark crimson snow-dusted robe with hands bound behind his back being led into the white blizzard by two black lamellar-armored Han-Wei soldiers holding halberds while towering dark watchtowers loom untouched through freezing snow mist behind, desaturated melancholic cinematic tone',
  ],
  gpl_end_sealed: [
    '16:9',
    'Cold dim Three Kingdoms Cao Wei stone archive vault at freezing snowy twilight: a heavy bronze-clasped dark cedar archive chest tightly bound with rough hemp rope and sealed with blank clay lumps pushed deep into shadowy stone alcoves, while in the foreground on a low dark lacquered Han-Wei wooden table stands a simple tall vertical Han-Wei bronze saucer candlestick holding a straight thick white-amber beeswax pillar candle whose flame has just been extinguished, sending up a thin curling wisp of white smoke from the blackened wick (STRICTLY NO Aladdin genie spouted lamp, NO oil teapot lamp, NO glass lamp, NO text), open stone doorway showing snowy Luoyang walls and Luo River bridge in icy dusk',
  ],
  gpl_end_partial: [
    '16:9',
    'Half-open heavy dark timber doors of an unoccupied Three Kingdoms Cao Wei Luoyang Secretariat hall looking out over a snow-blanketed courtyard and distant misty Luo River bridge at cold winter dusk (STRICTLY NO people, STRICTLY NO plaques, NO wall scrolls, NO glass lanterns), inside the foreground a low dark lacquered wooden desk holding an unrolled bundle of bamboo slips and a snapped wooden arrow resting half in warm amber bronze candlelight and half in deep icy slate-blue shadow',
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
    for (let attempt = 1; attempt <= 6; attempt++) {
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
          if (resp.status === 429) {
            const waitMs = Math.min(90000, 15000 * attempt) + Math.floor(Math.random() * 5000);
            console.warn(`[429] ${name} via ${model} attempt ${attempt}, backing off ${(waitMs / 1000).toFixed(1)}s...`);
            await new Promise((r) => setTimeout(r, waitMs));
          } else if (resp.status === 400 && txt.includes('imageConfig')) {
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
        await new Promise((r) => setTimeout(r, 3500));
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
  const calmName = `gpl_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`gpl_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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

await runPool([...charTasks, ...relTasks, ...sceneTasks], 1);
console.log('ALL 32 GAOPINGLING ART ASSETS READY!');
