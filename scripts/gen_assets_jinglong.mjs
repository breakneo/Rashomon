/**
 * 易鼎秘档《景龙毒饼案》专属盛唐盛夏大明宫写实古风美术批量生成脚本（统一 jl_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：唐景龙四年六月壬午（公元 710 年盛夏）长安大明宫神龙殿，烈日暖金尘光，严禁雪景/冬夜与宋明清官服
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、唐装、光影与背景一致
 * - 原始图落盘 art/raw2/jl_*.jpg，自动用 macOS sips 规范压缩至 public/art/jl_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Tang dynasty Chang\'an Daming Palace Shenlong Hall (710 CE) during a scorching humid June summer afternoon, warm golden-amber sunlight slanting through carved red lattice palace doors, rich vermilion pillars and shadowed dark timber palace interior background with fine golden summer dust motes and subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic early-to-high Tang dynasty historical court attire (round-collar Tang official yuanling pao robes with black soft-ribbon Tang futou cap for men, or Tang high-waisted silk ruqun robes with floral hairpins for noblewomen; STRICTLY NO Song long stiff winged hats, NO Ming/Qing hats, NO square chest rank badges, NO snow, NO winter fur). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Tang dynasty Chang\'an Daming Palace (710 CE) during a blistering June summer afternoon, warm golden-amber sunbeams, shimmering dry summer heat haze, monumental Tang dynasty vermilion-pillared palace halls with sweeping dark grey-green glazed eaves and white marble terraced balustrades, authentic Tang ceramic bowls, silk scrolls, and wooden tallies (STRICTLY NO Ming/Qing palace architecture, NO snow, NO winter weather, NO modern objects). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques or banners, NO watermarks, NO borders.';

const CHARS = {
  yangjun:
    'A 39-year-old Tang dynasty imperial banquet official man (Yang Jun, Vice Minister of Imperial Banquets & Kitchen Steward), smooth slightly plump calculating face, darting uneasy eyes, neat short trimmed mustache and chin tuft, wearing an authentic Tang dynasty black gauze soft-ribbon futou cap and a refined muted teal-green round-collar Tang silk official robe (yuanling pao) with leather-and-bronze waist belt, ingratiating yet inwardly anxious demeanor',
  zongjinqing:
    'A 47-year-old Tang dynasty haughty senior court official man (Zong Jinqing, Chief Minister\'s brother and powerful court faction confidant), sharp angular aristocratic face, cold imperious narrowed eyes, well-groomed dark beard and mustache, wearing an authentic Tang dynasty stiffened black silk soft-tie futou official cap and an opulent deep crimson-purple round-collar Tang silk official robe (yuanling pao) with gold-inlaid jade waist belt, intimidating ruthless bearing',
  xutaiyi:
    'A 58-year-old Tang dynasty veteran Chief Imperial Physician man (Physician Xu of the Imperial Medical Office), weathered gentle lined face, deeply troubled conscientious eyes, silver-streaked trimmed beard and eyebrows, wearing an authentic Tang dynasty plain dark black cloth soft-ribbon futou cap and a modest worn slate-indigo round-collar Tang physician robe with a small woven silk herb pouch cord at the collar, weary burdened demeanor',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Tang cap, beard, Tang robe, warm golden June summer palace lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Tang cap, beard, Tang robe, warm golden June summer palace lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of hot nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Tang cap, beard, Tang robe, warm golden June summer palace lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in sweat, emotionally shattered.',
};

const RELATED = {
  jl_rel_zhongzong:
    'A 55-year-old Tang dynasty Emperor man (Emperor Zhongzong Li Xian), regal yet slightly weary pale face, heavy-lidded mild troubled eyes, graying neatly trimmed imperial mustache and beard, wearing an authentic Tang dynasty imperial yellow-gold round-collar silk dragon-medallion robe (tuolong yuanling pao) and a black gauze Tang imperial futou crown cap with subtle gold ornament, bathed in warm golden afternoon light inside Shenlong Hall, solemn tragic majesty',
  jl_rel_weihou:
    'A 46-year-old Tang dynasty Empress woman (Empress Wei), striking ambitious sharp-featured noble face, cold calculating regal eyes, elaborate Tang dynasty high coiffure adorned with gold phoenix hairpins and jade ornaments, wearing an opulent deep crimson and gold embroidered Tang dynasty wide-sleeved silk palace robe with sheer golden silk shawl (pibo), standing beneath shadowed vermilion palace beams in warm June sunlight, imperious dangerous aura',
  jl_rel_anle:
    'A 25-year-old Tang dynasty Imperial Princess woman (Princess Anle), pampered captivating youthful face, haughty wilful arched eyebrows, ornate Tang dynasty twin-loop high chignon with gilded floral hairpins and delicate Tang forehead floral makeup (huadian), wearing a lavish coral-red and peacock-gold embroidered Tang dynasty high-waisted silk ruqun gown with flowing gauze shawl, bathed in rich warm summer palace glow, willful ambitious presence',
  jl_rel_lilongji:
    'A 25-year-old Tang dynasty resolute young Imperial Prince man (Prince of Linzi, Li Longji), handsome sharp-eyed heroic face, calm piercing determined gaze, light youthful mustache, wearing an authentic Tang dynasty black gauze soft-ribbon futou cap and a dark deep-indigo and bronze-trimmed round-collar Tang noble robe with jade belt, standing in warm dusty golden afternoon courtyard light with quiet formidable resolve',
};

const SCENES = {
  jl_cover: [
    '16:9',
    'Monumental Tang dynasty Chang\'an Daming Palace Shenlong Hall rising on the right side on multi-tiered white marble terraces with towering vermilion pillars and sweeping dark-green glazed eaves glowing under a blazing hazy June summer sun, vast sun-baked flagstone palace plaza with shimmering warm golden dust haze and dramatic long shadows occupying the left side for cinematic poster negative space, solemn ominous Tang court mystery atmosphere, NO snow, NO rain, NO night',
  ],
  jl_open_1: [
    '16:9',
    'Wide cinematic establishing shot of Tang dynasty Chang\'an Daming Palace complex under a blistering June summer sky, grand vermilion timber halls and soaring glazed roofs shimmering in golden heat haze, silent sun-drenched marble courtyards casting sharp afternoon shadows',
  ],
  jl_open_2: [
    '16:9',
    'Dramatic cinematic interior shot of Tang dynasty Shenlong Hall in warm slanting June afternoon sunbeams, a richly carved lacquer low imperial dining table beside a silken dragon-canopied couch, a delicate Tang white-celadon porcelain soup bowl overturned on the table with spilled broth and broken dough noodles glistening in a shaft of golden dusty light, heavy silence',
  ],
  jl_open_3: [
    '16:9',
    'Wide cinematic shot of towering vermilion wooden doors of Tang dynasty Daming Palace hall slamming shut in scorching golden afternoon light as rows of Tang dynasty imperial guards in gleaming lamellar armor and tall halberds march across the sunlit marble courtyard outside, dust rising around their boots, tense palace coup atmosphere',
  ],
  jl_slot_0: [
    '1:1',
    'Authentic Tang dynasty imperial palace kitchen (Shangshiju) on a bright hot June morning, brick cooking stoves with rising pale steam, copper ladles, fresh wheat dough cakes and celadon bowls on a dark wooden prep table, a lone slender silver testing needle resting beside a dark ceramic spice jar in warm golden morning sunbeams',
  ],
  jl_slot_1: [
    '1:1',
    'Opulent Tang dynasty Shenlong Hall imperial chamber at scorching midday, shafts of blinding golden June sunlight cutting through high red wooden lattice screens onto a carved rosewood dais, silk floor cushions, an overturned white Tang porcelain soup bowl and scattered bronze tableware in ominous stillness',
  ],
  jl_slot_2: [
    '1:1',
    'Dimly lit hushed western side chamber (West Warm Hall) of a Tang dynasty palace on a stifling hot summer afternoon, translucent amber silk curtains glowing with outside sunlight, a wooden medicine chest with dried herbs, porcelain mortar, rolled blank silk medical scrolls and an extinguished bronze incense burner on a low desk',
  ],
  jl_slot_3: [
    '1:1',
    'Long monumental covered vermilion colonnade of Tang dynasty Hanyuan Hall in glaring late-afternoon June heat, massive red pillars casting rhythmic diagonal shadows across pale stone flagstones, silhouettes of armored Tang guards barring the far palace archway in swirling warm dust',
  ],
  jl_ev_ledger: [
    '1:1',
    'Detailed overhead close-up on a dark Tang dynasty lacquered wooden table bathed in warm golden afternoon light: an open bound Tang stitched paper kitchen register (abstract faint ink strokes only, STRICTLY NO legible Chinese characters), a torn blank wooden tally tag, and a slender silver poison-testing needle whose tip is distinctly tarnished pitch-black resting beside a small celadon sauce dish',
  ],
  jl_ev_bowl: [
    '1:1',
    'Detailed overhead close-up on a dark Tang carved lacquer imperial table in warm summer sunbeams: a shattered fine Tang white Xing-ware porcelain soup bowl with spilled pale broth and torn wheat cake fragments alongside a crumpled oil-paper medicine packet spilling dark grayish-brown aconite root powder and a faint blurred red cinnabar wax smudge, STRICTLY NO legible text or characters',
  ],
  jl_ev_order: [
    '1:1',
    'Detailed overhead close-up on a dark Tang red-lacquer desk under slanting golden afternoon sunlight: a tightly folded pale yellow silk palace secret dispatch sealed with cracked crimson wax (abstract unreadable ink traces only, NO legible words) resting beside a pair of cast bronze Tang dynasty fish-shaped military tally halves (yufu) and a silk crimson cord',
  ],
  jl_end_truth: [
    '16:9',
    'Majestic cinematic wide shot of Chang\'an Daming Palace grand marble plaza bathed in blazing golden late-afternoon summer sunlight after a storm of dust clears, an upright Tang historian in dark slate-green round-collar robe standing tall on the white stone steps holding a freshly tied silk history scroll while imperial banners flutter brightly in warm clear gold light, triumphant historical justice',
  ],
  jl_end_curved: [
    '16:9',
    'Opulent yet stiflingly silent interior of Tang dynasty Shenlong Hall bathed in blinding hazy June afternoon glare, an ornate rolled official silk scroll resting neatly atop a gilded lacquer desk beside a bronze censer sending thin grey smoke into golden dust rays while heavy vermilion palace doors stand closed behind, cold ironic calm',
  ],
  jl_end_scapegoat: [
    '16:9',
    'Harsh sun-baked courtyard outside Tang dynasty palace prison wall in scorching June dust haze, a solitary bound kitchen official in rumpled pale green Tang robe led away by two armored Tang guards through swirling yellow dust while the towering gilded roofs of Daming Palace gleam untouched in the background, bleak desaturated ochre-gold tone',
  ],
  jl_end_sealed: [
    '16:9',
    'Dim stifling Tang dynasty imperial archive chamber inside the palace library, tall dark timber shelves lined with hemp-tied silk scroll bundles gathering dust, a narrow beam of burning late-afternoon amber sunlight illuminating floating dust motes over a locked iron-bound red lacquer archive box',
  ],
  jl_end_partial: [
    '16:9',
    'Half-open monumental vermilion lattice doors of Tang dynasty Shenlong Hall looking out onto a blinding hazy June summer palace courtyard, completely plain bare dark timber and plaster interior walls (STRICTLY NO wall scrolls, NO hanging banners, NO plaques, NO characters anywhere), scattered unrolled blank silk scrolls on a low Tang desk inside, stark contrast of scorching golden light and deep shadow, melancholic unresolved mood',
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
  const calmName = `jl_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`jl_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 JINGLONG ART ASSETS READY!');
