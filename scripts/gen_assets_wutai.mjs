/**
 * 朝堂大狱《乌台诗案》专属北宋元丰秋雨写实古风美术批量生成脚本（统一 wutai_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：北宋元丰二年八月至十二月（公元 1079 年）湖州太守衙与开封御史台乌台狱，
 *   江南秋雨与汴京寒雨，青冷雨雾与暖烛烛光对比；严守北宋官服展脚幞头、圆领袍与宋制花钗冠形制，
 *   严禁明清方形补子、清代辫子、旗头与现代物件；严格无文字无牌匾错字
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、宋装、光影与背景一致
 * - 原始图落盘 art/raw2/wutai_*.jpg，自动用 macOS sips 规范压缩至 public/art/wutai_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Northern Song dynasty Kaifeng Imperial Censorate (Yushitai, 1079 CE) during a cold dreary autumn rain night, cool slate-blue rain mist visible through dark carved Song wooden lattice doors behind, contrasted with warm amber flickering beeswax candlelight illuminating the face from the side, dark timber pillars and plain bare plaster courtroom wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Northern Song dynasty attire (Song black lacquered stiff horizontal long-winged official futou hat or Song cloth headwrap, plain solid-color Song round-collar official robes without any chest badge, Song jade-inlaid leather belt; STRICTLY NO Ming/Qing square chest rank badges, NO Qing braided queues or Manchu hats, NO Qing headdress, NO snow). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Northern Song dynasty (1079 CE) Jiangnan Huzhou Prefectural Yamen and Kaifeng Imperial Censorate (Yushitai) during cold slate-blue autumn rain, glistening wet bluestone courtyards, ancient gnarled dark cypress trees with dark crows perched on wet branches, sweeping grey-tiled curved Song timber eaves, warm glowing amber beeswax candles and Song oiled-paper lanterns contrasting against cold blue-grey rain streaks (STRICTLY NO Ming/Qing imperial yellow roofs, NO Qing queues, NO heavy snow, NO modern objects, NO glass hurricane lamps). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques, NO wall scrolls with characters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  liding:
    'A 52-year-old Northern Song dynasty Chief Censor court inquisitor man (Li Ding), lean sharp austere face, cold calculating narrowed eyes, neat graying goatee and trimmed mustache, wearing an authentic Northern Song black lacquered stiff horizontal long-winged official futou hat (zhijiao futou) and a deep plum-purple solid silk Northern Song round-collar official robe (yuanlingpao) with a plain jade-plaque leather belt (STRICTLY NO square chest rank badge), frosty imperious aristocratic bearing',
  shudan:
    'A 39-year-old Northern Song dynasty ambitious scholar-censor official man (Shu Dan), pale refined sharp-featured scholarly face, watchful calculating eyes with a hint of hidden tension, neat dark thin mustache and short beard, wearing an authentic Northern Song black lacquered stiff horizontal long-winged official futou hat (zhijiao futou) and a dark moss-green solid silk Northern Song round-collar official robe (yuanlingpao) with a plain black leather belt (STRICTLY NO square chest rank badge), articulate yet guarded demeanor',
  zhouli:
    'A 36-year-old Northern Song dynasty traveling censorate clerk man (Zhou Wenzuo), tired weathered modest face, cautious uneasy eyes, sparse short mustache, wearing an authentic Northern Song simple soft dark cloth clerk headwrap with short drooping ties (ruanjiao futou wrap, clearly NOT long stiff official wings) and a slightly damp worn dark slate-indigo coarse linen Northern Song round-collar clerk robe with a plain woven cloth sash (STRICTLY NO square chest rank badge), humble nervous low-ranking clerk bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Song hat/headwear, beard if any, Song attire, cold autumn rain and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Song hat/headwear, beard if any, Song attire, cold autumn rain and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Song hat/headwear, beard if any, Song attire, cold autumn rain and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  wutai_rel_shenzong:
    'A 32-year-old Northern Song dynasty Emperor (Emperor Shenzong Zhao Xu), dignified sharp imperial features, intense contemplative eyes, neat trimmed dark mustache and short imperial beard, wearing an authentic Northern Song black lacquered stiff long-winged imperial futou hat and a rich ochre-gold-and-crimson woven cloud-brocade Northern Song round-collar imperial robe (STRICTLY NO square chest rank badge, NO Qing dynasty hat), seated in warm palace candlelight with cool autumn rain behind dark lattice windows, solemn sovereign gravitas',
  wutai_rel_sushi:
    'A 43-year-old Northern Song dynasty renowned scholar-poet and prefect (Su Shi / Su Dongpo), open noble weathered intellectual face, clear steadfast melancholic eyes, natural scholarly beard and mustache, wearing an authentic Northern Song tall folded black silk scholar cap (Dongpo jin) and a rain-damp muted slate-blue plain Northern Song round-collar literati robe (STRICTLY NO square chest badge), calm unyielding scholarly dignity in dim candlelit rainy courtyard',
  wutai_rel_caotaihou:
    'A 64-year-old Northern Song dynasty Grand Empress Dowager (Empress Dowager Cao), noble frail yet resolute elderly face, compassionate piercing eyes, silver-streaked hair beneath an authentic Northern Song pearl-and-floral imperial crown headdress (Song huachaiguan, STRICTLY NO Qing Manchu qitou headdress), wearing a deep crimson-and-indigo wide-sleeved Northern Song ceremonial palace robe with delicate woven gold floral trim, bathed in warm palace candlelight, majestic maternal authority',
  wutai_rel_suzhe:
    'A 41-year-old Northern Song dynasty devoted scholar-official (Su Zhe), refined earnest worried face, resolute intelligent eyes, neat dark scholarly beard and mustache, wearing an authentic Northern Song black lacquered stiff horizontal long-winged official futou hat and a dark cyan-green solid silk Northern Song round-collar official robe (STRICTLY NO square chest rank badge), holding a single rolled soft cream-white mulberry paper memorial scroll tied with a thin cloth ribbon near his chest (STRICTLY soft rolled paper scroll ONLY, NO wooden bamboo slips, NO bamboo slats, NO text), deep fraternal concern',
};

const SCENES = {
  wutai_cover: [
    '16:9',
    'Atmospheric wide cinematic view of Northern Song Kaifeng Imperial Censorate (Yushitai / Crow Terrace) courtyard at dusk during cold slanting autumn rain: ancient gnarled dark cypress trees with several black crows perched in wet branches rising on the right side beside dark grey-tiled curved Song eaves and a warm amber-lit wooden interrogation hall doorway, rain ripples glistening across dark bluestone flagstones and a single folded paper poem sheet smudged with vermilion red ink lying near wet stone steps on the lower right, leaving moody slate-blue misty rain negative space on the left side for cinematic poster composition',
  ],
  wutai_open_1: [
    '16:9',
    'Wide cinematic establishing shot inside the candlelit Northern Song Kaifeng Imperial Censorate hall during a stormy autumn night: dark lacquered official desks lined with blank unrolled paper scrolls, a hand holding a vermilion-dipped writing brush hovering above a blank paper memorial while shadows of stern Song officials in long-winged futou hats loom across bare plaster walls, cool blue rain streaking outside open timber lattice doors',
  ],
  wutai_open_2: [
    '16:9',
    'Dramatic wide cinematic shot of a rain-swept Jiangnan Northern Song prefectural yamen courtyard in Huzhou during heavy cold autumn rain: mounted imperial couriers in damp dark Song cloaks and guards carrying bamboo oiled-paper lanterns rushing through wet stone archways toward timber halls while startled household servants watch under dripping grey-tiled eaves, urgent tense arrest atmosphere',
  ],
  wutai_open_3: [
    '16:9',
    'Cinematic wide shot inside the grim candlelit Northern Song Yushitai prison interrogation hall in Bianjing during cold rain night: tall dark timber columns, flickering beeswax candles casting warm orange pools across a dark lacquer judicial table holding a hemp-tied wooden archive chest, blank rolled dossiers, and vermilion brush beside an inkstone, gnarled wet cypress silhouettes visible through iron-barred wooden windows',
  ],
  wutai_slot_0: [
    '1:1',
    'Unoccupied empty Northern Song dynasty Kaifeng Censorate study room on a gloomy rainy afternoon (STRICTLY NO people), a single flickering amber beeswax pillar candle standing in a simple dark bronze saucer candlestick on a dark timber official desk (STRICTLY NO glass lamp, NO glass chimney, NO kerosene hurricane lamp, NO modern lamp) illuminating an unrolled blank yellowish mulberry-paper memorial scroll with two faint abstract red vermilion ink circles (NO legible characters), dark stone inkslab and bamboo brush holder beside it, cool misty autumn rain and dark cypress trees visible through carved Song wooden lattice doors',
  ],
  wutai_slot_1: [
    '1:1',
    'Wet bluestone courtyard of a Jiangnan Northern Song Huzhou prefectural yamen in pouring autumn rain, two heavy dark wooden travel book-chests strapped with wet hemp ropes and torn blank paper seals resting beneath dripping curved grey-tiled Song eaves, glowing Song bamboo oiled-paper lantern illuminating rain puddles and fallen wet osmanthus leaves',
  ],
  wutai_slot_2: [
    '1:1',
    'Dim candlelit Northern Song Yushitai archive side-chamber at night, stacks of thread-bound Song woodblock poetry volumes resting on a dark wooden table beside scattered blank bamboo-paper slips marked with abstract vermilion red dots and a carved porcelain brush-rest, dramatic warm candle shadows and cold rain mist outside',
  ],
  wutai_slot_3: [
    '1:1',
    'Solemn Northern Song Yushitai courtyard at dawn after a long winter-autumn cold rain, ancient wet cypress trees with dark crows perched silently against pale slate-grey morning mist, flickering beeswax lanterns still burning along the dark timber corridor of the prison tribunal, hushed suspenseful imperial reckoning atmosphere',
  ],
  wutai_ev_memorial: [
    '1:1',
    'Detailed overhead studio close-up on a dark Northern Song lacquered wooden judicial desk lit by warm amber candlelight: an unfolded yellowish Song mulberry-paper official memorial scroll covered only with very faint abstract unintelligible vertical brush lines and two bold vermilion red ink circles (STRICTLY NO legible Chinese characters or letters), tucked beside an older aged brownish archival paper folio tied with faded crimson silk cord and a black-stone Song inkslab',
  ],
  wutai_ev_poems: [
    '1:1',
    'Detailed overhead close-up on a dark carved timber desk under warm beeswax candlelight: a neat fan of narrow Song bamboo-paper review slips marked with abstract red vermilion ink check dots and struck-through faint brush lines beside an open thread-bound Song woodblock poetry book, with two visibly coarser rough greyish-brown cheap paper sheets contrasting sharply against smooth cream official paper (STRICTLY NO legible Chinese characters or letters)',
  ],
  wutai_ev_box: [
    '1:1',
    'Detailed macro studio close-up on a dark timber tribunal table in dim warm candlelight: a weathered Song stitched bamboo-paper courier tally ledger resting beside a dark lacquer wooden book-chest corner showing torn old paper seal strips overlaid with a freshly re-glued second strip of blank paper seal and glossy dark wax residue, plus a small torn corner scrap of damp paper tucked beneath the ledger cover (STRICTLY NO legible text, NO Chinese characters)',
  ],
  wutai_end_truth: [
    '16:9',
    'Majestic cinematic wide shot of Northern Song Kaifeng Imperial Censorate courtyard at daybreak as cold autumn rain clouds part to reveal crisp golden morning sunlight breaking across wet grey-tiled Song eaves and ancient cypress trees, black crows lifting into clear golden sky, a tied official review scroll resting cleanly atop the sunlit stone balustrade, hopeful triumphant historical dignity',
  ],
  wutai_end_curved: [
    '16:9',
    'Quiet dim interior of the Northern Song Kaifeng Imperial Censorate tribunal hall under steady dreary autumn rain, neatly stacked blank official dossiers sealed with fresh red wax resting undisturbed on a polished dark lacquer desk while tall beeswax candles burn steadily behind closed wooden lattice doors, stifling bureaucratic calm and veiled truth',
  ],
  wutai_end_scapegoat: [
    '16:9',
    'Bleak rain-soaked bluestone alley outside Northern Song Bianjing prison gate in dreary slate-grey autumn rain, a lone bound low-ranking Song clerk in wet rumpled dark indigo linen tunic escorted away by two Song guards with bamboo rain hats while the grand curved roofs of the Censorate loom untouched in misty rain behind, desaturated melancholic tone',
  ],
  wutai_end_sealed: [
    '16:9',
    'Cold dim Northern Song Censorate archive vault at dusk in autumn rain, a wooden dossier chest tightly bound in rough hemp rope and blank paper seals pushed deep onto high dark timber shelves while a dying beeswax candle sends up a thin wisp of white smoke on a bare stone table in the foreground, haunting unresolved gloom',
  ],
  wutai_end_partial: [
    '16:9',
    'Half-open dark carved wooden lattice doors of the Northern Song Kaifeng Censorate hall looking out onto rain-wet cypress trees in cold misty twilight, completely bare plain plaster walls (NO plaques, NO scrolls), an open wooden book-chest and scattered unrolled blank poem scrolls resting half in warm amber candlelight and half in deep slate shadow',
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
  const calmName = `wutai_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`wutai_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 WUTAI ART ASSETS READY!');
