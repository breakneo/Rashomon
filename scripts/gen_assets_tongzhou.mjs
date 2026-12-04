/**
 * 《同州留狱辨奴案》专属北宋关中州衙暮春细雨写实古风美术批量生成脚本（统一 tongzhou_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：北宋淳化年间暮春（公元 992 年），陕西同州观察使衙门春雨连绵，严守北宋官服圆领袍与长翅展脚幞头形制
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、宋服、春雨青灰暖烛光影与背景一致
 * - 原始图落盘 art/raw2/tongzhou_*.jpg，自动用 macOS sips 规范压缩至 public/art/tongzhou_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Northern Song dynasty (992 CE, Chunhua era) Tongzhou prefectural yamen wooden hall in Shaanxi during a soft continuous late-spring rain, cool moist celadon-grey rainy window light contrasted with warm amber flickering beeswax candlelight on one side of the face, dark damp lacquered Song timber columns and shadowed wooden lattice screen background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered with comfortable headroom, 3/4 turned body looking toward camera, realistic skin texture, authentic Northern Song dynasty historical clothing (NO Ming/Qing official hats, NO square chest rank badges buzi, NO Manchu queues, NO Han dynasty caps). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Northern Song dynasty (992 CE, Chunhua era) Tongzhou prefectural yamen and Guanzhong town in Shaanxi during a gentle continuous late-spring drizzle, moist cool slate-blue and celadon-grey rainy atmosphere contrasted with warm glowing amber beeswax candles and oil paper lanterns, authentic Northern Song timber bracket architecture (dougong) with dark wet grey roof tiles, wet bluestone courtyards, willow branches in spring rain, hemp paper scrolls and wooden yamen furniture (NO Ming/Qing palaces, NO Forbidden City golden roofs, NO snow, NO modern objects). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO plaques with words, NO hanging banners with writing, NO watermarks, NO borders.';

const CHARS = {
  fumin:
    'A 48-year-old Northern Song dynasty wealthy Shaanxi rural gentry householder man currently held as a prisoner suspect, weary haggard honest face with faint tired lines under anxious worried eyes, trimmed dark mustache and short beard, wearing a slightly damp wrinkled muted slate-brown and dark-indigo Song dynasty silk scholar-gentry robe (lanshan) with soft black silk Song scholar headwrap (fujin), subtle pallor and hunched cautious posture of a man beaten in jail',
  lushi:
    'A 52-year-old Northern Song dynasty Prefectural Judicial Recorder official man (Lushi Canjun), lean sharp-featured aristocratic face, cold arrogant calculating eyes, thin neatly trimmed dark graying goatee and mustache, wearing an authentic Northern Song dynasty dark celadon-green round-collar wide-sleeved official silk robe (qingse gongfu) with dark leather official girdle belt and authentic Northern Song black lacquered long straight-winged futou official hat (zhanjiao futou, medium-length horizontal straight wings fitting cleanly inside frame), stern fox-like official composure',
  nufu:
    'A 54-year-old Northern Song dynasty impoverished Shaanxi peasant father man, weathered sun-lined face with deep furrows, timid hesitant evasive eyes, sparse graying stubble beard, wearing a rain-dampened coarse patched ash-grey and earthy brown hemp Song peasant short tunic (duanhe) over worn inner shirt and a simple twisted dark cloth head-kerchief (baotoujin), humble anxious rustic bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, hat or headwrap, beard, clothing, rainy candlelight lighting, background, and framing unchanged. ONLY change the facial expression: brows knitted tightly, lips pressed firm and tense, chin slightly drawn back, guarded defensive suspicious eyes looking at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, hat or headwrap, beard, clothing, rainy candlelight lighting, background, and framing unchanged. ONLY change the facial expression: fine beads of cold nervous sweat glistening on forehead and temples, startled wide eyes glancing slightly aside, tense slightly parted mouth, visibly rattled and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, hat or headwrap, beard, clothing, rainy candlelight lighting, background, and framing unchanged. ONLY change the facial expression: natural slightly pale human skin tone (NEVER grey, NEVER zombie-like), eyebrows raised in deep anguish and tearful collapse, moist glistening eyes, trembling parted mouth in defeat, emotionally broken.',
};

const RELATED = {
  tongzhou_rel_zhizhou:
    'A 52-year-old Northern Song dynasty Prefectural Governor man (Tongzhou Zhizhou), dignified solemn weathered face, authoritative yet fair observant eyes, full neatly trimmed dark beard, wearing an authentic Northern Song dynasty deep crimson-red round-collar wide-sleeved official silk robe (feise gongfu) with carved dark belt and authentic Northern Song black lacquered long straight-winged futou official hat (zhanjiao futou fitting cleanly inside frame)',
  tongzhou_rel_nunu:
    'A 19-year-old Northern Song dynasty young maidservant woman (escaped household maid), gentle oval face with quiet relieved yet timid dark eyes, modest dark hair coiled neatly in a simple low Song bun tied with a plain indigo cloth ribbon (NO ornate hairpins), wearing a clean modest pale celadon-green and muted slate-blue Northern Song narrow-sleeved wrap jacket (beizi) over plain cotton inner dress, soft rainy window light',
  tongzhou_rel_yayi:
    'A 55-year-old Northern Song dynasty trusted veteran yamen runner man (secret investigator bailiff), keen weathered sharp eyes, wind-tanned face with graying short stubble, wearing a rain-dampened dark-indigo cloth Song yamen runner tunic tied with a coarse hemp waist sash and a soft black cloth runner cap (ruanjiao futou), edge of a woven bamboo rain cloak resting on his shoulders',
  tongzhou_rel_shuli:
    'A 44-year-old Northern Song dynasty conscientious prefectural prison clerk man (yamen scribe), narrow thoughtful cautious face, downcast watchful eyes, thin mustache, wearing a subdued dark-slate-blue Northern Song clerk round-collar cloth robe and simple black soft-winged clerk cap (ruanjiao futou), warm candlelight illuminating one cheek',
};

const SCENES = {
  tongzhou_cover: [
    '16:9',
    'Atmospheric Northern Song dynasty Tongzhou prefectural yamen grand timber hall and rain-slicked bluestone courtyard in Shaanxi during a quiet late-spring drizzle at dusk, dark sweeping Song wooden eaves with dougong brackets and warm glowing amber paper lanterns positioned on the right side, wide misty rain-rippled bluestone courtyard with delicate willow branches and falling spring rain occupying the left side for clean poster negative space, refined melancholic historical mystery mood',
  ],
  tongzhou_open_1: [
    '16:9',
    'Wide cinematic establishing shot of Northern Song dynasty Tongzhou walled prefectural town and yamen roofs in Shaanxi under a soft misty late-spring rain, silver-grey rain streaks falling across dark wet grey roof tiles, distant misty Luo River winding beyond green spring willow trees, warm amber lanterns glowing faintly beneath the dark timber yamen gateway',
  ],
  tongzhou_open_2: [
    '16:9',
    'Wide cinematic interior shot inside the dimly lit Northern Song Tongzhou prefectural yamen hall on a rainy evening, tall dark timber columns and rain-misted wooden lattice windows, an upright Song judicial official in dark green round-collar robe and straight-winged futou hat standing calmly beside a tall stack of hemp-paper case scrolls on a wooden desk illuminated by flickering warm beeswax candles while a hostile colleague gestures sharply in the foreground shadow',
  ],
  tongzhou_open_3: [
    '16:9',
    'Dramatic moody wide shot of a rain-swept Northern Song yamen inner study (qianting) at night, ten warm beeswax candles flickering softly in bronze holders along a long dark wooden judicial desk holding rolled hemp-paper case dossiers, heavy rain streaking down open wooden lattice doors onto a wet bluestone courtyard outside, serene resolute detective atmosphere',
  ],
  tongzhou_slot_0: [
    '1:1',
    'Rainy late-spring twilight courtyard of a prosperous Northern Song dynasty Shaanxi gentry merchant house in Tongzhou, wet dark grey roof tiles, carved timber veranda, warm oil lamp glowing behind a lattice window while a half-open wooden side gate leads into a misty rain-dampened alley',
  ],
  tongzhou_slot_1: [
    '1:1',
    'Somber dimly lit interior of a Northern Song dynasty prefectural jail interrogation chamber in Tongzhou, damp dark brick walls, heavy wooden jail bars casting long shadows, a worn timber interrogation bench and wooden bamboo interrogation staves resting in the corner beside a single flickering tallow lantern, oppressive tense mood (NO gore, NO blood splatter)',
  ],
  tongzhou_slot_2: [
    '1:1',
    'Long covered wooden corridor of the Northern Song Tongzhou Surveillance Commissioner yamen during steady spring rain, glistening wet bluestone steps, hanging oiled-paper lanterns swaying gently in damp spring breeze, shadows of two officials in long-winged Song futou hats standing in tense confrontation along the timber colonnade',
  ],
  tongzhou_slot_3: [
    '1:1',
    'Intimate quiet Northern Song dynasty yamen inner reception hall (qianting) on a rainy spring evening, a tall translucent pale raw-silk bamboo-framed folding screen curtain standing across the middle of the room; a young woman stands BEHIND the translucent silk screen backlit by warm beeswax candles so ONLY her soft ghostly silhouette is visible THROUGH the fabric screen (nobody standing in front of the screen), an open wooden Song table in the foreground with a traditional bronze beeswax candlestick and ceramic teacup (STRICTLY NO glass kerosene lamps, NO modern lanterns), rain falling outside dark wooden lattice windows',
  ],
  tongzhou_ev_debt: [
    '1:1',
    'Detailed overhead close-up on a dark Northern Song wooden desk lit by warm beeswax candlelight and cool rainy daylight: two aged folded yellowish hemp-paper Song dynasty folded letters and rough trial notes tied with thin hemp string beside a dark ceramic inkwell, brass weight, and wooden abacus beads, abstract unreadable faint ink brush smudges only, STRICTLY NO legible Chinese characters, NO readable text',
  ],
  tongzhou_ev_torture: [
    '1:1',
    'Detailed overhead close-up on a dark wooden Northern Song judicial desk: an open thread-bound damp yellowish hemp-paper medical inspection ledger resting beside a folded narrow strip of unsealed coarse paper and a worn smooth bamboo tally rod, soft amber candlelight catching water stains on the paper edge, abstract unreadable ink marks only, STRICTLY NO legible Chinese characters, NO red stamps with words',
  ],
  tongzhou_ev_ferry: [
    '1:1',
    'Detailed overhead close-up on a rain-misted dark Song wooden desk beside an open timber window overlooking a misty river ferry pier in spring rain: a weathered damp plain dark-indigo cloth-bound river ferry ledger book with completely blank unadorned cloth cover (NO white title label strip), resting beside a split wooden official courier tally slip and an aged beeswax candle in a dark ceramic saucer (STRICTLY NO glass kerosene lanterns, NO metal hurricane lamps), warm candlelight glow, abstract unreadable ink smudges only, STRICTLY NO legible Chinese characters, NO text',
  ],
  tongzhou_end_truth: [
    '16:9',
    'Cinematic wide shot of the Northern Song Tongzhou prefectural yamen courtyard right after a spring rain shower at bright clear morning, glistening wet bluestone paving reflecting golden-celadon clearing sky and fresh green willow leaves, heavy wooden prisoner cangue shackles lying opened and discarded peacefully on the rain-washed stone steps while warm morning light pours into the open timber hall, uplifting dignified historical justice',
  ],
  tongzhou_end_scapegoat: [
    '16:9',
    'Overcast muted grey-blue wide shot outside the closed dark timber gates of the Northern Song Tongzhou yamen in lingering light spring drizzle, an exhausted middle-aged gentry man in wrinkled slate-brown Song robe walking slowly away with bowed shoulders down the wet empty bluestone street while the imposing wet grey yamen eaves loom unmoved behind him',
  ],
  tongzhou_end_curved: [
    '16:9',
    'Cold oppressive wide shot of the dark rain-lashed Northern Song Tongzhou jail courtyard at heavy twilight, thick dark timber prison bars and heavy iron chains hanging near wet stone steps under pouring slate-grey spring rain, a single lonely oiled-paper lantern casting a weak dying amber reflection on dark puddles, bleak tragic atmosphere',
  ],
  tongzhou_end_sealed: [
    '16:9',
    'Dim misty interior of a Northern Song prefectural yamen archive room during continuous spring rain, tall dark wooden shelves stacked with hemp-paper scroll bundles tied with faded twine, a newly tied thick dossier left resting alone on a dark wooden table beside burned-down wax candle stubs while cool blue rain streaks down the lattice window',
  ],
  tongzhou_end_partial: [
    '16:9',
    'Half-open dark wooden lattice doors of a Northern Song Tongzhou yamen study looking out onto a misty blue-grey spring rain courtyard with wet green willow leaves, completely plain bare dark wooden and grey plaster interior wall on the left (STRICTLY NO hanging scrolls, NO plaques, NO banners, NO text anywhere), scattered blank hemp-paper sheets and a single flickering beeswax candle on a dark timber desk, unresolved melancholic spring rain mood',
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
  const calmName = `tongzhou_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`tongzhou_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 TONGZHOU ART ASSETS READY!');
