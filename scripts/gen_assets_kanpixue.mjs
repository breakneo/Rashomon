/**
 * 稗官公案《勘皮靴单证二郎神》专属北宋宣和盛夏汴京写实古风美术批量生成脚本（统一 kpx_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：北宋宣和三年六月（公元 1121 年盛夏）东京开封府、杨府后园、清源妙道二郎神庙与城南市井，
 *   暖金酷暑尘光，严守北宋服制（交领宽袖/宋制褙子/展脚或软脚幞头/宋制道冠），严禁雪景、清代辫子与明清方形补子
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、宋装、光影与背景一致
 * - 原始图落盘 art/raw2/kpx_*.jpg，自动用 macOS sips 规范压缩至 public/art/kpx_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Northern Song dynasty Bianjing (Kaifeng, 1121 CE) during a scorching humid June summer afternoon, warm golden-amber sunlight slanting through carved Song wooden lattice doors inside Kaifeng Prefecture Hall, muted dark timber pillars and plaster courtroom interior background with fine golden summer dust motes and subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Northern Song dynasty attire (Song cloth headwraps, Song Taoist crown, Song round-collar robes, or Song beizi jacket and pleated skirt; STRICTLY NO Ming/Qing square chest rank badges, NO Qing braided queues or Manchu hats, NO snow, NO winter fur). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Northern Song dynasty Bianjing (Kaifeng, 1121 CE) during a blistering June summer, warm golden-amber sunbeams and dusty humid heat haze, authentic Song dynasty timber architecture with sweeping grey-tiled curved roofs, carved wooden dougong brackets, bluestone courtyards, Song ceramic censers and street wooden stalls (STRICTLY NO Ming/Qing imperial yellow roofs, NO Qing queues, NO snow, NO winter weather, NO modern objects). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques, NO shop signs with letters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  rangu:
    'A 34-year-old Northern Song dynasty Bianjing street secondhand-goods peddler man (Ran Gui), lean weathered shrewd face, quick darting streetwise eyes, sparse trimmed mustache, wearing an authentic Northern Song dark grey-brown cloth soft headwrap (ruanjiao futou wrap) and a worn indigo-grey coarse linen Song cross-collar short tunic (duanhe) with a woven cloth bundle strap across one shoulder, clever yet uneasy demeanor',
  sunshentong:
    'A 43-year-old Northern Song dynasty Erlang Temple priest-official man (Sun Shentong), pale smooth handsome-yet-calculating face, sly sanctimonious narrowed eyes, neat long dark beard and mustache, wearing an authentic Northern Song black lacquered wooden Taoist crown (daoguan) pinned with a bone hairpin and a rich dark indigo-purple Song wide-sleeved ceremonial temple robe with subtle cloud-pattern silk trim, pompous deceitful bearing',
  zhangpo:
    'A 52-year-old Northern Song dynasty senior noble-household maidservant woman (Auntie Zhang), lined sharp-featured experienced face, anxious guarded eyes, graying hair tied neatly in a low Song bun with a plain silver hairpin, wearing an authentic Northern Song dark slate-teal long open-front silk-cotton jacket (Song beizi) over an earth-brown inner robe with a small embroidered cloth sewing-pouch cord at her waist, worldly yet deeply nervous demeanor',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, headwear, beard if any, Song attire, warm golden June summer courtroom lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, headwear, beard if any, Song attire, warm golden June summer courtroom lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of hot nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, headwear, beard if any, Song attire, warm golden June summer courtroom lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in sweat, emotionally shattered.',
};

const RELATED = {
  kpx_rel_hanfuren:
    'A 28-year-old Northern Song dynasty aristocratic lady (Lady Han Yuqiao), refined gentle oval face, wistful trusting eyes, authentic Northern Song high chignon decorated with delicate pearl combs and white jade hairpins, wearing an elegant soft coral-rose sheer silk Song long open-front jacket (beizi) over an ivory silk camisole and pleated skirt, bathed in warm golden summer courtyard light, dignified melancholic grace',
  kpx_rel_yangjian:
    'A 56-year-old Northern Song dynasty powerful grand court eunuch nobleman (Grand Preceptor Yang Jian), clean-shaven hairless pale stern face (STRICTLY NO beard, NO mustache), cold imperious calculating eyes, wearing an authentic Northern Song black lacquered stiff long-winged official futou hat (Song zhijiao futou) and an opulent crimson silk round-collar Song court robe with gold-and-jade belt (STRICTLY NO square chest rank badge), intimidating aristocratic authority',
  kpx_rel_zhangxiejiang:
    'A 60-year-old Northern Song dynasty veteran master shoemaker man (Master Zhang of South City), kindly sun-tanned wrinkled face, honest steady eyes, graying short beard, wearing an authentic Northern Song plain dark cloth wrapped kerchief on his head and a faded dark indigo Song linen work shirt under a worn brown leather cobbler apron, humble diligent artisan bearing',
  kpx_rel_daoshi:
    'A 48-year-old Northern Song dynasty righteous exorcist Taoist priest man (Taoist Master Pan), lean sharp ascetic face, clear piercing resolute eyes, neat salt-and-pepper goatee and mustache, wearing an authentic Northern Song dark cloth Taoist lotus cap and an ochre-amber wide-sleeved Song Taoist robe (hechang) with black trim, holding the plain wooden hilt of a peachwood ritual sword near his chest, upright fearless bearing',
};

const SCENES = {
  kpx_cover: [
    '16:9',
    'Atmospheric Northern Song dynasty Bianjing (Kaifeng) courtyard of Erlang God Temple and mansion garden wall rising on the right side under a scorching hazy June summer sun, sweeping grey-tiled Song eaves and weathered vermilion wooden pillars glowing in warm amber heat dust, ONLY ONE SINGLE solitary discarded black leather left-foot Song boot (STRICTLY ONE boot ONLY, NOT a pair, NO second boot anywhere) resting alone on sunlit bluestone steps in the lower-right foreground while hazy warm golden courtyard dust and dramatic long shadows occupy the left side for cinematic poster negative space, NO text, NO plaques, NO snow',
  ],
  kpx_open_1: [
    '16:9',
    'Wide cinematic establishing shot of bustling Northern Song dynasty Bianjing (Kaifeng) street leading to the grand Erlang God Temple during a blazing June summer festival, thick curling incense smoke drifting from a bronze tripod censer in warm golden dust haze, Song silk-curtained sedan chair arriving before stone temple steps under clear amber heat sky, STRICTLY NO shop signs or plaques with letters',
  ],
  kpx_open_2: [
    '16:9',
    'Dramatic humid summer night interior courtyard of a wealthy Northern Song mansion garden in Bianjing, swirling pale pungent rosin-and-sulfur smoke billowing around moonlit stone pavilions and banana trees, a fleeing shadowy silhouette leaping away across dark flagstones leaving behind ONLY ONE SINGLE solitary black leather Song boot (STRICTLY ONE boot ONLY, NOT a pair, NO second boot toe behind it) beside an overturned bronze incense bowl and flickering oil saucer',
  ],
  kpx_open_3: [
    '16:9',
    'Cinematic wide shot inside Northern Song Kaifeng Prefecture courtroom hall on a stifling sunlit June afternoon, warm golden beams slanting across a dark timber magistrate desk where a single dusty black leather Song boot and a gleaming gold filigree hairpin rest beside unrolled blank paper dossiers, solemn realistic mystery atmosphere, STRICTLY NO wall calligraphy or inscribed plaques',
  ],
  kpx_slot_0: [
    '1:1',
    'Authentic Northern Song dynasty Erlang God Temple courtyard on a hot bright June morning, warm golden sunbeams piercing thick curling incense smoke above a weathered bronze tripod censer, carved stone railing and vermilion wooden temple colonnade, blank bamboo fortune sticks in a wooden tube resting on a side offering table, STRICTLY NO inscribed text or plaques',
  ],
  kpx_slot_1: [
    '1:1',
    'Secluded back garden wooden side gate of a grand Northern Song dynasty mansion in Bianjing on a sweltering dark summer night, heavy weathered dark timber double doors pushed slightly ajar with the wooden bar bolt pulled open on the inner face, one single warm glowing Song woven-bamboo oiled-paper lantern hanging under the timber eave (STRICTLY NO modern metal lantern, NO glass kerosene hurricane lamp, NO Western lamp), creeping tendrils of pale white rosin smoke drifting across damp moss flagstones and summer bamboo foliage',
  ],
  kpx_slot_2: [
    '1:1',
    'Dramatic midnight exorcism altar in a Northern Song mansion courtyard filled with dispersing white smoke and warm flickering tallow candle flames, a plain peachwood sword resting on a low timber altar table, and in the foreground on weathered grey stone steps a lone discarded black leather four-seam Song boot coated with reddish clay dust',
  ],
  kpx_slot_3: [
    '1:1',
    'Sun-drenched bustling Northern Song dynasty Bianjing South City market lane at midday in scorching June summer, open timber stalls under plain completely blank unprinted beige hemp awnings (STRICTLY NO hanging cloth banners, NO red flags, NO shop signs, NO plaques, NO lanterns with marks, NO Chinese characters anywhere), draped secondhand silk garments on wooden racks next to a traditional Song cobbler workshop displaying carved wooden shoe lasts and stitched black leather boots, warm dusty golden sunlight',
  ],
  kpx_ev_boot: [
    '1:1',
    'Detailed macro studio-style close-up on a dark Northern Song lacquered wooden magistrate table inside a dimly lit courtroom bathed in warm slanting golden sunlight: ONLY ONE SINGLE solitary left-foot Northern Song black soft-leather four-seam high-top boot (STRICTLY ONE boot ONLY, NOT a pair, NO second boot anywhere in frame) lying slightly tilted on its side so its weathered sole coated with reddish temple clay dust and pale yellow rosin-sulfur ash is visible, with a detached thick brown cork height-lifting insole resting right beside the boot opening on the dark table, plain dark wood background, STRICTLY NO legible text or letters',
  ],
  kpx_ev_book: [
    '1:1',
    'Detailed overhead close-up on a dark timber workbench in warm golden June sunlight: an open Song dynasty stitched bamboo-paper shoemaker measurement ledger (abstract faint vertical brush strokes and foot outline sketch ONLY, STRICTLY NO legible Chinese characters), resting beside a carved wooden shoe-measuring ruler, brass awl, and waxed hemp stitching thread',
  ],
  kpx_ev_hairpin: [
    '1:1',
    'Detailed top-down close-up on a dark Northern Song carved lacquer courtroom table inside an interior room bathed in warm slanting golden afternoon sunlight (filling the entire frame with rich dark wood grain, NO street outside, NO shop plaques): an exquisite Northern Song palace-style gold filigree hairpin and matching gold ring resting beside a folded yellowish mulberry-paper slip smudged at one corner with fine pale aloeswood incense ash, STRICTLY NO legible text or Chinese characters',
  ],
  kpx_end_truth: [
    '16:9',
    'Majestic cinematic wide shot of Northern Song Kaifeng Prefecture stone courtyard in clear blazing late-afternoon golden summer sunlight, an upright Song investigative officer in slate-indigo round-collar robe standing tall beside the magistrate steps holding a tied case scroll while warm amber light clears away dust over traditional Song grey-tiled roofs, triumphant realistic justice, STRICTLY NO inscribed plaques',
  ],
  kpx_end_curved: [
    '16:9',
    'Quiet opulent interior of a wealthy Northern Song mansion reception hall in hazy blistering June glare, a neatly sealed official dossier box resting beside a lavish silk gift tray on a carved rosewood desk while curling incense smoke drifts across closed lattice doors, ironic stifling calm, STRICTLY NO wall calligraphy or characters',
  ],
  kpx_end_scapegoat: [
    '16:9',
    'Harsh sun-baked dusty alley outside Northern Song Kaifeng prison walls in scorching June heat haze, a solitary bound humble street peddler in rumpled grey linen tunic led away by two Song yamen bailiffs while the grand distant roofs of the temple shimmer untouched in golden haze, bleak desaturated ochre tone',
  ],
  kpx_end_sealed: [
    '16:9',
    'Dim stifling Northern Song Kaifeng Prefecture evidence storeroom in late afternoon, a narrow shaft of burning amber summer sunlight cutting through floating dust onto a hemp-tied wooden archive chest holding a single dusty black leather boot sealed away on dark timber shelves, melancholic unresolved atmosphere',
  ],
  kpx_end_partial: [
    '16:9',
    'Half-open dark wooden lattice doors of Northern Song Kaifeng courtroom looking out onto a blinding hazy June courtyard, completely plain bare plaster and dark timber interior walls (STRICTLY NO wall scrolls, NO plaques, NO banners, NO characters anywhere), a lone black leather boot and unrolled blank paper scrolls lying on the wooden magistrate table in stark golden light and deep shadow',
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
  const calmName = `kpx_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`kpx_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 KANPIXUE ART ASSETS READY!');
