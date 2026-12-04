/**
 * 稗官公案《番禺石室七尸案》专属清代雍正五年岭南番禺潭村秋夜阴雨写实古风美术批量生成脚本（统一 py_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：清 · 雍正五年九月初三夜至乾隆二年（公元 1727—1737 年）广东广州府番禺县慕德里司潭村与县衙，
 *   岭南秋夜阴雨（autumn-rain），冷青灰秋雨夜雾与火场橙红残焰、堂内暖琥珀蜂蜡烛光强烈对比；
 *   严守清代雍正服饰形制（清代剃发留辫、瓜皮帽/清式长袍马褂/官帽补服马蹄袖、岭南粗布短打，绝无宋明襆头乌纱）
 *   及岭南广府青砖镬耳屋（huo'erwu）、青砖花岗岩石室形制，严禁玻璃煤油灯、西方木槌、现代物件及任何可读文字牌匾。
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、清代服饰、光影与背景一致。
 * - 原始图落盘 art/raw2/py_*.jpg，自动用 macOS sips 规范压缩至 public/art/py_*.jpg。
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
  'Cinematic historical drama film still, photorealistic portrait photography, Qing dynasty Yongzheng reign China (1727 CE, Panyu County, Guangzhou Prefecture, Lingnan Guangdong) during a cold dreary autumn rainstorm at night, cold slate-blue autumn rain streaks and misty Lingnan blue-brick courtyard visible through dark carved rosewood lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, weathered dark Cantonese timber pillars and bare lime-washed brick wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic early Qing dynasty 1727 hairstyles and attire (authentic Qing shaved front forehead with braided queue behind, or traditional Qing dark satin skullcap guapimao, or Qing conical official hat with crimson tassel; Qing cross-front robes changpao magua or coarse Lingnan cotton tunic; STRICTLY NO Song futou caps, NO Ming wushamao, NO modern clothes, NO glasses, NO glass kerosene lamps). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Qing dynasty Yongzheng reign China (1727 CE, Panyu County, Guangzhou Prefecture, Lingnan Guangdong) in cold pouring autumn night rain, authentic Lingnan Cantonese vernacular architecture with iconic curved wok-ear gable walls (huo er wu), weathered blue-grey Canton bricks, heavy granite stone doorframes, dark grey clay tile roofs glistening in pouring rain, dark carved timber yamen halls, wet granite flagstones, warm glowing amber beeswax pillar candles and plain translucent horn or oiled-paper traditional Chinese lanterns contrasting against cold slate-blue autumn rain mist and faint distant firelight glow (STRICTLY NO modern buildings, NO electric lights, NO glass kerosene hurricane lamps, NO glass chimneys, NO power lines, NO modern clothes, NO Western judge gavel). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed hall plaques (leave all lintel spaces completely plain bare carved wood or blank stone), NO couplets, NO wall scrolls with characters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  liangzhong:
    'A 56-year-old Qing dynasty Lingnan Cantonese senior family gatekeeper manservant man (Liang Zhong), weathered lined sun-tanned honest face with graying wispy mustache and deep fearful anxious eyes haunted by trauma, authentic Qing shaved front forehead with graying braided queue tucked back, wearing a rain-dampened coarse dark ash-grey and indigo cotton Qing peasant short jacket and cloth-buttoned vest (qing cloth duanda tunic), humble trembling loyal old Cantonese house servant bearing',
  lingguixing:
    'A 46-year-old Qing dynasty wealthy Lingnan Cantonese rural gentry landlord man (Ling Guixing), sharp-featured pale calculating aristocratic face with cold hooded shrewd eyes, thin arched brows, and neatly trimmed dark mustache and chin beard, wearing a dark plum-black satin Qing skullcap (guapimao) over shaved front forehead, rich deep navy-black brocade silk Qing long robe (changpao) layered with a dark bronze-trimmed satin riding jacket (magua) and subtle jade thumb ring, standing inside a dim Lingnan hall lit ONLY by a single plain open-flame beeswax pillar candle in a low bronze saucer on a dark side table (STRICTLY NO glass lamp, NO kerosene lamp, NO glass chimney, NO oil lamp anywhere in the background), smooth ruthless Cantonese rich merchant gentry bearing',
  cairen:
    'A 48-year-old Qing dynasty Panyu County yamen criminal-records clerk man (Cai Ren), lean sallow crafty face with wary darting eyes, faint bitter lines around the mouth, and sparse goatee, wearing a plain dark black felt Qing minor-clerk brimless cap with small brass button over shaved front forehead, muted dark slate-blue Qing cotton-silk yamen clerk long robe with horse-hoof cuffs and a plain dark cloth sash (NO high official rank badge), calculating cautious corrupt county yamen scribe bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, Qing dynasty hairstyle/hat, Qing Lingnan attire, cold autumn rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard, Qing dynasty hairstyle/hat, Qing Lingnan attire, cold autumn rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, beard, Qing dynasty hairstyle/hat, Qing Lingnan attire, cold autumn rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  py_rel_liangtianlai:
    'A 36-year-old Qing dynasty Lingnan Cantonese bereaved merchant survivor man (Liang Tianlai), gaunt hollow-cheeked grief-stricken yet fiercely determined face with dark circles under red-rimmed eyes and disheveled stubbly jaw, authentic Qing shaved front forehead with slightly damp loose queue, wearing a mud-stained coarse undyed off-white hemp Qing mourning robe (xiaofu) soaked by autumn rain, clutching a rolled blank white appeal cloth tightly against his chest, tragic unyielding petitioner bearing',
  py_rel_chuansaiqi:
    'A 42-year-old Qing dynasty Nanhai Guangdong notorious bandit leader man (Chuan-sai Qi / He Xinkui), fierce scarred sun-blackened face with a prominent jagged old scar running across his left cheek, cold ruthless predator eyes, and rough stubble, dark coarse cloth wrapped around his Qing shaved forehead, wearing a soaked black-brown coarse Cantonese martial short jacket with broad cloth waist belt, sinister dangerous Lingnan highwayman presence',
  py_rel_zhangfeng:
    'A 45-year-old Qing dynasty righteous Lingnan Cantonese beggar witness man (Zhang Feng), bony weathered honest face with bruised cheekbone, messy unkempt graying hair and stubble, clear steadfast upright eyes showing fearless conscience, wearing patched tattered rain-soaked dark brown hemp beggar rags draped over thin shoulders, noble humble Cantonese folk hero bearing',
  py_rel_zhixian:
    'A 52-year-old Qing dynasty Panyu County Magistrate official man (Panyu Zhixian), plump complacent sly bureaucratic face with drooping mustache and evasive greedy eyes, wearing an authentic Qing dynasty Yongzheng conical dark satin official hat with red silk fringe and modest gilded finial button, dark navy Qing mandarin surcoat (bufu) with an embroidered bird square rank badge on chest and horse-hoof cuffs, corrupt self-protective Qing county official bearing',
};

const SCENES = {
  py_cover: [
    '16:9',
    'Atmospheric wide cinematic view of a Qing dynasty Lingnan Cantonese village manor (Tancun, Panyu County, Guangzhou) under cold pouring autumn rain at night (1727 CE): iconic curved blue-brick wok-ear gable roofs (huo er wu) and a fortified blue-brick and granite stone chamber (shishi) rising on the right side, glowing ominously with flickering fiery orange-amber arson smoke drifting from high narrow stone vents and two wet plain amber paper lanterns under dark eaves (STRICTLY NO characters on lanterns or lintels, zero plaques), rain-slicked granite village alley shimmering with puddles and cold slate-blue autumn rain mist leaving moody dark negative space on the left side for cinematic poster composition',
  ],
  py_open_1: [
    '16:9',
    'Dramatic wide cinematic shot of a Qing dynasty Lingnan Cantonese wealthy courtyard compound in Panyu Tancun during a torrential autumn night rainstorm (1727 CE): heavy plain bare blue-brick wok-ear gable walls and unadorned granite doorframes glistening in rain (100% bare plain brick and unadorned wood lintels, STRICTLY NO overhead plaques, NO hanging vertical wooden couplet boards, NO signage on any wall or pillar), shadowy masked silhouettes in dark soaked Cantonese rain cloaks bypassing an untouched wooden outer storehouse and rushing straight toward a fortress-like blue-brick granite stone vault house (shishi) in the inner courtyard, carrying clay oil jars and flickering pine torches through driving rain (STRICTLY NO legible text, NO modern items)',
  ],
  py_open_2: [
    '16:9',
    'Haunting wide cinematic shot outside the heavily scorched blue-brick and granite stone chamber (shishi) of Tancun on a cold rainy dawn after the fire: thick wet black soot streaking upward from a heavy scorched forged-iron doorway visibly barred from the outside by a charred iron bolt, shattered clay sulfur-and-oil jars lying on wet granite steps amidst rain puddles and drifting grey smoke, while a Qing county yamen clerk in dark robe stands quietly near the courtyard arch holding a blank paper folder under an oiled-paper umbrella (STRICTLY NO text, NO characters)',
  ],
  py_open_3: [
    '16:9',
    'Solemn unoccupied cinematic wide shot inside the Qing dynasty Guangzhou Imperial Commissioner judicial review hall at night during cold autumn rain (STRICTLY NO people): dark Cantonese carved timber pillars, completely bare plain wooden lintels without any inscribed plaques or wall scrolls, a long dark rosewood magistrate bench lit by tall burning amber beeswax pillar candles in pewter candlesticks holding a charred iron door bolt wrapped in hemp cloth, an unsealed blue-cloth document box, stacked blank Qing casebooks, and a plain flat rectangular hardwood Chinese magistrate desk block (jingtangmu, STRICTLY NO Western hammer or gavel), cold blue-grey autumn rain streaking outside lattice windows',
  ],
  py_slot_0: [
    '1:1',
    'Somber unoccupied interior of a Qing dynasty Lingnan Cantonese ancestral clan hall and courtyard veranda under gloomy pre-storm autumn clouds (STRICTLY NO people): weathered blue-brick walls, carved granite column bases, a dark rosewood table holding an unrolled blank geomantic hill-grave scroll diagram and a brass compass (luopan) beside two cold untouched porcelain teacups and an unlit sandalwood incense coil, heavy unspoken clan feud tension (STRICTLY NO legible Chinese characters, NO plaques)',
  ],
  py_slot_1: [
    '1:1',
    'Tense dramatic unoccupied close architectural view of the heavy granite-framed forged-iron door of a Qing dynasty Lingnan blue-brick stone chamber (shishi) during a pouring autumn rainstorm at night (STRICTLY NO people): a thick soot-blackened iron bar bolt jammed tightly across the exterior iron staples from the outside, dark glistening oil streaks and yellow-brown sulfur residue pooled across the wet granite threshold beside two overturned earthenware oil jars, faint angry orange firelight glow and thick dark smoke curling through the narrow iron door seam into cold blue rain (STRICTLY NO text)',
  ],
  py_slot_2: [
    '1:1',
    'Dim secretive unoccupied interior of the Qing dynasty Panyu County yamen criminal-records clerk chamber on a gloomy rainy morning (STRICTLY NO people): weathered dark wooden writing desk lit by a single warm beeswax pillar candle in a low brass saucer (STRICTLY NO glass lamp, NO kerosene lamp), an opened blank draft casebook showing scraped-thin paper erasure spots beside a small steel scraping knife, bamboo ink brush, cinnabar ink dish, and a folded silver-bank promissory note tucked partly beneath a blue-cloth archival folder with a hidden lining pocket (STRICTLY NO legible text or characters)',
  ],
  py_slot_3: [
    '1:1',
    'Bleak dim unoccupied corridor of a Qing dynasty Panyu County stone-and-timber jailhouse at cold rainy night (STRICTLY NO people): damp mossy blue-brick walls, thick vertical dark hardwood prison bars casting long shadows under a single plain oiled-paper lantern hanging in the mist, on the wet stone floor outside a cell lies a discarded heavy wooden ankle-press torture rack (jiagun) beside a rain-damp straw mat and a blank folded coroner slip, chilling injustice atmosphere (STRICTLY NO text, NO plaques)',
  ],
  py_ev_ironbolt: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing dynasty rosewood judicial evidence table lit ONLY by warm amber beeswax candlelight (STRICTLY NO glass lamp, NO kerosene lamp): a heavy soot-blackened forged-iron exterior door bolt bar with heat-blistered rust and charred ash resting beside a cracked coarse Lingnan brown earthenware jar spilling glistening dark lamp-oil residue and pale yellow crystalline sulfur powder onto a dark hemp cloth tray, stark forensic arson proof (STRICTLY NO legible characters, NO letters, NO numbers)',
  ],
  py_ev_bandit: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing dynasty rosewood desk under warm beeswax candlelight: an aged yellowed folded Qing interrogation confession sheet bearing faint abstract unintelligible vertical ink brush strokes and a vivid crimson thumbprint seal in the lower corner, placed beside a narrow worn stitched cloth ledger book with faint abstract ink tallies and a rough charcoal floorplan sketch showing a courtyard and inner square stone room (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  py_ev_prison: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing dynasty judicial table under warm beeswax candlelight: two contrasting official documents side by side — on the left an aged yellowed Qing coroner bone-injury diagram sheet showing an abstract simple outline of a human figure with small red cinnabar ink marks at the lower shins and faint abstract unintelligible vertical brush lines, and on the right a crisp pale-cream Cantonese silver bank draft slip bearing a red wax stamp seal and torn stub edge (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  py_end_truth: [
    '16:9',
    'Solemn uplifting cinematic wide shot of the Qing dynasty Lingnan Panyu Tancun village and curved blue-brick wok-ear gable roofs (huo er wu) at crisp golden dawn right after autumn rain clears: soft warm sunrise breaking through parting slate clouds over glistening wet grey clay tiles, misty Pearl River delta hills in the distance, while in the foreground on a dark Cantonese timber portico desk rests a neatly tied crimson-cord imperial judicial memorial scroll beside a clean bronze official seal box and extinguished beeswax candles (STRICTLY NO modern buildings, NO text)',
  ],
  py_end_curved: [
    '16:9',
    'Oppressive dim interior of the Qing dynasty Guangzhou judicial archive chamber under relentless autumn rain (STRICTLY NO Western hammer or judge gavel anywhere): neatly tied blank official case scrolls sealed with heavy dark red wax stacked undisturbed beside a closed bronze seal box and a flat rectangular dark hardwood Chinese magistrate desk block on a rosewood bench, while beyond tightly shut carved lattice doors cold blue autumn rain beats endlessly against wet blue-brick wok-ear walls, burying seven lives in official silence (STRICTLY NO text)',
  ],
  py_end_scapegoat: [
    '16:9',
    'Bleak rain-soaked Lingnan mud road outside a plain bare blue-brick Qing county yamen prison wall in dreary cold autumn rain (walls and timber gate are 100% bare plain blue brick and dark wood, STRICTLY NO stone plaque, NO text anywhere): a lone haggard middle-aged Qing county clerk in soaked dark slate robe wearing a heavy wooden cangue led away into cold rain mist by two Qing yamen guards in oiled rain cloaks and bamboo conical hats, while the opulent curved wok-ear mansion roofs of the rich landlord stand untouched on the misty hillside behind',
  ],
  py_end_sealed: [
    '16:9',
    'Cold dim Qing dynasty Guangzhou judicial archive vault at dreary rainy twilight: a heavy iron-clasped dark camphorwood document chest tightly bound with rough hemp rope and blank aged paper seal strips pushed deep into shadowy timber shelving while a freshly snuffed beeswax candle sends up a thin curling wisp of white smoke on a bare rosewood desk in the foreground, haunting unresolved Lingnan mystery (STRICTLY NO text)',
  ],
  py_end_partial: [
    '16:9',
    'Half-open dark carved Cantonese rosewood lattice doors of an unoccupied Qing judicial hall looking out over a misty rain-swept blue-brick wok-ear courtyard at cold autumn twilight (STRICTLY NO people, STRICTLY NO glass lanterns, NO plaques, NO wall scrolls): inside the foreground a dark wooden judicial desk holding an opened blue-cloth document box, a charred iron bolt, and scattered blank paper slips resting half in warm amber beeswax candlelight and half in deep cold slate-blue rain shadow',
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
  const calmName = `py_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`py_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 PANYU ART ASSETS READY!');
