/**
 * 卷宗柒《风波亭狱案》专属写实古风美术批量生成脚本（统一 c7_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 使用 Gemini Image API（优先 gemini-3.1-flash-image-preview，失败回退 gemini-2.5-flash-image）
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、官服、背景一致
 * - 原始图落盘 art/raw2/c7_*.jpg，自动用 macOS sips 规范压缩至 public/art/c7_*.jpg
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
const MODELS = ['gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'];

const PORTRAIT_STYLE =
  'Cinematic historical drama film still, photorealistic portrait photography, Southern Song dynasty (1141 CE) Lin-an Dali Temple courtroom at winter night, warm flickering candle key light, cold slate-blue winter sleet rim light, deep dark warm-brown wood and shadow background with soft vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Song dynasty historical costume. STRICTLY NO text, NO Chinese characters, NO calligraphy, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Southern Song dynasty (1141 CE) Lin-an imperial prison and courtroom, freezing winter rain and snow at night, dramatic chiaroscuro warm candle lantern light contrasting with cold blue winter shadows, rich film grain and historical architectural detail. STRICTLY NO text, NO Chinese characters, NO watermarks, NO borders.';

const CHARS = {
  wangjun:
    'A 38-year-old Southern Song dynasty low-ranking military deputy general man, rugged weathered face, narrow shifty eyes, short patchy stubble, wearing worn dark iron-grey Song lamellar shoulder armor under a coarse dark crimson military tunic and cloth headwrap, sly yet anxious demeanor',
  moqi:
    'A 54-year-old Southern Song dynasty Censor-in-Chief and harsh courtroom inquisitor man, gaunt severe face, sharp cold narrow eyes, thin neatly groomed graying beard and mustache, wearing a black Song dynasty long-winged futou official hat (zhǎnjiǎo fútóu) and deep dark-green/slate round-collar Song official robe with white inner collar, cold calculating expression',
  zhou:
    'A 42-year-old Southern Song dynasty Chief Justice of the Dali Temple scholar-official man, dignified refined face, thoughtful weary eyes, neat short dark beard, wearing a black Song dynasty long-winged futou official hat and dark crimson-brown round-collar Song official robe with jade belt, restrained righteous yet burdened bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, hat, clothing, lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard, hat, clothing, lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, beard, hat, clothing, lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  c7_rel_yuefei:
    'A 39-year-old Southern Song dynasty heroic military general man (Yue Fei) in prison, noble resolute square face, thick dark brows, short neat beard, dignified sorrowful gaze, wearing a simple worn dark-grey coarse linen prison robe draped over broad shoulders with faint candlelit prison bars behind him, deeply moving tragic dignity',
  c7_rel_qinhui:
    'A 52-year-old Southern Song dynasty Grand Chancellor man (Qin Hui), pale thin scheming face, sly drooping eyelids, long slender graying goatee, wearing tall black Song dynasty official futou hat and opulent dark purple silk Song chancellor robe with gold-embroidered belt, candlelit private study shadows',
  c7_rel_gaozong:
    'A 35-year-old Southern Song dynasty Emperor man (Emperor Gaozong), refined aristocratic face, guarded unreadable eyes, neat royal beard, wearing Song imperial dark-gold dragon robe and imperial black winged crown (futou), seated half in shadow behind warm palace screen light',
  c7_rel_hanshizhong:
    'A 53-year-old Southern Song dynasty veteran general man (Han Shizhong), fierce weathered face with battle scars and thick grizzled beard, burning righteous anger in his eyes, wearing dark bronze-trimmed Song general cloak over armor in cold winter wind',
};

const SCENES = {
  c7_cover: [
    '16:9',
    'Southern Song dynasty Lin-an Dali Temple Fengbo Pavilion on a freezing winter night of sleet and snow, heavy upturned eaves dark timber pavilion on the right side glowing faintly with eerie warm amber jail lanterns behind wooden lattice windows, vast dark cold snow-swept courtyard space on the left for movie poster composition, ominous tragic mood',
  ],
  c7_open_1: [
    '16:9',
    'High aerial cinematic wide shot of Southern Song dynasty Lin-an city at freezing winter night, wet dark tiled roofs dusted with sleet and snow, distant misty West Lake and lantern-lit Dali Temple prison complex standing grimly in the rain',
  ],
  c7_open_2: [
    '16:9',
    'Interior of Southern Song Dali Temple stone jail corridor at night, flickering iron oil lamps casting long shadows across heavy wooden cell bars, iron shackles hanging on damp stone wall, cold winter mist drifting in',
  ],
  c7_open_3: [
    '16:9',
    'Close-up cinematic still life on a Song dynasty wooden judicial desk at midnight, an open blank case docket scroll, a wet ink brush resting on an inkstone, a carved cinnabar official seal, and a tiny folded secret paper slip sealed with red wax beside a trembling candle',
  ],
  c7_slot_0: [
    '1:1',
    'Southern Song military camp tent in Ezhou at dusk, heavy canvas flap blowing in cold wind, oil lamp illuminating a wooden desk with military dispatches and bronze armor rack',
  ],
  c7_slot_1: [
    '1:1',
    'Interior of Southern Song Dali Temple main courtroom hall, tall red timber pillars, wooden judicial bench with tall candle stands, solemn cold atmosphere',
  ],
  c7_slot_2: [
    '1:1',
    'Dark grim Southern Song prison interrogation room inside Fengbo Pavilion, dim brazier embers, iron chains and wooden torture rack silhouettes in deep shadow, heavy oppressive mood',
  ],
  c7_slot_3: [
    '1:1',
    'Snowy wooden walkway leading to Fengbo Pavilion cell door at midnight, a solitary lantern swaying in freezing wind, a dark cloaked messenger stepping into shadow',
  ],
  c7_ev_draft: [
    '1:1',
    'Detailed close-up overhead shot of an aged Southern Song paper accusation draft scroll on dark wood desk, red vermilion brush correction strokes and marginal marks (abstract unreadable ink strokes, no legible letters), beside a wooden military post tally token and a small ingot of silver under warm candlelight',
  ],
  c7_ev_torture: [
    '1:1',
    'Detailed close-up of an open Southern Song prison ledger book with dried dark crimson smudges on the edge, torn charred paper corner of an official memo, and a yellow silk imperial dispatch roll tied with silk cord resting on dark courtroom desk under candlelight, no legible text',
  ],
  c7_ev_slip: [
    '1:1',
    'Detailed close-up of a small narrow folded rice-paper secret note with broken vermilion imperial wax seal impression, beside a folded court diary booklet and flickering brass oil lamp on a dark lacquered desk, no legible text',
  ],
  c7_end_truth: [
    '16:9',
    'Dawn light breaking through tall palace archive windows after winter snow, a Song dynasty historian reverently sealing a finished case scroll inside a dark sandalwood box on a desk, golden morning sunbeam cutting through dust motes, solemn vindication',
  ],
  c7_end_curved: [
    '16:9',
    'Lavish Song dynasty grand chancellor courtyard on New Year Eve morning, red festive silk lanterns and faint incense smoke rising over snowy eaves while dark storm clouds linger above, ironic cold splendor',
  ],
  c7_end_scapegoat: [
    '16:9',
    'Bleak freezing winter morning outside Lin-an city wall, a lone bound minor officer escorted away into cold fog by two guards while towering dark ministerial walls stand untouched in the background, desaturated cold blue tone',
  ],
  c7_end_sealed: [
    '16:9',
    'Dim dusty archive cabinet in an empty judicial hall, thick stacks of hemp-tied case scrolls locked away, a burnt-out candle with a thin wisp of pale smoke curling upward in cold blue moonlight',
  ],
  c7_end_partial: [
    '16:9',
    'Half-open wooden lattice door of Fengbo Pavilion at freezing blue dawn, snow blowing across a stone threshold where a single torn case page lies half-buried in wet snow, melancholic unfinished mood',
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
          const txt = (await resp.text()).slice(0, 200);
          lastErr = `${model} HTTP ${resp.status}: ${txt}`;
          if (resp.status === 429) await new Promise((r) => setTimeout(r, 12000 * attempt));
          else if (resp.status === 400 && txt.includes('imageConfig')) {
            // 若部分模型不支持 imageConfig，降级去掉 imageConfig 重试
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
  const calmName = `c7_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`c7_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 CASE-7 ART ASSETS READY!');
