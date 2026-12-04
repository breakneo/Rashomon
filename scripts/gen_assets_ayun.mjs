/**
 * 郡县奇冤《阿云之狱》专属北宋熙宁元年山东登州海风冷雨与开封审刑院写实古风美术批量生成脚本（统一 ay_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：北宋 · 熙宁元年秋七月至次年春（公元 1068—1069 年）山东登州府衙与东京开封审刑院，
 *   胶东海风冷雨（rain），冷青灰海雨夜雾与堂内暖琥珀蜂蜡烛光强烈对比；
 *   严守北宋官服形制（圆领大袖袍、长直翅黑纱展脚襆头、革带、象牙/木笏板，绝无明清方形补子与清代辫发顶戴）
 *   与北宋乡民布衣/孝服形制，严禁玻璃煤油灯、现代物件及任何可读文字牌匾。
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、北宋服饰、光影与背景一致。
 * - 原始图落盘 art/raw2/ay_*.jpg，自动用 macOS sips 规范压缩至 public/art/ay_*.jpg。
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
  'Cinematic historical drama film still, photorealistic portrait photography, Northern Song dynasty China (1068 CE, Xining 1st year, Shandong Dengzhou coastal prefectural yamen and Kaifeng imperial judicial hall) during a cold dreary coastal rainstorm at night, cold slate-blue sea rain streaks and misty dark courtyard visible through carved Song lattice wooden doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, weathered dark cedar wood pillars and plain bare parchment-grey plaster wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Northern Song dynasty 1068 attire and hairstyles (Song black gauze futou official cap with long straight horizontal side wings zhanjiao, plain solid-color Northern Song round-collar silk official robe yuanlingpao with wide sleeves and leather waist belt and STRICTLY NO square Ming/Qing rank badge on chest, or authentic Northern Song hemp cloth rustic headwrap and cross-collar tunic for commoners; STRICTLY NO Qing shaved forehead or queue, NO Qing conical hats, NO Ming wushamao, NO square chest rank badges, NO modern clothes, NO glasses, NO glass kerosene lamps). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Northern Song dynasty China (1068 CE, Xining 1st year, Shandong Dengzhou coastal town and Kaifeng Shenxingyuan Court of Judicial Review) in cold pouring coastal rain, authentic Song dynasty timber architecture with intricate dougong wooden brackets, sweeping dark grey clay tile roofs glistening in pouring rain, weathered dark timber and muted cinnabar columns, wet bluestone courtyards and coastal village thatch huts, warm glowing amber beeswax pillar candles and plain translucent horn or silk traditional Chinese lanterns contrasting against cold slate-blue rain mist (STRICTLY NO modern buildings, NO electric lights, NO glass kerosene hurricane lamps, NO glass chimneys, NO power lines, NO modern clothes, NO Qing dynasty architecture). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed hall plaques (leave all lintel spaces completely plain bare carved wood or blank), NO couplets, NO wall scrolls with characters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  zhoude:
    'A 44-year-old Northern Song dynasty Shandong coastal village headman man (Zhou De), weathered tanned honest rural face with light crow feet and sparse short scruffy beard, anxious timid hesitant eyes showing fear of local clan retaliation, wearing a rain-dampened coarse grey-brown linen Northern Song cross-collar peasant tunic robe (zhiduo) with hemp waist cord and a simple folded dark cotton Song rural headwrap (guojin), humble nervous coastal village elder bearing',
  liushu:
    'A 54-year-old Northern Song dynasty senior imperial high court judge official man (Liu Shu), lean austere sharp-featured scholarly face with cold dogmatic piercing eyes and neatly trimmed thin graying mustache and goatee, wearing an authentic Northern Song black gauze official cap (futou) with long straight horizontal wings (zhanjiao), solid deep crimson-scarlet Northern Song round-collar silk court robe (yuanlingpao) with plain solid front (STRICTLY NO embroidered square rank badge on chest), pale inner collar edge, carved leather official belt, holding a plain pale ivory Song court tablet (huban), intimidating rigid conservative jurist bearing',
  sunming:
    'A 40-year-old Northern Song dynasty prefectural judicial clerk official man (Sun Ming), slender pale weary refined scholar-official face with furrowed troubled conscientious eyes and light neatly trimmed mustache, wearing an authentic Northern Song black gauze official cap (futou) with straight horizontal wings, muted dark teal-green Northern Song round-collar silk official robe (yuanlingpao) with plain solid front (STRICTLY NO embroidered square rank badge on chest) and simple dark horn belt, cautious conflicted prefectural legal recorder bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, Northern Song futou cap or cloth headwrap, plain Northern Song attire without rank badges, cold rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard, Northern Song futou cap or cloth headwrap, plain Northern Song attire without rank badges, cold rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, beard, Northern Song futou cap or cloth headwrap, plain Northern Song attire without rank badges, cold rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  ay_rel_ayun:
    'A 19-year-old Northern Song dynasty Shandong rural peasant young woman (Ayun), pale resolute sorrowful young face with damp wisps of dark hair pulled into a simple low bun secured by a plain wooden hairpin (no ornate jewelry), wearing authentic Northern Song coarse undyed off-white unbleached hemp mourning garments (xiaofu) layered with a rain-damp muted ash-grey linen cross-collar jacket, fragile yet stubborn grieving country maiden bearing',
  ay_rel_weiada:
    'A 36-year-old Northern Song dynasty Shandong rural farmer man (Wei Ada), coarse weathered homely rugged face with thick brows, broad nose, stubbly jaw, and resentful sullen eyes, wearing a damp rough dark brown hemp short peasant jacket and cloth wrap tied around his head, one bandaged cloth-wrapped hand subtly raised near his chest, rustic stubborn injured countryman bearing',
  ay_rel_xuzun:
    'A 56-year-old Northern Song dynasty upright scholarly prefectural governor official man (Xu Zun, Prefect of Dengzhou), dignified compassionate intelligent face with clear resolute eyes and neat silver-streaked beard, wearing an authentic Northern Song black gauze futou cap with long straight horizontal wings and a solid deep muted plum-purple Northern Song round-collar silk official robe (yuanlingpao) with completely plain front (NO square rank badge) and jade-ornamented leather belt, chest-up portrait in a dim Song hall lit ONLY by a plain open-flame beeswax pillar candle in a low bronze saucer (STRICTLY NO glass lamp, NO kerosene lamp, NO glass chimney anywhere), principled jurist official gravitas',
  ay_rel_wanganshi:
    'A 47-year-old Northern Song dynasty Vice Grand Councilor statesman scholar man (Wang Anshi), intense gaunt sharp-eyed visionary scholar face with deep brows, slightly unkempt dark beard, and austere unyielding intellectual resolve, wearing an authentic Northern Song black gauze futou cap with long straight horizontal wings and a solid austere dark purple-crimson Northern Song round-collar silk court robe (yuanlingpao) with completely plain front (NO square rank badge) and understated belt, towering reformist statesman presence',
};

const SCENES = {
  ay_cover: [
    '16:9',
    'Atmospheric wide cinematic view of a Northern Song dynasty coastal prefectural yamen and rocky misty harbor town in Dengzhou Shandong under cold pouring autumn rain at twilight: sweeping dark grey clay tile Song roofs with wooden dougong brackets and weathered timber yamen courtyard wall rising on the right side glowing faintly with two warm amber plain silk Chinese lanterns under eaves (STRICTLY NO characters on lanterns or lintels, zero plaques), dark storm-whipped coastal sea waves and wet bluestone lane glimmering in pouring rain, leaving moody cold slate-blue rain negative space on the left side for cinematic poster composition',
  ],
  ay_open_1: [
    '16:9',
    'Moody wide cinematic shot of a rain-swept Northern Song dynasty Shandong coastal village melon field at midnight during a torrential rainstorm (1068 CE): a solitary rough thatched timber farm watch-hut standing amidst wet muddy melon vines under driving cold rain and distant pale lightning flash, a half-open crude wooden hut door revealing pitch darkness inside, rain puddles reflecting faint cold moonlight, eerie rural suspense (STRICTLY NO people clearly visible, NO modern items, NO text)',
  ],
  ay_open_2: [
    '16:9',
    'Dramatic wide cinematic shot inside the solemn Northern Song dynasty Dengzhou prefectural court hall during cold pouring rain: weathered dark cedar columns with Song dougong brackets, bare plain wooden lintel without any inscribed plaque, a dignified Song prefect in solid purple round-collar robe and straight-winged futou cap seated calmly behind a candlelit wooden bench leaning forward to question a kneeling young peasant woman in coarse off-white hemp mourning clothes on the wet stone floor, while a green-robed Song clerk records testimony with bamboo brush beside flickering tall beeswax candles (STRICTLY NO text, NO characters anywhere)',
  ],
  ay_open_3: [
    '16:9',
    'Solemn unoccupied cinematic wide shot inside the Northern Song dynasty Kaifeng Court of Judicial Review (Shenxingyuan) archive chamber at night during heavy cold rain (STRICTLY NO people): tall dark timber pillars, plain unadorned walls with zero hanging scrolls or plaques, a long dark elm judicial desk illuminated by tall burning amber beeswax pillar candles in bronze candlesticks holding stacked blank thread-bound Northern Song law books, a waxed dark bamboo scroll tube, a crimson betrothal paper, and a plain flat rectangular Chinese hardwood magistrate desk block (jingtangmu, STRICTLY NO Western judge hammer or mallet), cold blue-grey rain streaking outside carved Song lattice windows',
  ],
  ay_slot_0: [
    '1:1',
    'Quiet somber unoccupied interior of a humble Northern Song dynasty Shandong rural peasant courtyard home on a gloomy rainy day (STRICTLY NO people): simple wooden ancestral mourning table draped in coarse undyed off-white hemp cloth with plain unlit white tallow candles and ceramic incense burner, beside a rustic wooden table holding a folded crimson paper betrothal package tied with red cord and two plain cloth bolts, stark visual contrast between mourning and forced betrothal under dim cold rainy window light (STRICTLY NO text, NO characters)',
  ],
  ay_slot_1: [
    '1:1',
    'Tense dark unoccupied interior of a crude Northern Song dynasty thatched melon-field watch-hut during a torrential night rainstorm (STRICTLY NO people): damp woven straw mat on a rough wooden plank cot in near-total pitch darkness, a rustic shallow unlit clay earthenware oil saucer dish (ancient Chinese pottery lamp dish with cold unlit rush wick, STRICTLY NO glass chimney, NO glass lamp, NO kerosene lamp anywhere) resting on a rough tree stump, wet rain dripping through the thatch eaves onto dark muddy floor, and outside the ajar rough timber door a shadowy wet brushwood pile in driving rain (STRICTLY NO modern items, NO text)',
  ],
  ay_slot_2: [
    '1:1',
    'Solemn unoccupied Northern Song dynasty Dengzhou prefectural yamen courtroom bench on a rainy morning (STRICTLY NO people): dark carved elm judge desk covered in muted dark blue cloth holding a plain flat rectangular dark hardwood Chinese magistrate striking block (jingtangmu, a simple rectangular wood bar, STRICTLY NO Western judge hammer or mallet), plain bronze seal box, an opened blank paper interrogation logbook with bamboo tally slip, and an unstained wooden firewood chopping knife resting cleanly on a dark linen tray beside warm flickering beeswax candles, cold rain misty courtyard outside lattice doors (STRICTLY NO plaques, NO text)',
  ],
  ay_slot_3: [
    '1:1',
    'Cold dim unoccupied back timber corridor of the Northern Song dynasty Kaifeng Court of Judicial Review during pouring spring rain at night (STRICTLY NO people): rain-wet dark cedar gallery pillars and Song lattice balustrades overlooking a glistening bluestone courtyard, a small carved wooden side table lit by a single beeswax candle holding a rain-damp blue cloth travel satchel slightly open to reveal a waxed dark bamboo scroll tube tucked inside its lining, heavy judicial secrecy (STRICTLY NO plaques, NO glass lamps, NO text)',
  ],
  ay_ev_record: [
    '1:1',
    'Detailed overhead studio close-up on a dark Song dynasty elm wood judicial desk lit ONLY by a simple open-flame beeswax pillar candle in a low bronze saucer (STRICTLY NO glass lamp, NO kerosene lamp): an opened aged Northern Song folded paper courtroom interrogation logbook of coarse yellowing mulberry paper covered solely with faint abstract unintelligible vertical ink brush strokes and two narrow pale bamboo time-marker slips tucked along the margin with faint red wax dots, resting beside a dark slate inkstone and bamboo brush (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  ay_ev_betrothal: [
    '1:1',
    'Detailed overhead studio close-up on a dark Northern Song wooden desk under warm beeswax candlelight: two contrasting official documents side by side — on the left an aged yellowed hemp-paper household registry slip bearing faint abstract unintelligible vertical ink strokes and a small red vermilion date dot, and on the right a folded dark crimson-red Song betrothal contract paper tied with a frayed red silk string and faint abstract unintelligible brush marks, beside a thin strip of coarse white mourning hemp cloth (STRICTLY NO legible Chinese characters, NO letters, NO numbers)',
  ],
  ay_ev_edict: [
    '1:1',
    'Detailed overhead studio close-up on a dark Northern Song judicial table under warm beeswax candlelight: an opened imperial Northern Song legal statute codex scroll of pale cream paper mounted on dark wood rollers covered solely with neat faint abstract unintelligible vertical ink lines, with two prominent bold crimson-vermilion brush strike-through slashes and smeared red ink corrections cutting directly across the middle columns, next to a dry cinnabar ink dish (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  ay_end_truth: [
    '16:9',
    'Solemn uplifting cinematic wide shot of the Northern Song dynasty Kaifeng imperial court courtyard and Dengzhou coastal horizon tone at crisp dawn just as heavy spring rain clears: soft pale golden sunrise breaking through receding slate clouds to illuminate wet grey Song clay tile roofs, intricate wooden dougong eaves, and glistening bluestone flagstones, while in the foreground under the timber portico a neatly tied crimson-cord imperial legal petition scroll rests serenely on a dark elm desk beside a clean brass seal box (STRICTLY NO modern buildings, NO text)',
  ],
  ay_end_curved: [
    '16:9',
    'Oppressive dim interior of the Northern Song dynasty Kaifeng Court of Judicial Review archive hall under relentless cold rain (STRICTLY NO Western hammer or judge gavel mallet anywhere): rows of neatly tied blank judicial sentence scrolls sealed with heavy dark red wax stacked undisturbed on a dark wooden bench beside a plain closed bronze official seal box and a flat rectangular dark hardwood Chinese desk weight bar while tall beeswax candles burn coldly behind tightly shut lattice doors, cold rigid legalism burying mercy in silence (STRICTLY NO text)',
  ],
  ay_end_scapegoat: [
    '16:9',
    'Bleak rain-soaked coastal mud road outside a plain unmarked Northern Song dynasty prefectural prison wall in dreary cold sea rain (walls and timber gate are 100% bare plain grey brick and dark wood, STRICTLY NO stone plaque, NO text anywhere): a lone weathered middle-aged Song village headman in soaked coarse grey linen robe wearing a wooden cangue led away into cold coastal rain mist by two Song yamen guards in dark rain cloaks and bamboo rain hats, while imposing grey-tiled yamen rooftops loom untouched behind, melancholic desaturated tone',
  ],
  ay_end_sealed: [
    '16:9',
    'Cold dim Northern Song dynasty judicial archive vault at dreary rainy twilight: a heavy iron-clasped dark wooden document chest tightly bound with rough hemp rope and blank aged paper seal strips pushed deep into shadowy cedar shelving while a freshly snuffed beeswax candle sends up a thin curling wisp of white smoke on a bare elm desk in the foreground, haunting unresolved silence (STRICTLY NO text)',
  ],
  ay_end_partial: [
    '16:9',
    'Half-open dark carved wooden Song lattice doors of an unoccupied judicial hall looking out over a misty rain-swept stone courtyard at cold twilight (STRICTLY NO people, STRICTLY NO glass lanterns, NO plaques, NO wall scrolls): inside the foreground a dark elm wood judicial table holding an uncapped waxed bamboo scroll tube and scattered blank folded paper slips resting half in warm amber beeswax candlelight and half in deep cold slate-blue shadow',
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
  const calmName = `ay_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`ay_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 AYUN ART ASSETS READY!');
