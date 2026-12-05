/**
 * 郡县奇冤（新 4 阶）《杨乃武与小白菜》专属晚清光绪二年腊月京师飞雪写实水墨油画美术批量生成脚本（统一 ynw_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：清 · 光绪二年腊月（公元 1876 年冬）京师宣武门外海会寺飞雪开棺重验与刑部大堂（snow），
 *   严守晚清官服、衙役/门丁、江南民妇与书生形制，严禁任何文字/牌匾/水印/玻璃煤油灯/西式法槌/现代物件。
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、晚清服饰、光影与背景一致。
 * - 原始图落盘 art/raw2/ynw_*.jpg，自动用 macOS sips 规范压缩至 public/art/ynw_*.jpg。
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
  'Cinematic late Qing dynasty historical drama film still, rich realistic ink-oil painterly photography, late Qing dynasty China (1876 CE, Guangxu 2nd year winter, Beijing Board of Punishments judicial hall and Haihui Temple during heavy December snowfall), drifting white winter snow visible through dark carved wooden Qing lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, weathered dark cedar timber pillars and bare grey plaster wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, strictly authentic late Qing 1876 dynasty attire and hairstyles (men wear authentic Qing winter official fur-brimmed conical hat nuanmao or plain black silk guapimao skullcap or felt cap over shaved front forehead hairline with dark braided queue behind; authentic Qing collared mandarin jackets magua, dark blue bufu surcoats with court beads chaozhu, or modest padded cotton gowns; Jiangnan Han women wear modest natural low nape bun with plain side-fastening cotton padded Qing ao jacket, NO Manchu qitou headdress). STRICTLY NO modern clothes, NO glasses, NO glass kerosene lamps, NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic late Qing dynasty historical drama film still, rich realistic ink-oil painterly photography, late Qing dynasty China (1876 CE, Guangxu 2nd year winter, Beijing Xuanwumen Haihui Temple, Board of Punishments hall, and Yuhang Jiangnan winter flashbacks), authentic Qing dynasty grey-brick and dark timber architecture with sweeping dark clay tile roofs dusted in heavy winter snow, weathered vermilion and dark cedar columns, warm glowing amber beeswax pillar candles and plain translucent traditional Chinese horn or paper lanterns contrasting against cold slate-blue winter snowfall (STRICTLY NO modern buildings, NO electric lights, NO glass kerosene hurricane lamps, NO glass chimneys, NO power lines, NO modern clothes, NO Western judge gavel hammer). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed hall plaques (leave all lintel spaces, signboards, lanterns, medicine drawers, and walls 100% completely plain blank bare wood or brick), NO couplets, NO wall scrolls with characters, NO watermarks, NO borders.';

const CHARS = {
  shenxiang:
    'A 58-year-old late Qing dynasty Yuhang county veteran coroner man (Shen Xiang), weathered lined honest rural face with deep worry creases, sparse graying mustache and stubble, timid conscience-troubled anxious eyes, wearing a worn coarse deep indigo-blue padded cotton late Qing yamen runner jacket with dark cloth waist sash and a plain modest dark felt winter skullcap over shaved front forehead hairline, humble fearful aged county coroner bearing',
  liuxitong:
    'A 64-year-old late Qing dynasty senior county magistrate official man (Liu Xitong), lean austere sharp-featured gaunt face with deep-set calculating shrewd eyes, sunken cheeks, and neatly trimmed thin graying mustache and goatee, wearing an authentic late Qing winter fur-trimmed official conical hat (nuanmao) with crimson silk fringe and plain brass finial knob, dark navy-blue silk Qing official court surcoat (bufu) with subtle dark embroidered bird rank patch (no text), and wooden-amber official court bead necklace (chaozhu), intimidating stubborn veteran Qing official bearing',
  shencaiquan:
    'A 45-year-old late Qing dynasty magistrate personal gatekeeper steward man (Shen Caiquan), slick streetwise sharp-eyed face with narrow calculating darting eyes, smooth sallow skin, and thin crafty mustache, wearing a dark charcoal-grey quilted satin late Qing mandarin jacket (magua) over a slate-blue padded long gown and a black silk melon-rind skullcap (guapimao) over shaved front forehead hairline, one hand subtly resting over his padded left chest lining, obsequious sly self-preserving yamen steward bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, late Qing hat/cap, late Qing attire, winter snow and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard, late Qing hat/cap, late Qing attire, winter snow and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, beard, late Qing hat/cap, late Qing attire, winter snow and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  ynw_rel_yangnaiwu:
    'A 37-year-old late Qing dynasty Zhejiang Jiangnan scholar man (Yang Naiwu, new juren degree holder), gaunt pale upright scholarly face with weary bruised shadows under clear unyielding resolute eyes and light neat dark goatee, wearing a plain faded indigo-grey padded cotton late Qing scholar long gown (changshan) and simple dark cloth winter skullcap over shaved front forehead, unbowed wronged literati dignity',
  ynw_rel_bixiugu:
    'A 21-year-old late Qing dynasty Zhejiang Jiangnan Han young woman (Bi Xiugu, nicknamed Xiaobaicai), delicate pale sorrowful yet quietly resilient young face with dark expressive tear-rimmed eyes, natural dark hair combed neatly into a simple modest Jiangnan low bun at the nape secured with a plain bone pin (strictly Han rural style, NO Manchu headdress, NO ornate jewelry), wearing a modest pale sage-green cotton padded late Qing side-fastening jacket (ao) with plain off-white inner collar edge, haunting tragic innocence',
  ynw_rel_yangshuying:
    'A 41-year-old late Qing dynasty Zhejiang Jiangnan Han woman (Yang Shuying, elder sister of Yang Naiwu), weathered travel-worn determined face with fiercely steadfast righteous eyes and windswept strands of dark hair tied in a practical low bun wrapped with a dark indigo cotton winter kerchief against Beijing snow, wearing a heavy travel-worn dark navy padded cotton late Qing winter jacket and holding a plain blank rolled cloth-wrapped scroll packet against her chest (STRICTLY NO text on cloth or scroll)',
  ynw_rel_yangchangjun:
    'A 51-year-old late Qing dynasty Governor of Zhejiang senior provincial official man (Yang Changjun), broad stern authoritative bearded face with heavy brows, cold commanding aristocratic eyes, and full neatly trimmed dark mustache and beard, wearing an authentic late Qing winter sable-fur-brimmed conical official hat (nuanmao) with crimson silk fringe and deep red coral finial knob, heavy dark sable-lined Qing court surcoat with subtle silk rank embroidery (no text), and jade-amber court bead necklace (chaozhu), formidable high-ranking provincial governor gravitas',
};

const SCENES = {
  ynw_cover: [
    '16:9',
    'Atmospheric wide cinematic winter view of Beijing Xuanwumen Haihui Temple courtyard and late Qing dynasty grey-brick timber judicial temple roofs under heavy falling December snow at twilight (1876 CE): sweeping dark clay tile eaves blanketed in thick fresh white snow and dark vermilion timber pillars rising on the right side glowing faintly with two plain warm amber silk-paper Chinese lanterns under snowy eaves (STRICTLY NO characters on lanterns or lintels, zero plaques), snow-covered stone steps and dark bare winter pines in the distance, leaving moody cold slate-blue drifting snowfall negative space on the left side for cinematic poster composition',
  ],
  ynw_open_1: [
    '16:9',
    'Moody wide cinematic shot of the snow-blanketed courtyard of Beijing Haihui Temple during heavy December snowfall at dusk (1876 CE, STRICTLY NO close-up people): weathered dark timber temple colonnade and grey brick walls under thick white snow, a solitary heavy dark-lacquered traditional Chinese wooden coffin resting solemnly on timber trestles beneath an open snow-dusted wooden pavilion roof, flanked by two glowing iron charcoal braziers sending faint steam into the falling snow and tall warm amber beeswax pillar candles in bronze stands (STRICTLY NO plaques, NO text, NO characters)',
  ],
  ynw_open_2: [
    '16:9',
    'Dramatic wide cinematic shot inside the snow-rimmed open timber pavilion of Beijing Haihui Temple during the winter judicial re-examination in heavy December snow (1876 CE): seen from behind and side at respectful distance, several solemn late Qing Board of Punishments officials wearing authentic WINTER black-sable-fur-brimmed round official hats (nuanmao with thick upturned black fur rim, crimson silk crown and finial knob — STRICTLY NO summer conical straw hats liangmao!) and heavy dark navy fur-lined court coats stand solemnly in falling snow beside an opened dark wooden coffin on trestles while a senior coroner in dark blue padded cotton robe and black skullcap leans over a spotless white linen cloth on a dark wooden table examining a few clean pale ivory-white long arm and rib bones with a slender silver probe (STRICTLY NO human skulls shown, NO duplicate bones, tasteful dignified historical cinema framing), lit ONLY by tall open-flame amber beeswax pillar candles in bronze candlesticks and faint steam rising from a bronze washing basin (STRICTLY NO standing floor lamp, NO glass lamp, NO gore, NO plaques, NO text)',
  ],
  ynw_open_3: [
    '16:9',
    'Solemn unoccupied wide cinematic shot inside the late Qing dynasty Board of Punishments courtroom archive chamber at snowy winter night (STRICTLY NO people): tall weathered dark timber pillars, completely plain bare walls and bare wooden lintels with ZERO plaques or hanging scrolls, a long dark elm judicial desk illuminated by tall burning amber beeswax pillar candles in bronze candlesticks holding stacked blank blue-thread-bound Qing case dossiers, a slender gleaming silver needle on a white porcelain saucer, and a plain flat rectangular dark hardwood Chinese magistrate striking bar (jingtangmu, STRICTLY NO Western judge gavel hammer), heavy white snow falling outside carved wooden Qing lattice doors',
  ],
  ynw_slot_0: [
    '1:1',
    'Quiet somber unoccupied interior of a humble late Qing dynasty Zhejiang Yuhang Jiangnan cottage room in chilly late autumn twilight (STRICTLY NO people): simple wooden plank bed draped in faded dark indigo cotton quilt, beside a worn rustic wooden table holding a slender tarnished dark-tinted silver autopsy probe needle resting next to a dry shallow ceramic dish with unsoaked dried brown soapberry pods and a flickering shallow clay oil saucer lamp (STRICTLY NO glass lamp, NO kerosene lamp, NO text)',
  ],
  ynw_slot_1: [
    '1:1',
    'Dim quiet unoccupied interior of a traditional late Qing dynasty Jiangnan rural herbal apothecary shop in Cangqian town at winter dusk (STRICTLY NO people): tall weathered dark cedar herbal medicine-drawer cabinet wall whose small wooden drawers are 100% BLANK plain dark wood with brass rings (STRICTLY NO Chinese characters or labels on any drawer, wall, or lintel), a dark wooden counter lit by a single open-flame beeswax candle holding an opened blank blue-thread-bound account ledger, small brass herbal balance scales, and a separate yellowed paper sheet tucked half-out of the back page (STRICTLY NO text)',
  ],
  ynw_slot_2: [
    '1:1',
    'Cold ominous unoccupied interior of a late Qing dynasty county yamen interrogation hall at winter night (STRICTLY NO people): damp dark grey brick floor, massive dark cedar columns, bare unadorned plaster walls with ZERO plaques or banners, traditional wooden Qing interrogation ankle-press rods (jiagun) and hemp cords resting beside a glowing iron charcoal brazier casting dramatic orange-red embers across a dark wooden bench holding blank folded bamboo-paper draft sheets (STRICTLY NO glass lamps, NO Western gavel, NO text)',
  ],
  ynw_slot_3: [
    '1:1',
    'Solemn unoccupied snow-draped open wooden pavilion courtyard of Beijing Haihui Temple during heavy December snowfall at twilight (STRICTLY NO people): thick white snow resting on carved stone steps and dark timber eaves, a clean dark wooden inspection table draped with spotless white linen cloth holding a clean gleaming silver needle, a celadon porcelain bowl of clear water with two soapberry pods, and a plain rolled bamboo tube lit by warm amber beeswax pillar candles against cold slate-blue falling snow (STRICTLY NO plaques, NO text)',
  ],
  ynw_ev_autopsy: [
    '1:1',
    'Detailed overhead studio close-up on a dark late Qing elm wood judicial desk lit ONLY by warm amber beeswax candlelight (STRICTLY NO glass lamp): an opened aged yellowed Qing forensic inspection dossier showing solely faint abstract unintelligible pale red outline diagram lines and faint unintelligible vertical brush smudges (STRICTLY NO legible Chinese characters, NO letters, NO numbers), resting beside a clean gleaming slender silver autopsy needle, a small pale celadon porcelain dish of clear soapy water with two dark brown dried soapberry pods, and a spotless white linen strip',
  ],
  ynw_ev_pharmacy: [
    '1:1',
    'Detailed overhead studio close-up on a dark late Qing wooden desk under warm beeswax candlelight: an opened blue-thread-bound traditional Chinese apothecary account ledger with neat vertical red-ruled columns filled solely with faint abstract unintelligible dark ink brush strokes (STRICTLY NO legible Chinese characters, NO letters, NO numbers), with a separate mismatched yellowed coarse paper sheet slightly pulled out from the back bearing only a faint blurry crimson thumbprint mark, next to a worn wooden abacus and small antique brass herbal weight',
  ],
  ynw_ev_torture: [
    '1:1',
    'Clean overhead studio close-up on a dark late Qing elm wood judicial desk lit ONLY by a single warm open-flame beeswax pillar candle in a bronze saucer (plain dark blurred wood background, NO hanging lanterns): an opened coarse yellowing bamboo-paper Qing court draft book with red vertical ruling lines and ultra-faint out-of-focus blurry grey ink wash dots completely unreadable, with one prominent dark scraped-and-re-inked black ink smudge correction patch right in the middle of the right page (STRICTLY ZERO Chinese characters, ZERO pseudo-characters, ZERO letters, ZERO numbers), resting beside two plain blank narrow pale bamboo tally slips tied with frayed red hemp cord and a dry bamboo brush on a dark slate inkstone',
  ],
  ynw_end_truth: [
    '16:9',
    'Solemn uplifting cinematic wide shot of Beijing Xuanwumen Haihui Temple courtyard and grand late Qing grey-tiled timber roofs at crisp dawn right after heavy winter snow stops: soft pale golden morning sunlight breaking over receding slate winter clouds to illuminate fresh pristine white snowdrifts on curved dark roofs and bluestone courtyard flagstones, while in the foreground on a dark carved elm desk under the timber portico rests a neatly closed crimson-bordered Qing imperial memorial folder tied with yellow silk cord beside a clean gleaming silver needle and closed brass seal box (STRICTLY NO text, NO plaques)',
  ],
  ynw_end_scapegoat: [
    '16:9',
    'Bleak snow-swept northern exile road outside a plain unmarked grey-brick late Qing Beijing city wall during cold heavy snowfall (brick wall and timber gate are 100% completely bare plain grey brick and wood, STRICTLY NO plaques, NO text anywhere): a lone weathered elderly Qing coroner in soaked coarse dark blue padded cotton jacket wearing a wooden cangue led away into heavy drifting snow by two Qing yamen escort guards in dark felt winter hats and fur capes, while grand snow-capped official yamen rooftops loom untouched behind, melancholic desaturated winter tone',
  ],
  ynw_end_curved: [
    '16:9',
    'Oppressive dim interior of the late Qing dynasty Board of Punishments archive hall under relentless winter snow outside (STRICTLY NO Western judge gavel hammer anywhere): rows of neatly tied blank judicial sentence folders sealed with heavy dark red wax stacked undisturbed on a dark hardwood bench beside a closed brass official seal box, a plain flat rectangular dark hardwood Chinese magistrate striking bar (jingtangmu), and a coiled wooden-amber Qing court bead necklace resting coldly in dying amber beeswax candlelight behind tightly shut lattice doors (STRICTLY NO text)',
  ],
  ynw_end_sealed: [
    '16:9',
    'Cold dim late Qing dynasty judicial archive vault at snowy winter twilight: a heavy iron-clasped dark cedar dossier chest tightly bound with rough hemp rope and blank aged paper seal strips pushed deep into shadowy shelving, while a freshly snuffed beeswax pillar candle sends up a thin curling wisp of white smoke on a bare elm desk in the foreground beside snow-frosted lattice windows, haunting unresolved silence (STRICTLY NO text)',
  ],
  ynw_end_partial: [
    '16:9',
    'Half-open dark carved wooden late Qing lattice doors of an unoccupied judicial hall looking out over a snow-blanketed bluestone courtyard at cold winter dusk (STRICTLY NO people, STRICTLY NO glass lamps, NO plaques, NO wall scrolls): inside the foreground on a dark elm judicial desk rest a half-unrolled blank yellow cloth memorial packet, a slender silver needle, and scattered blank folded bamboo-paper slips split half in warm amber beeswax candlelight and half in deep cold slate-blue winter shadow (STRICTLY NO text)',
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
  const calmName = `ynw_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`ynw_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 YANGNAIWU ART ASSETS READY!');
