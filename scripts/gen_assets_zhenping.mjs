/**
 * 郡县奇冤《镇平顶凶冤案》专属晚清光绪七年秋河南镇平县衙与开封秋审刑场写实古风美术批量生成脚本（统一 zp_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：清 · 光绪七年秋（公元 1881 年）河南南阳府镇平县衙与开封府秋审刑场，
 *   秋雨凄寒（autumn-rain），冷青灰秋雨、落叶泥泞与暖琥珀蜡烛/纸灯笼光影强烈对比；
 *   严守晚清光绪官服（清代顶戴红缨官帽、石青补服方补、清代剃发长辫、衙役皂隶公服、营兵号衣与农家粗布），
 *   严禁明代乌纱帽、宋代长翅幞头与现代物件；严格无文字无牌匾错字
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、晚清服饰、光影与背景一致
 * - 原始图落盘 art/raw2/zp_*.jpg，自动用 macOS sips 规范压缩至 public/art/zp_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Late Qing dynasty Henan province county yamen tribunal and Kaifeng judicial hall (1881 CE, Guangxu seventh year) during a cold dreary autumn rainstorm, cold slate-grey autumn rain streaks and wet autumn leaves visible through dark carved wooden lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, dark grey brick and plain bare grey plaster courtroom wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Late Qing dynasty attire and hairstyles (Qing shaved front forehead with braided back queue, Qing domed conical official hat with crimson silk fringe and brass/crystal finial knob, Qing dark navy bufu surcoat with square embroidered rank badge, Qing yamen constable uniform or rough homespun tunic; STRICTLY NO Ming wushamao winged hats, NO Song long-winged hats, NO modern clothes or glasses). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Late Qing dynasty Henan province Zhenping county yamen and Kaifeng autumn courtyard (1881 CE, Guangxu seventh year) during cold gloomy autumn rain, wet dark grey clay roof tiles, muddy bluestone flagstones scattered with fallen golden-brown autumn leaves, warm glowing amber beeswax candles and traditional oiled-paper yamen lanterns contrasting against cold blue-grey autumn rain mist (STRICTLY NO Ming palace winged hats, NO modern objects, NO glass kerosene lamps, NO electric lights, NO power lines, NO modern buildings). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques, NO couplets, NO wall scrolls with characters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  chengbiao:
    'A 36-year-old Late Qing dynasty provincial escort soldier guard man (Cheng Biao), weathered honest rugged square face, uneasy guilty eyes with quiet dread, short stubble, wearing a rain-dampened Late Qing dark indigo-grey cotton escort soldier tunic with red cloth trim (STRICTLY NO Chinese characters on chest circle—keep chest patch completely plain blank fabric), a dark conical Qing guard hat with damp red fringe over shaved forehead and back queue, weathered leather waist sash, restrained tense military escort bearing',
  mazhu:
    'A 38-year-old Late Qing dynasty newly-appointed scholar county magistrate man (Ma Zhu, 7th-rank Jinshi official), lean refined sharp-featured scholarly face, cool calculating eyes hiding deep anxiety, neat thin dark mustache, wearing an authentic Late Qing black velvet winter-autumn official court hat (nuanmao) with crimson silk tassel and plain gold 7th-rank spherical finial button, dark indigo-black Qing official bufu surcoat with an embroidered square golden pheasant/mandarin-duck rank badge on the chest over dark blue silk robe and wooden court beads, aristocratic poised yet covertly tense Qing county magistrate bearing',
  qiande:
    'A 47-year-old Late Qing dynasty veteran county chief yamen constable man (Qian De), lean shrewd streetwise weathered face, alert darting cunning eyes, thin wispy graying mustache, wearing an authentic Late Qing black lacquer conical yamen runner hat with dark crimson tassel over shaved forehead and braided queue, dark charcoal-black Qing yamen constable jacket with dark crimson piping and wide cloth sash resting near an old dark lacquered wooden waist box, slippery guarded old yamen insider bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Late Qing hat/headwear, mustache if any, Late Qing attire, cold autumn rain and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Late Qing hat/headwear, mustache if any, Late Qing attire, cold autumn rain and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Late Qing hat/headwear, mustache if any, Late Qing attire, cold autumn rain and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  zp_rel_wangshuwen:
    'A frail thin 15-year-old Late Qing dynasty rural Henan peasant teenage boy (Wang Shuwen), pale delicate gaunt youthful face with innocent tear-filled pleading eyes, slightly overgrown Qing shaved forehead hairline with thin braided back queue, wearing a worn rain-dampened coarse grey patched homespun Qing cotton jacket with cloth frogs, frail vulnerable unjustly accused village youth bearing',
  zp_rel_wangjifu:
    'A 56-year-old Late Qing dynasty poor Dengzhou Henan peasant father man (Wang Jifu), deeply weathered furrowed sun-tanned face, sorrowful glistening hopeful eyes, sparse graying beard and mustache, Qing shaved front head with graying braided queue and simple dark cloth skullcap, wearing a worn patched dull blue-grey padded homespun Qing peasant coat damp with autumn rain, humble heartbroken devoted rural father bearing',
  zp_rel_hutian:
    'A 35-year-old Late Qing dynasty burly notorious Henan highway bandit and crooked yamen informer man (Hu Tian), broad muscular rugged menacing face with a distinct pale healed diagonal old scar across his left eyebrow, fierce ruthless narrowed eyes, thick dark eyebrows and coarse stubble, Qing shaved front forehead with thick braided queue, wearing a dark slate-black Late Qing martial short-jacket (duanda) with heavy dark cloth waist sash, intimidating burly outlaw bearing',
  zp_rel_zhuguangdi:
    'A 50-year-old Late Qing dynasty upright Dengzhou magistrate scholar-official man (Zhu Guangdi, 5th-rank official), dignified stern gaunt righteous scholarly face, clear unwavering honest eyes, neatly trimmed graying beard and mustache, wearing an authentic Late Qing black velvet official hat with crimson silk fringe and translucent white crystal 5th-rank finial button, dark navy Qing bufu surcoat with embroidered square silver-pheasant rank badge and amber court beads, noble incorruptible scholar-official gravitas',
};

const SCENES = {
  zp_cover: [
    '16:9',
    'Atmospheric wide cinematic view of a Late Qing dynasty Henan county yamen gatehouse and wet grey brick courtyard under cold pouring autumn rain at twilight: dark curved grey clay tile roofs and wet vermilion yamen doors rising on the right side glowing faintly with two warm amber oiled-paper lanterns (STRICTLY NO characters on lanterns, completely blank warm amber paper), autumn rain streaking across muddy bluestones strewn with wet fallen leaves, an abandoned soaked straw hat and a folded blank damp official dossier resting on a stone step on the lower right, leaving moody cold slate-blue autumn rain negative space on the left side for cinematic poster composition',
  ],
  zp_open_1: [
    '16:9',
    'Dramatic wide cinematic shot inside a dim candlelit Late Qing dynasty Henan county yamen tribunal hall during a cold autumn rainstorm at night: a Qing county magistrate in black-velvet red-tasseled official hat and dark bufu robe seated high behind a dark hardwood judicial bench flanked by yamen runners in conical hats, while a frail thin teenage peasant boy in coarse grey clothes kneels trembling on damp grey bricks before tall flickering beeswax candles, completely bare plain grey wooden screen behind the magistrate (STRICTLY NO painted plaque or characters anywhere)',
  ],
  zp_open_2: [
    '16:9',
    'Dramatic wide cinematic shot of a muddy rain-lashed Late Qing dynasty Kaifeng autumn execution ground outside plain bare unmarked grey brick ancient city walls (the city walls and gate towers are 100% bare plain bricks, STRICTLY NO carved stone plaques, NO inscribed gate tablets anywhere) in heavy dreary autumn rain: rows of rain-soaked Qing escort guards in dark indigo coats and conical bamboo hats standing around a raised wooden pavilion canopy where a stern Qing presiding official in red-tasseled hat raises his hand urgently to halt proceedings in front of a kneeling frail young peasant boy in wet grey clothes amidst pouring rain and fallen leaves, tense solemn historical drama atmosphere (STRICTLY NO blood, NO gore, NO text on flags or signs)',
  ],
  zp_open_3: [
    '16:9',
    'Cinematic wide shot inside the solemn Late Qing dynasty Board of Punishments review courtroom at night during cold autumn rain: dark carved timber columns, plain bare plaster walls without any plaques or scrolls, a long dark wooden tribunal desk lit by tall burning amber beeswax candles with stacked thread-bound blank official case dossiers, an antique carved wooden seal box, and an open small lacquered wooden chest, cold blue-grey autumn rain streaks visible outside dark wooden lattice windows',
  ],
  zp_slot_0: [
    '1:1',
    'Moody exterior view of a Late Qing dynasty Henan county yamen constable duty gatehouse alleyway in cold drizzling autumn rain at dusk (STRICTLY NO people): wet grey brick walls completely bare without signs, a heavy dark timber side gate ajar with wet fallen golden autumn leaves on dark cobblestones, an empty wooden bench holding a wet black conical yamen hat and a folded blank oiled-paper parcel beside a dimly glowing plain amber paper lantern',
  ],
  zp_slot_1: [
    '1:1',
    'Grim unoccupied interior of a Late Qing dynasty county yamen main courtroom at rainy night (STRICTLY NO people): dark hardwood judicial bench with two flickering tall beeswax candles casting warm amber glow onto a blank folded blue-cover case ledger, a wooden gavel block, and on the cold damp stone floor below a set of traditional dark hardwood Qing judicial shin-press wooden bars (jiagun) and heavy iron chain coils lying beside a dimly glowing charcoal brazier, cold autumn rain visible beyond dark carved doors',
  ],
  zp_slot_2: [
    '1:1',
    'Stark unoccupied view of a Late Qing dynasty Kaifeng autumn judicial pavilion beneath pouring autumn rain (STRICTLY NO people, STRICTLY NO glass lamps, NO kerosene lanterns, NO plaques under eaves): a damp dark timber pavilion shelter with curved grey tiles standing over muddy grey flagstones scattered with wet yellow autumn leaves, a lone wooden magistrate desk draped in rain-darkened crimson cloth holding only a blank rolled paper scroll, a wooden gavel block, and a simple traditional bronze saucer candlestick (NO glass chimney), plain bare brick courtyard buildings in the misty rain background',
  ],
  zp_slot_3: [
    '1:1',
    'Dim unoccupied interior of a Late Qing dynasty provincial judicial commissioner archive chamber during cold autumn rain (STRICTLY NO people): heavy dark timber archive shelves stacked with tied blank paper dossiers, a polished dark wooden desk lit by a single warm beeswax candle illuminating an antique small dark-lacquered wooden waist lockbox with a brass clasp and folded blank official envelopes, bare grey walls without plaques, oppressive bureaucratic secrecy',
  ],
  zp_ev_household: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing lacquered hardwood tribunal desk lit ONLY by a simple open-flame beeswax pillar candle in a low bronze saucer (STRICTLY NO glass lamp, NO kerosene lamp, NO glass chimney anywhere): an opened aged thread-bound Qing county household census register made of yellowish bamboo paper covered only with faint abstract unintelligible vertical ink brush strokes, alongside a folded dark blue rustic cotton cloth bundle tied with hemp string and sealed with a small round faded vermilion wax impression bearing purely abstract cloud ornament, next to a traditional ceramic inkstone and bamboo brushes (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  zp_ev_dossier: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing hardwood judicial desk under warm beeswax candlelight: an opened yellowing Qing county trial deposition booklet showing faint abstract unintelligible vertical brush lines with a visibly scraped lighter-colored roughened paper patch rewritten in darker fresh ink on the upper right column, and near the lower margin a dried blurred dark crimson-brown thumbprint mark beside a weathered wooden inkstone and brush (STRICTLY NO legible Chinese characters or letters)',
  ],
  zp_ev_stay: [
    '1:1',
    'Detailed overhead studio close-up on a dark wooden tribunal table in warm candlelight against plain bare timber background: a rain-spotted folded cream-yellow Qing official urgent report folio (bingtie) with faint water-ring stains along the corner and purely abstract unintelligible ink brush strokes, resting beside a traditional carved red-lacquered wooden judicial command tally token (lingjian, completely blank lacquered wood with abstract cloud relief and NO characters) and a small round vermilion seal stamp blotch (STRICTLY NO legible Chinese characters or letters)',
  ],
  zp_end_truth: [
    '16:9',
    'Hopeful cinematic wide shot of a Late Qing dynasty Henan ancient city street and county yamen courtyard at crisp morning break just as autumn rain clouds part: warm golden morning sunlight piercing mist to illuminate glistening wet grey curved tile roofs, golden autumn ginkgo leaves drifting gently over wet stone flagstones, a cleanly bound crimson-ribboned blank official acquittal dossier resting on a sunlit stone balustrade with distant misty autumn hills on the horizon (STRICTLY NO modern buildings, NO text)',
  ],
  zp_end_curved: [
    '16:9',
    'Oppressive dim interior of a Late Qing dynasty provincial official chamber under relentless cold autumn rain: neatly stacked blank official dossiers sealed with fresh crimson wax strips resting undisturbed on a dark lacquered desk while tall beeswax candles burn motionless behind closed dark lattice doors, stifling bureaucratic stillness masking deep tragedy',
  ],
  zp_end_scapegoat: [
    '16:9',
    'Bleak rain-soaked grey brick alleyway outside a plain unmarked Late Qing dynasty prison gate archway in dreary autumn rain (the grey brick wall above the arched gate is 100% bare plain bricks, STRICTLY NO stone plaque, NO carved sign, NO text anywhere): a lone stripped escort soldier in rumpled wet dark grey tunic escorted away in chains by two Qing guards in straw rain cloaks while tall grey official yamen roofs loom untouched through cold autumn rain mist behind, melancholic desaturated tone',
  ],
  zp_end_sealed: [
    '16:9',
    'Cold dim Late Qing dynasty Board of Punishments archive vault at dreary autumn dusk in steady rain: a heavy wooden case chest tightly bound in rough hemp cord and blank aged paper strips pushed far back onto dark timber shelving while a freshly snuffed beeswax candle sends up a thin wisp of white smoke on a bare wooden table in the foreground, haunting unresolved gloom',
  ],
  zp_end_partial: [
    '16:9',
    'Half-open dark wooden carved lattice doors of an unoccupied Late Qing dynasty judicial courtroom looking out onto a wet empty autumn courtyard strewn with fallen yellow leaves in cold misty rain twilight (STRICTLY NO people, STRICTLY NO glass lanterns, NO plaques, NO wall scrolls), inside the foreground a dark hardwood judicial table holding an opened antique small lacquered wooden chest and scattered blank folded paper dossiers resting half in warm amber beeswax candlelight and half in deep slate shadow',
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
  const calmName = `zp_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`zp_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 ZHENPING ART ASSETS READY!');
