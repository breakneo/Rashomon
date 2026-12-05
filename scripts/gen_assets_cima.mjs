/**
 * 郡县奇冤（新 5 阶 · 开源封顶压轴）《刺马案》专属晚清同治九年秋江宁秋雨写实水墨油画美术批量生成脚本（统一 cm_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：清 · 同治九年秋（公元 1870 年秋）江宁两江总督署校场箭道与刑部钦差复审大堂秋雨（autumn-rain），
 *   严守晚清官弁、督标武官、军需文官与游勇服饰规制，严禁画面出现任何文字/招牌字/水印/玻璃煤油灯/西式法槌/过度充血红眼。
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、晚清服饰、光影与背景一致。
 * - 原始图落盘 art/raw2/cm_*.jpg，自动用 macOS sips 规范压缩至 public/art/cm_*.jpg。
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
  'Cinematic late Qing dynasty historical drama film still, rich realistic ink-oil painterly photography, late Qing dynasty China (1870 CE, Tongzhi 9th year autumn, Jiangning Nanjing Liangjiang Viceroy Yamen and Imperial Commissioner judicial hall during steady cool autumn rain), fine silver autumn rainfall visible outside dark carved wooden Qing lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, weathered dark cedar timber pillars and bare damp grey plaster wall background with subtle dark vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic natural human skin and clear natural eyes (STRICTLY NO bloodshot red eyes, NO red sclera), strictly authentic 1870 late Qing dynasty attire and hairstyles (men wear authentic Qing front-shaved hairline with braided queue behind; officials wear authentic late Qing dark official robes bufu with subtle rank embroidery and court beads chaozhu; commoners/fugitives wear plain coarse Qing cotton jackets). STRICTLY NO modern clothes, NO glasses, NO glass kerosene lamps, NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic late Qing dynasty historical drama film still, rich realistic ink-oil painterly photography, late Qing dynasty China (1870 CE, Tongzhi 9th year autumn, Jiangning Nanjing Liangjiang Viceroy Yamen archery field alley, military camp, tea-house, and Imperial Commissioner judicial courtroom during cool misty autumn rain), authentic Qing dynasty Jiangnan grey-brick high walls and dark timber architecture with glistening rain-wet dark clay tile roofs, wet bluestone flagstones with scattered fallen damp autumn leaves, weathered vermilion and dark cedar columns, warm glowing amber beeswax pillar candles and plain translucent traditional Chinese horn or oiled-paper lanterns contrasting against cold slate-blue autumn rain mist (STRICTLY NO snow, NO modern buildings, NO electric lights, NO glass kerosene hurricane lamps, NO glass chimneys, NO power lines, NO modern clothes, NO Western judge gavel hammer). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO shop signboards with letters, NO inscribed hall plaques (leave ALL lintels, walls, lanterns, banners, signboards, and paper sheets 100% completely plain blank bare wood, brick, or unreadable blank paper), NO couplets, NO wall scrolls with characters, NO watermarks, NO borders.';

const CHARS = {
  zhangwenxiang:
    'A 42-year-old authentic ethnic Han Chinese man from Shandong (Zhang Wenxiang, late Qing dynasty veteran mercenary fugitive assassin), unmistakably East Asian Chinese facial features, weathered bronze-olive Chinese skin, rugged square jaw with a faint old diagonal scar above his left eyebrow, sharp fearless defiant dark East Asian eyes, light coarse dark stubble, shaved front Qing forehead hairline with thick black braided queue hanging behind bare head (no hat), wearing a damp faded slate-blue coarse cotton late Qing short-collared jacket (duanda) over dark rough inner cloth, heavy weathered antique iron wrist shackles visible near lower chest edge, cool fearless wry stoic bearing',
  yujisan:
    'A 50-year-old late Qing dynasty Liangjiang Viceroy Guard Vice-General military officer man (Yu Jisan, 3rd-rank Qing military officer), broad weathered austere martial face with thick furrowed dark eyebrows, calculating hardened eyes, and neatly trimmed dark mustache and short beard, wearing an authentic late Qing autumn official conical woven-rattan court hat (liangmao) with crimson silk fringe tassels and translucent dark-blue official finial knob, dark navy-blue silk late Qing military court surcoat (bufu) with subtle dark embroidered leopard rank patch (strictly no text), and wooden-amber official court bead necklace (chaozhu), stern authoritative military commander bearing',
  caowanchun:
    'A 47-year-old late Qing dynasty Jiangning Military-Supply and Likin Tax Bureau Commissioner civil official man (Cao Wanchun, 4th-rank Qing civil official), pale refined shrewd narrow-featured face with sharp calculating watchful eyes and thin neatly trimmed dark mustache, wearing an authentic late Qing autumn dark satin official conical hat (liangmao) with crimson silk fringe and deep blue finial knob, deep indigo-blue silk late Qing civil court surcoat (bufu) with subtle dark embroidered wild-goose rank patch (strictly no text), and amber-jade court bead necklace (chaozhu), poised silkily polite yet cunning bureaucrat bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, scar, late Qing hat/hair, late Qing attire, autumn rain and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious natural eyes staring defensively at the camera (NO bloodshot red eyes).',
  sweating:
    'Keep the EXACT same person, face, age, beard, scar, late Qing hat/hair, late Qing attire, autumn rain and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, tense startled natural eyes darting slightly aside, tight stiff mouth, visibly cornered and uneasy (NO bloodshot red eyes).',
  broken:
    'Keep the EXACT same person, face, age, beard, scar, late Qing hat/hair, late Qing attire, autumn rain and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in bitter resignation and defeat, glistening moist natural dark eyes (STRICTLY NO red bloodshot sclera, keep eye whites natural), mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  cm_rel_maxinyi:
    'A 49-year-old authentic ethnic Han Chinese senior statesman man (Ma Xinyi, Viceroy of Liangjiang), unmistakably East Asian Chinese facial features, dignified upright Shandong scholar-official face with calm resolute dark eyes and neatly trimmed black beard and mustache, wearing an authentic late Qing official conical autumn hat (liangmao) with crimson silk fringe and deep coral-red finial knob, rich dark navy-blue silk Qing viceroy court surcoat (bufu) with subtle embroidered crane rank patch (strictly no text), and jade-amber court bead necklace (chaozhu), noble incorruptible viceroy gravitas',
  cm_rel_zengguofan:
    'A 59-year-old authentic ethnic Han Chinese elder statesman man (Zeng Guofan, Grand Secretary and veteran Xiang Army commander), unmistakably East Asian Chinese facial features, solemn broad weathered Hunan scholar-general face with deep thoughtful weary dark eyes, prominent cheekbones, and long full graying beard and mustache, wearing an authentic late Qing dark official court hat with crimson silk fringe and red coral finial knob, dignified dark midnight-blue silk Qing Grand Secretary surcoat (bufu) with subtle embroidery (no text), and official court bead necklace (chaozhu), heavy burdened statesman dignity',
  cm_rel_zhengdunjin:
    'A 67-year-old authentic ethnic Han Chinese senior judicial minister man (Zheng Dunjin, Minister of Justice Imperial Commissioner), unmistakably East Asian Chinese facial features, lean austere upright scholar face with deep-set unyielding righteous dark eyes, gaunt lined cheeks, and long neat silvery-white beard and mustache, wearing an authentic late Qing dark official conical hat with crimson silk fringe and coral finial knob, plain solemn dark charcoal-navy silk Qing judicial minister surcoat (bufu, no text), and wooden court beads (chaozhu), austere incorruptible senior judge bearing',
  cm_rel_cixi:
    'A 35-year-old authentic ethnic Manchu Chinese Empress Dowager noblewoman (Empress Dowager Cixi, circa 1870 CE Tongzhi era), unmistakably East Asian Chinese imperial noblewoman facial features, poised aristocratic pale face with sharp commanding dark eyes and subtle imperious calm, wearing an authentic 1870 Tongzhi-period modest Manchu dark silk liangbatou hairstyle decorated with delicate natural freshwater pearls and subtle jade hairpins (historically modest Tongzhi era proportion, NOT exaggerated late-Qing giant headdress), wearing an authentic deep aubergine-plum and muted gold embroidered Manchu imperial court silk robe with fine cloud-phoenix silk motif (strictly no text), framed softly in warm amber imperial beeswax candlelight with a sheer pale golden gauze court screen subtly behind, solemn imperial authority',
};

const SCENES = {
  cm_cover: [
    '16:9',
    'Atmospheric wide cinematic autumn rain view of the 1870 late Qing dynasty Liangjiang Viceroy Yamen courtyard and rain-drenched Jiangning (Nanjing) grey-brick archery-lane eaves at moody twilight (STRICTLY NO people, STRICTLY NO distant city skyline or tall buildings — only low traditional Qing single-story grey-tiled eaves, bare courtyard wall, and dark misty willow and cypress trees in the distance): sweeping glistening wet dark clay tile roofs and dark vermilion timber pillars rising on the right side glowing faintly with two plain warm amber oiled-paper Chinese lanterns under dripping eaves (STRICTLY NO characters on lanterns, walls, or lintels, ZERO plaques), rain-slicked bluestone courtyard flagstones with scattered wet golden-brown autumn leaves reflecting dim amber candlelight, leaving moody cold slate-blue falling autumn rain mist negative space on the left side for cinematic poster composition',
  ],
  cm_open_1: [
    '16:9',
    'Moody wide cinematic shot of a narrow quiet rain-drenched grey-brick side alley beside the Liangjiang Viceroy Yamen archery field in Jiangning during steady autumn drizzle (1870 CE, STRICTLY NO close-up people): tall weathered damp grey brick yamen walls topped with dark dripping clay tiles, empty rain-slicked bluestone path strewn with fallen wet autumn wutong leaves, an unguarded wooden sentry alcove standing eerily empty with a single plain blank pale amber paper lantern swaying gently in the rain wind, ominous tense silence (STRICTLY NO plaques, NO text, NO characters)',
  ],
  cm_open_2: [
    '16:9',
    'Dramatic wide cinematic historical still seen from a dignified medium-wide distance in a narrow unadorned rain-drenched grey-brick yamen compound corridor alley in Jiangning (1870 CE, tasteful non-gory cinema framing; STRICTLY bare unadorned plain grey-brick compound walls on BOTH left and right sides — ZERO shops, ZERO wooden signboards, ZERO hanging plaques, ZERO characters anywhere in the alley!): through fine falling autumn rain, a late Qing viceroy in dark navy embroidered court robe stumbles back beside a dropped crimson-tasseled official conical hat (liangmao) on the wet bluestone flagstones, while a lean weathered Han Chinese Qing fugitive in damp faded blue cotton short jacket with shaved front forehead and braided queue stands calmly motionless in the middle of the wet lane holding a compact seven-inch slender steel dagger lowered at his side; far down the rain-blurred bare brick corridor behind, three 1870 late Qing yamen guards in dark indigo Qing soldier tunics and red-tasseled conical Qing official hats (liangmao — STRICTLY NO modern military caps!) rush belatedly forward holding plain blank paper lanterns (STRICTLY NO graphic gore, NO blood splatter, NO text, NO plaques, NO signboards)',
  ],
  cm_open_3: [
    '16:9',
    'Solemn unoccupied wide cinematic shot inside the late Qing dynasty Imperial Commissioner judicial hearing hall in Jiangning on an autumn rain night (STRICTLY NO people): tall weathered dark cedar pillars, completely plain bare damp grey plaster walls and bare wooden lintels with ZERO plaques or hanging scrolls, a long dark elm judicial desk illuminated by tall burning amber beeswax pillar candles in bronze candlesticks holding neatly stacked blank blue-thread-bound Qing case dossiers, a closed square antique brass official seal box, and an unrolled blank yellow memorial sheet (STRICTLY NO gavel, NO hammer, NO wooden rod or mallet anywhere on the desk!), and steady autumn rain streaking down outside carved wooden Qing lattice doors',
  ],
  cm_slot_0: [
    '1:1',
    'Quiet dim unoccupied interior of a late Qing dynasty Jiangning provincial likin tax and military-supply bureau counting room at rainy autumn dusk (STRICTLY NO people): dark cedar accounting desk lit by a single warm amber beeswax candle in a bronze candlestick, holding an antique wooden abacus, three small ingots of silver sycee, a carved dark hardwood official tally plaque (blank plain wood, NO characters), and a closed blue-thread-bound ledger with red silk tie, misty autumn rain visible through lattice window behind (STRICTLY NO text, NO plaques, NO glass lamps)',
  ],
  cm_slot_1: [
    '1:1',
    'Moody dim unoccupied interior of a late Qing dynasty Jiangning Viceroy Guard military duty room on a stormy autumn rain night (STRICTLY NO people): damp grey brick floor, wooden weapon rack holding sheathed Qing military sabers against bare plaster wall, a rough timber duty table lit by a flickering open-flame beeswax candle holding an opened blank red-ruled roster book, a carved square brass personal seal resting on a crimson paste box, and a small black-charred corner fragment of burnt oiled paper beside a bronze brazier (STRICTLY NO text, NO glass lamps)',
  ],
  cm_slot_2: [
    '1:1',
    'Tense quiet unoccupied view of the rain-slicked narrow Jiangning Viceroy archery-lane bluestone path right after the autumn midday drizzle (STRICTLY NO people, NO gore): tall damp grey-brick yamen walls with glistening wet clay tile coping, scattered wet yellow-brown autumn leaves on dark flagstones, a dropped late Qing red-tasseled official conical hat (liangmao) resting solemnly beside a gleaming slender steel dagger on the wet stone, misty cold slate-blue autumn air (STRICTLY NO text, NO plaques)',
  ],
  cm_slot_3: [
    '1:1',
    'Solemn unoccupied late Qing dynasty Imperial Commissioner judicial courtroom floor in Jiangning on a cold autumn rain night (STRICTLY NO people): damp dark grey flagstones lit by warm tall beeswax pillar candles in bronze stands casting long shadows across a plain dark wooden interrogation table holding stacked blank folded yellow memorial covers tied with red cord and a pair of heavy antique iron shackles resting quietly on the stone floor beside bare wooden columns (STRICTLY NO text, NO plaques, NO Western gavel, NO glass lamps)',
  ],
  cm_ev_blade: [
    '1:1',
    'Detailed overhead studio close-up on a dark late Qing elm wood judicial desk lit ONLY by warm amber beeswax candlelight (STRICTLY NO glass lamp): a finely forged seven-inch late Qing military steel dagger with dark wrapped grip and a tiny subtle abstract stamped geometric arsenal mark near the spine of the blade (strictly abstract tiny diamond stamp, NO letters or Chinese characters), resting beside a neatly folded blank aged yellowish travel pass paper tied with hemp string and a folded translucent waxed oil-paper strip damp with tiny water droplets (STRICTLY NO text, NO legible characters)',
  ],
  cm_ev_roster: [
    '1:1',
    'Detailed overhead studio close-up on a dark late Qing wooden desk under warm open-flame beeswax candlelight (STRICTLY NO glass lamp): an opened blue-thread-bound Qing military guard duty roster with neat vertical red-ruled columns filled solely with ultra-faint out-of-focus blurry unreadable ink brush washes and one prominent fresh vermilion-red ink smudge stripe across the middle column stamped with a blurry square red seal mark (STRICTLY ZERO Chinese characters, ZERO pseudo-characters, ZERO letters, ZERO numbers), resting beside two plain blank narrow pale bamboo guard gate tallies and a tiny charred blackened scrap of burnt oiled paper',
  ],
  cm_ev_draft: [
    '1:1',
    'Detailed overhead studio close-up on a dark late Qing elm wood judicial desk lit ONLY by warm amber beeswax candlelight (STRICTLY NO glass lamp): an opened traditional Chinese money-shop remittance stub book with red vertical columns and completely unreadable blurry faint ink brush strokes, a matching split-in-half carved wooden bureau tally block (completely plain geometric notch without characters) resting beside three neat silver sycee ingots, and a folded blank yellow imperial memorial draft cover tied with crimson silk cord (STRICTLY ZERO Chinese characters, ZERO letters, ZERO numbers)',
  ],
  cm_end_truth: [
    '16:9',
    'Solemn clearing-after-rain cinematic wide shot of the grand late Qing Liangjiang Viceroy Yamen grey-tiled roofs and wet bluestone courtyard in Jiangning at crisp golden autumn dawn right after heavy rain stops: warm pale morning sunlight breaking through parting slate-blue storm clouds onto glistening wet clay roofs and autumn trees, while in the foreground on a dark carved elm judicial desk under the timber portico rests a neatly closed crimson-bordered Qing imperial memorial folder tied with yellow silk cord beside a gleaming steel dagger, a closed brass seal box, and an untied oiled-paper packet (STRICTLY NO text, NO plaques)',
  ],
  cm_end_scapegoat: [
    '16:9',
    'Bleak rain-misty autumn morning view outside a plain unmarked grey-brick Jiangning city execution ground wall (brick wall and timber gate are 100% completely bare plain grey brick and dark wood, STRICTLY NO plaques, NO text, NO gore): seen from a respectful wide distance through cold silver drizzle, a lone shackled blue-clad Qing captive walks calmly with head held high escorted by two Qing soldiers in dark rain capes toward a misty open field, while grand mist-shrouded official yamen tiled rooftops stand untouched in the background, melancholic desaturated autumn tone',
  ],
  cm_end_curved: [
    '16:9',
    'Oppressive dim interior of a late Qing Jiangning judicial study on a relentless autumn rain evening (STRICTLY NO Western judge gavel hammer anywhere): on a dark hardwood desk beside tightly closed rain-streaked lattice doors rest rows of neatly tied blank judicial dossiers sealed with heavy dark red wax, a closed brass official seal box, a plain flat rectangular dark hardwood Chinese magistrate striking bar (jingtangmu), and a single late Qing high-official conical hat and court bead necklace set down solemnly beside a dimming amber beeswax candle symbolizing an honest minister retiring in silent grief (STRICTLY NO text)',
  ],
  cm_end_sealed: [
    '16:9',
    'Cold dim late Qing dynasty judicial archive vault on an autumn rain twilight: a heavy iron-clasped dark cedar dossier chest tightly bound with rough hemp rope and blank aged paper seal strips pushed deep into shadowy shelving, while a freshly snuffed beeswax pillar candle sends up a thin curling wisp of white smoke on a bare elm desk in the foreground beside rain-streaked wooden lattice windows, haunting unresolved silence (STRICTLY NO text)',
  ],
  cm_end_partial: [
    '16:9',
    'Half-open dark carved wooden late Qing lattice doors of an unoccupied Jiangning judicial hall looking out over a rain-wet bluestone courtyard strewn with autumn leaves at cold dusk (STRICTLY NO people, STRICTLY NO glass lamps, NO plaques, NO wall scrolls): inside the foreground on a dark elm judicial desk rest a half-unrolled blank yellow cloth memorial packet, a slender steel dagger, and scattered blank folded bamboo-paper slips split half in warm amber beeswax candlelight and half in deep cold slate-blue autumn rain shadow (STRICTLY NO text)',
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
          if (resp.status === 429 || resp.status === 503) {
            const waitMs = Math.min(90000, 15000 * attempt + Math.floor(Math.random() * 4000));
            console.warn(`[RETRY] ${name} (${model}) HTTP ${resp.status} attempt ${attempt}/6, wait ${(waitMs / 1000).toFixed(1)}s`);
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
        await new Promise((r) => setTimeout(r, 2200));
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
  const calmName = `cm_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`cm_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 CIMA ART ASSETS READY!');
