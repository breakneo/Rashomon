/**
 * 郡县奇冤《山阳查赈毒杀案》专属清嘉庆隆冬大雪写实古风美术批量生成脚本（统一 sy_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：清嘉庆十三年十一月初七（公元 1808 年隆冬大雪）江苏淮安府山阳县善缘庵与淮安府衙，
 *   凛冽冰蓝雪夜与堂内暖橘烛火/炭盆冷暖对比，严守清代官帽暖帽补服、瓜皮帽马褂与清代辫发规制，严禁唐宋明服制与盛夏暖光
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、清装、光影与背景一致
 * - 原始图落盘 art/raw2/sy_*.jpg，自动用 macOS sips 规范压缩至 public/art/sy_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Qing dynasty Jiaqing reign (1808 CE) in freezing heavy winter snowfall inside Huai-an Prefecture Yamen courtroom in Jiangsu, dramatic cool-warm lighting contrast: icy slate-blue winter snow glare filtering through distant lattice doors behind warm flickering amber tallow candlelight on the subject face, dark timber Qing yamen pillars and muted grey-charcoal plaster interior with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Qing dynasty winter attire (Qing winter fur-brimmed official nuanmao hat with red silk tassel and finial knob, dark navy mandarin bufu robe with embroidered square rank badge, or Qing winter guapimao skullcap and padded magua riding jacket over Qing shaved-forehead queue; STRICTLY NO Song/Tang futou hats, NO Ming robes, NO modern glasses or clothing). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Qing dynasty Jiaqing reign (1808 CE) during a heavy freezing winter snowstorm in Huai-an Prefecture and Shanyang County (Jiangsu, Jianghuai region), crisp cold-blue snow-covered grey curved Qing roofs, frosted dark wooden lattice doors, bare winter trees and drifting heavy snowflakes contrasting dramatically with warm golden-orange lantern and tallow candle glow indoors, authentic Qing dynasty Jianghuai yamen and Buddhist convent architecture (STRICTLY NO summer greenery, NO heat haze, NO modern objects, NO electric lights). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques, NO banners with letters, NO shop signs with text, NO watermarks, NO borders.';

const CHARS = {
  lixiang:
    'A 33-year-old Qing dynasty personal manservant man (Li Xiang), lean narrow shifty face, darting anxious eyes, slight sparse mustache, wearing an authentic Qing dynasty black padded winter melon skullcap (guapimao) over a partially shaved Qing forehead with braided queue tucked behind, dressed in a worn dark grey-brown quilted winter short riding jacket (magua) over a coarse dark indigo cotton winter robe, hunched servile yet deeply uneasy bearing',
  wangshenhan:
    'A 48-year-old Qing dynasty seventh-rank County Magistrate official man (Wang Shenhan, Magistrate of Shanyang), sharp calculating weathered face, cold ruthless narrowed eyes, trimmed dark Qing mustache and goatee, wearing an authentic Qing dynasty winter black fur-brimmed official hat (nuanmao) with crimson silk tassel and plain gold finial knob, dressed in a deep navy-black winter fur-collared mandarin coat (bufu) with an embroidered seventh-rank civilian bird square chest badge over a dark slate robe, shrewd formidable bureaucratic poise',
  wanggu:
    'A 56-year-old Qing dynasty fourth-rank Prefectural Governor official man (Wang Gu, Prefect of Huai-an), dignified fleshy solemn face, guarded haughty heavy-lidded eyes, graying neat mustache and beard, wearing an authentic Qing dynasty winter sable-fur-brimmed official hat (nuanmao) with crimson silk tassel and opaque dark blue sapphire finial knob, dressed in an opulent dark midnight-blue winter mandarin coat (bufu) with an embroidered fourth-rank civilian FLYING WHITE WILD GOOSE BIRD square chest badge (STRICTLY a flying white bird/goose among clouds, STRICTLY NO dragon, NO serpent, NO beast) and amber official court beads (chaozhu) draped over his chest, imposing guarded official authority',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Qing hat/headwear, beard if any, Qing winter attire, cold-blue snow and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Qing hat/headwear, beard if any, Qing winter attire, cold-blue snow and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of nervous cold sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Qing hat/headwear, beard if any, Qing winter attire, cold-blue snow and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in sweat, emotionally shattered.',
};

const RELATED = {
  sy_rel_liyuchang:
    'A 30-year-old Qing dynasty upright newly appointed scholar-official man (Li Yuchang, Imperial Relief Inspector), clean earnest resolute scholar face, clear righteous eyes, subtle youthful mustache, wearing an authentic Qing dynasty winter black fur-brimmed official hat (nuanmao) with crimson silk tassel and plain gold finial knob, dressed in a neat humble slate-indigo winter mandarin robe with a seventh-rank civilian bird square chest badge, noble unyielding integrity in freezing winter light',
  sy_rel_litaiqing:
    'A 54-year-old Qing dynasty Shandong rural elder gentry scholar man (Uncle Li Taiqing), weathered lined upright face etched with grief and iron determination, graying short beard, wearing an authentic Qing dynasty plain dark felt winter cap (guapimao) and a heavy worn dark charcoal-brown padded cotton winter long gown (changpao) with snow dust on the shoulders, fearless resolute demeanor',
  sy_rel_baoxiang:
    'A 36-year-old Qing dynasty magistrate household retainer man (Bao Xiang), lean angular sinister face, cold sly squinting eyes, thin mustache, wearing an authentic Qing dynasty dark black winter felt cap with a small crimson knot over a Qing queue and a heavy dark charcoal padded winter riding jacket (magua) with a wide cloth waist sash, lit only by traditional Chinese tallow candles in plain brass candlesticks (STRICTLY NO glass kerosene lamp, NO Western glass hurricane lamp, NO oil lamp with glass chimney), secretive ruthless bearing',
  sy_rel_wuzuo:
    'A 62-year-old Qing dynasty veteran county coroner elder man (Old Coroner of Shanyang), deeply wrinkled honest compassionate face, sorrowful truthful eyes, wispy silver-grey beard, wearing an authentic Qing dynasty humble dark coarse cloth winter ear-flap cap and a faded slate-grey padded cotton winter coat, weathered upright humble artisan dignity',
};

const SCENES = {
  sy_cover: [
    '16:9',
    'Atmospheric Qing dynasty Jiaqing reign heavy winter snowstorm night over Shanyuan Buddhist Convent and Huai-an yamen roofs rising on the right side, thick white snow blanketing grey curved Qing eaves and bare winter branches, warm glowing amber oiled-paper lantern casting golden light onto snow-dusted dark timber courtyard steps in the lower-right foreground beside an abandoned wooden relief-ledger chest and coiled coarse hemp rope, while deep cold-blue winter blizzard mist and falling snowflakes fill the left side for cinematic poster negative space, STRICTLY NO text, NO plaques',
  ],
  sy_open_1: [
    '16:9',
    'Wide cinematic establishing shot of a snow-blanketed Qing dynasty Jianghuai town courtyard at Shanyuan Convent in heavy November winter snowfall, cold icy blue dusk outside contrasting with one warm glowing amber candlelight window inside the quiet west wing timber study where a solitary scholar-official silhouette sits bent over account ledgers at a desk, solemn winter stillness, STRICTLY NO plaques or characters',
  ],
  sy_open_2: [
    '16:9',
    'Dramatic freezing snowstorm night outside the dark wooden lattice doors of Shanyuan Convent west wing in Qing dynasty Huai-an, heavy swirling snowflakes blown across fresh white snow, eerie warm flickering yellow candlelight shining from within the translucent paper window casting a faint ominous silhouette of a coarse rope and overturned teacup inside, deep footprints leading away into the dark snowy alley, tense mystery atmosphere',
  ],
  sy_open_3: [
    '16:9',
    'Cinematic wide shot inside a solemn Qing dynasty imperial review courtroom hall during a heavy winter snowstorm, icy blue daylight slanting through tall wooden doors onto a grand dark lacquered desk lit by flickering red-and-amber tallow candles, where a folded blood-spotted white cotton garment lining, an unrolled blank official scroll, and a darkened silver testing needle rest quietly beside a brass charcoal brazier, STRICTLY NO wall plaques or calligraphy',
  ],
  sy_slot_0: [
    '1:1',
    'Interior of a lavish Qing dynasty Shanyang County Yamen winter banquet parlor at late dusk while thick snow falls outside the carved lattice windows, warm glowing brass charcoal brazier and red silk lanterns illuminating a dark rosewood banquet table set with porcelain wine cups, untouched dishes, and stacks of tied blue-cloth account ledgers beside a small gleaming silver ingot tray, tense silent confrontation atmosphere, STRICTLY NO text or wall scrolls',
  ],
  sy_slot_1: [
    '1:1',
    'Dimly lit interior of a freezing Qing dynasty convent study room (Shanyuan Convent west wing) on a heavy snowy midnight, cold blue winter snowlight drifting through a cracked wooden lattice door, a shattered celadon teacup with spilled dark tea and pale white mineral powder on a wooden table beside a flickering tallow candle in a plain bronze dish and a coiled coarse hemp rope resting under dark exposed ceiling timber rafters (STRICTLY NO feather quill pen, NO ink bottle, NO Western objects), chilling suspense',
  ],
  sy_slot_2: [
    '1:1',
    'Snow-covered courtyard and open wooden hall of Shanyuan Convent on a bitter freezing morning, icy blue snow glare meeting warm smoke from a brass brazier, a wooden Qing yamen bamboo punishment paddle (banzi) tossed onto snow-dusted bluestone steps beside a crumpled traditional Qing thread-stitched bamboo-paper coroner ledger book and overturned stone inkstone (STRICTLY NO modern clipboard, NO metal clip), cold bureaucratic menace, STRICTLY NO inscribed text or plaques',
  ],
  sy_slot_3: [
    '1:1',
    'Quiet opulent private study (Qianyafang) inside Qing dynasty Huai-an Prefecture Yamen on a snowy winter midday, pale cold snowlight through paper lattice windows contrasting with warm amber tabletop lamp glow, a carved dark rosewood secret lacquer box partially tucked inside a hidden wooden cabinet niche beside a folded blank silk-lined paper packet and sealed red-wax ledger, secretive conspiracy atmosphere, STRICTLY NO legible text',
  ],
  sy_ev_note: [
    '1:1',
    'Detailed macro studio-style close-up on a dark Qing dynasty lacquered wooden courtroom table bathed in cold winter snowlight from one side and warm tallow candlelight from the other: a torn pale-white winter cotton shirt inner lining stained with dark dried crimson-brown spots folded open to reveal a crumpled yellowed mulberry-paper slip with faint abstract blurred dark ink brush strokes ONLY (STRICTLY NO legible Chinese characters or letters), resting atop a thick stitched blue-cloth Qing tax-relief account ledger, plain dark wood background',
  ],
  sy_ev_corpse: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing dynasty courtroom examination table in dramatic cool-warm snow and candle lighting: a tarnished blackened silver forensic testing needle (yin zhen) resting on a clean folded white mulberry silk cloth beside an open traditional Qing stitched bamboo-paper coroner diagram book (showing ONLY a faint abstract vintage anatomical torso outline sketch, STRICTLY NO legible Chinese characters or words) and a small ceramic vinegar-steaming dish with faint rising wisps of steam, solemn historical forensic still life',
  ],
  sy_ev_rope: [
    '1:1',
    'Detailed macro close-up on a dark Qing dynasty wooden evidence table in cold winter window light and warm candlelight: a thick frayed coarse hemp rope coiled beside a weathered dark timber beam wood sample showing fresh one-way frayed abrasion fibers, next to a broken celadon porcelain teacup shard containing dark dried tea residue and fine pale-white crystalline mineral powder, authentic historical forensic evidence still life, STRICTLY NO text',
  ],
  sy_end_truth: [
    '16:9',
    'Majestic cinematic wide shot of a Qing dynasty Huai-an Prefecture stone courtyard at clear crisp sunrise just after a heavy winter snowfall, pure golden morning sunbeams breaking across pristine white snow-blanketed grey curved Qing roofs, an upright Qing imperial inspector in dark navy winter fur-collared mandarin coat and red-tasseled official winter hat standing firmly on the stone steps holding a tied yellow-silk imperial memorial scroll, triumphant solemn justice, STRICTLY NO plaques or text',
  ],
  sy_end_curved: [
    '16:9',
    'Quiet opulent interior of a Qing dynasty prefectural reception hall on a dreary overcast snowy afternoon, lit by traditional Chinese carved-wood oiled-silk lanterns and tallow candles in bronze candlesticks (STRICTLY NO glass kerosene lamps, NO Western hurricane lanterns), a neatly tied official dossier box sealed with red wax resting beside a glowing brass charcoal brazier and blue-and-white porcelain tea service on a carved rosewood desk while heavy snow falls silently outside closed lattice doors, ironic stifling official calm, STRICTLY NO wall calligraphy or characters',
  ],
  sy_end_scapegoat: [
    '16:9',
    'Bleak freezing snow-covered alley outside dark grey brick Qing dynasty county prison walls during heavy falling snow, a solitary bound humble Qing servant in tattered grey padded winter coat escorted away through deep snow by two Qing yamen bailiffs in winter felt caps while grand warm-lit yamen roofs stand untouched in the snowy distance, cold desaturated tragic tone',
  ],
  sy_end_sealed: [
    '16:9',
    'Dim freezing Qing dynasty imperial archive storeroom in late snowy winter twilight, a narrow shaft of icy blue snowlight cutting across dusty timber shelves onto a hemp-tied dark wooden case chest holding a coiled frayed rope and folded white cloth sealed away untouched, quiet melancholic unresolved atmosphere, STRICTLY NO text or labels',
  ],
  sy_end_partial: [
    '16:9',
    'Half-open dark wooden lattice doors of a Qing dynasty Huai-an courtroom hall looking out onto a freezing snow-swept courtyard at dusk, completely plain bare grey plaster and dark timber interior walls (STRICTLY NO wall scrolls, NO plaques, NO banners, NO characters anywhere), a single flickering tallow candle, an unrolled blank paper scroll, and a coiled hemp rope lying on the wooden magistrate table in dramatic icy-blue and warm-amber shadow',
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
  const calmName = `sy_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`sy_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 SHANYANG ART ASSETS READY!');
