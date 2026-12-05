/**
 * 朝堂大狱（新 5 阶）《江南丁酉科场案》专属清初顺治十四年冬金陵江宁贡院与京师刑部雨雪写实水墨油画美术批量生成脚本（统一 dyk_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：清 · 顺治十四年冬（公元 1657 年冬）金陵江宁贡院与京师刑部大堂，岁暮雨雪（sleet）、冷灰蓝雨雪雾气与暖琥珀蜂蜡烛光对比；
 *   严守清初顺治服制（清代冬令皮檐红缨暖帽 nuanmao 与顶戴、清初补服官袍与马蹄袖、朝珠、清初书吏/士子黑绸瓜皮小帽与额前剃发脑后垂辫、
 *   清初皇帝黑貂皮冬朝冠与明黄团龙冬袍），严禁明代乌纱帽、严禁任何文字/牌匾字/招牌字/水印/玻璃煤油灯/西式法槌/过度充血红眼。
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、清初服饰、光影与背景一致。
 * - 原始图落盘 art/raw2/dyk_*.jpg，自动用 macOS sips 规范压缩至 public/art/dyk_*.jpg。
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
  'Cinematic Early Qing dynasty historical drama film still, painterly realistic oil-and-ink historical portrait photography, Early Qing dynasty China (1657 CE, Shunzhi 14th year winter, Nanjing Jiangnan Examination Hall and Beijing Board of Punishments tribunal during cold sleet and wet winter snow), cold slate-blue winter sleet and drifting snow visible through dark carved wooden Qing lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, dark weathered cedar timber pillars and plain bare muted plaster wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, strictly authentic Early Qing dynasty 1657 attire and hairstyles (men wear authentic Early Qing winter fur-brimmed conical official hat nuanmao with crimson silk fringe and finial knob, OR modest plain dark cloth skullcap guapimao over shaved front forehead hairline with braided queue behind; authentic Early Qing dark navy/indigo official winter surcoat bufu with subtle embroidered bird rank badge and horse-hoof cuffs, court bead necklace chaozhu for high officials, or plain padded dark scholar/clerk winter gown; STRICTLY NO Ming winged wushamao hat, NO modern clothes, NO glasses, NO glass kerosene lamps, NO Western judge gavel). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic Early Qing dynasty historical drama film still, atmospheric realistic oil-and-ink historical photography, Early Qing dynasty China (1657 CE, Shunzhi 14th year winter, Nanjing Jiangnan Examination Hall Gongyuan, Qinhuai river canal, Confucian temple courtyard, and Beijing Board of Punishments judicial hall during cold winter sleet and wet snow), dark grey clay-tiled curved Qing eaves dusted with wet sleet and snow, weathered dark cedar and vermilion timber columns, wet bluestone courtyards reflecting warm flickering amber beeswax pillar candles in bronze stands and traditional plain wooden-framed translucent silk lanterns (STRICTLY NO modern buildings, NO electric lights, NO glass kerosene or hurricane lamps, NO glass chimneys, NO modern clothes, NO Western judge gavel hammer). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed wooden plaques or shop signboards (leave all lintel spaces, lanterns, banners, walls, and paper sheets completely free of readable characters), NO couplets, NO wall scrolls with characters, NO watermarks, NO borders.';

const CHARS = {
  lucheng:
    'A 41-year-old Early Qing dynasty Nanjing Examination Hall sealing-office clerk man (Lu Cheng), lean sallow cautious face with sharp nervous darting eyes, thin sparse dark mustache, slight dark fatigue shadows under eyes, wearing a modest plain black silk flat-top skullcap (guapimao) over shaved front forehead hairline and a dark slate-indigo padded cotton Early Qing yamen clerk winter robe with plain cloth trim and narrow collar, subtle smudge of vermilion seal paste near cuff edge, anxious wary minor clerk bearing',
  fangyou:
    'A 49-year-old Early Qing dynasty Chief Provincial Examiner senior Hanlin court official man (Fang You), austere gaunt patrician face with cold calculating deep-set eyes, sharp cheekbones, and neatly trimmed dark-graying mustache and pointed beard, wearing an authentic Early Qing winter fur-trimmed conical official hat (nuanmao) with crimson silk fringe and glossy rank finial knob, rich dark navy-black silk Early Qing winter official court surcoat (bufu) with subtle embroidered crane-bird chest patch (no text), horse-hoof cuffs, and amber-wood official court bead necklace (chaozhu), haughty imperious senior scholar-bureaucrat bearing',
  yechuhuai:
    'A 44-year-old Early Qing dynasty Jiangnan associate examination official man (Ye Chuhuai, county magistrate serving as Poetry-room examiner), refined pale scholarly face with worried furrowed brows, smooth guarded yet inwardly fearful eyes, neat modest dark mustache and goatee, wearing an authentic Early Qing winter fur-trimmed conical official hat (nuanmao) with crimson silk fringe and modest brass finial knob, dark slate-blue silk Early Qing 7th-rank official winter surcoat (bufu) with subtle embroidered bird patch (no text) and dark fur-lined collar, tense calculating cautious provincial official bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, Early Qing hat/cap, Early Qing winter robe/bufu, sleet-and-candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: brows knitted tightly, lips pressed cold and firm, chin slightly drawn back, guarded wary suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, EXACT same camera distance, head size, 3/4 body angle, shoulder position, face, age, beard, Early Qing hat/cap, Early Qing winter robe/bufu, sleet-and-candlelight hall lighting, background pillars, and framing pixel-aligned with the reference image (DO NOT zoom in or rotate the body). ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense strained mouth, visibly cornered and rattled.',
  broken:
    'Keep the EXACT same person, face, age, beard, Early Qing hat/cap, Early Qing winter robe/bufu, sleet-and-candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained anguish-stricken face, eyebrows raised inward in deep collapse and despair, natural clear glistening tear-filled eyes with a few teardrops on cheeks (keep the whites of the eyes completely natural white, STRICTLY NO red bloodshot eyes or red eyeshadow), mouth slightly parted in helpless defeat, light cold sweat on temples.',
};

const RELATED = {
  dyk_rel_shunzhi:
    'A 20-year-old Early Qing dynasty young Emperor (Emperor Shunzhi, Fulin), sharp youthful commanding imperial face with fierce righteous piercing dark eyes radiating sovereign sternness and regal intelligence, clean-shaven youthful jaw, wearing an authentic Early Qing imperial winter sable-fur conical court hat (dongchaoguan) with crimson silk fringe and pearl-gold imperial finial, and a majestic bright imperial-yellow silk Early Qing dragon winter robe with dark sable fur trim and golden pearl court beads (chaozhu), overwhelming Early Qing monarch gravitas',
  dyk_rel_renkepu:
    'A 46-year-old Early Qing dynasty fearless upright imperial censor official man (Ren Kepu, Supervising Secretary), thin resolute unyielding face with bright righteous deeply focused eyes and firm jaw, neat dark beard and mustache, wearing an authentic Early Qing winter fur-trimmed conical official hat (nuanmao) with crimson silk fringe and brass finial, plain dark blue-grey Early Qing official winter surcoat (bufu) with modest embroidered bird badge (no text), austere incorruptible remonstrating official bearing, dimly lit ONLY by a single simple open-flame yellow beeswax pillar candle in a plain bronze saucer behind his left shoulder with plain bare dark cedar wood pillars and empty grey wall on the right (STRICTLY NO glass kerosene lamps, NO glass chimneys, NO brass oil lamps, NO glass globes)',
  dyk_rel_qiankaizong:
    'A 45-year-old Early Qing dynasty Deputy Provincial Examiner Hanlin official man (Qian Kaizong), smooth cultured scholar-official face with uneasy guarded eyes and tight uneasy mouth, neat dark goatee and thin mustache, wearing an authentic Early Qing winter fur-trimmed conical official hat (nuanmao) with crimson silk fringe and finial knob, dark indigo-blue silk Early Qing official winter surcoat (bufu) with subtle embroidered bird badge (no text) and wooden court beads (chaozhu), polished yet nervously complicit literati official bearing',
  dyk_rel_fangzhangyue:
    'A 24-year-old Early Qing dynasty pampered wealthy Jiangnan official-gentry young scholar man (Fang Zhangyue), soft privileged pale young face with wide flustered intimidated eyes and weak hesitant mouth, clean-shaven, wearing an ornate plum-dark silk fur-lined Early Qing winter scholar robe with satin mandarin jacket (magua) and a fine dark fur-edged black satin winter cap with jade ornament over shaved front forehead hairline, pampered anxious aristocrat son bearing',
};

const SCENES = {
  dyk_cover: [
    '16:9',
    'Full-bleed edge-to-edge widescreen 16:9 image filling the ENTIRE frame completely (STRICTLY NO black bars, NO letterboxing, NO top or bottom black margins, NO cinematic frame borders). Atmospheric wide cinematic winter view of Early Qing dynasty Nanjing Jiangnan Examination Hall (Gongyuan) towering multi-story timber watchtower and sweeping dark grey clay-tiled examination cell roofs during cold winter sleet and wet snow at dusk (1657 CE): heavy dark curved eaves dusted with wet sleet on the right side, glowing warm amber beeswax light spilling from two plain traditional hexagonal carved wooden silk lanterns hanging beneath bare unadorned eaves (STRICTLY NO characters on lanterns, zero plaques on lintels), wet bluestone courtyard and rows of dark examination cubicles receding into cold slate-blue winter sleet mist, leaving moody atmospheric cold winter sky negative space on the left side for poster composition',
  ],
  dyk_open_1: [
    '16:9',
    'Moody wide cinematic winter dusk shot of Nanjing Qinhuai River canal outside the locked high grey-brick walls of the Jiangnan Examination Hall in cold sleet mist (1657 CE): wet dark tiled eaves dusted with light sleet, an ornate dark wooden Qing pleasure boat moored quietly beneath bare winter willows glowing warmly through plain translucent silk window screens with warm amber candlelight, while across the dark glistening canal water rises the solemn silhouette of the locked examination hall watchtower lit by a single lone warm lantern (STRICTLY NO text, NO boat signboards, NO plaques)',
  ],
  dyk_open_2: [
    '16:9',
    'Dramatic wide cinematic shot of a rain-and-sleet-swept courtyard outside a grand Early Qing dynasty Nanjing Confucian temple timber archway at cold blue twilight (1657 CE): crowds of indignant young Early Qing scholars in dark indigo and slate-grey winter gowns and black skullcaps gathered under dark oiled-paper umbrellas holding plain warm bamboo-paper lanterns, passionately gesturing toward a distant wet grey brick courtyard wall where a few small rain-dampened pale yellow paper notices hang at a sharp side angle with only tiny faint unintelligible wispy vertical ink lines (STRICTLY NO large bold black brush strokes, NO big calligraphy posters, NO readable Chinese characters or letters anywhere, completely bare unadorned wooden archway with ZERO plaques)',
  ],
  dyk_open_3: [
    '16:9',
    'Solemn cinematic wide shot inside the Early Qing dynasty Beijing Board of Punishments judicial interrogation hall during a cold winter sleet night (1657 CE): towering dark vermilion timber pillars, completely bare plain dark wooden screen wall with ZERO inscribed plaques or wall scrolls, a heavy dark lacquered magistrate bench illuminated by tall burning amber beeswax pillar candles in bronze stands holding folded blank yellow-cream red-grid official memorial folders, stacked examination scrolls, a red seal paste box, and an inkstone (STRICTLY NO Western gavel hammer, NO glass lamps, NO text anywhere), cold sleet streaking outside dark carved Qing wooden lattice doors',
  ],
  dyk_slot_0: [
    '1:1',
    'Quiet moody unoccupied interior of a private Early Qing dynasty wooden pleasure-boat tea cabin on Nanjing Qinhuai River at chilly twilight (STRICTLY NO people): dark carved rosewood lattice window overlooking misty winter canal reflections, a low lacquered tea table lit by a single warm amber beeswax pillar candle in a bronze holder, two celadon tea cups, an unfolded blank silk-paper promissory silver note with an abstract solid red square stamp block (STRICTLY NO readable characters or numbers), and a small bundle of wrapped silver ingots in dark cloth',
  ],
  dyk_slot_1: [
    '1:1',
    'Dim cold unoccupied interior of the Early Qing dynasty Jiangnan Examination Hall sealing and transcription office at midnight in winter sleet (STRICTLY NO people): tall dark wooden shelves stacked with bundled blank white paper examination scrolls tied in red ribbon, a long ink-stained clerk desk lit by a flickering open-flame beeswax candle beside a ceramic paste bowl with wooden brush, a brass needle, a small vermilion seal box, and folded exam scrolls with partially peeled damp corner seals (STRICTLY NO readable text or characters)',
  ],
  dyk_slot_2: [
    '1:1',
    'Tense atmospheric unoccupied view of a wet grey-brick courtyard wall outside a Nanjing temple gate during cold winter sleet (STRICTLY NO people): weathered dark stone lanterns, wet bluestone paving stones scattered with fallen winter leaves and sleet puddles, several weather-dampened pale buff paper handbills pasted hastily onto the bare grey brick wall covered solely with faint abstract unintelligible vertical ink squiggles (STRICTLY NO readable Chinese characters, NO letters, NO wooden plaques on eaves)',
  ],
  dyk_slot_3: [
    '1:1',
    'Solemn dim unoccupied judicial desk inside the Early Qing dynasty Beijing Board of Punishments night interrogation hall during winter sleet (STRICTLY NO people): heavy dark rosewood court table lit by burning beeswax pillar candles in bronze candlesticks casting warm amber light over a worn dark blue cotton-cloth Qing winter official boot laid on its side with an unstitched sole revealing a tiny folded pocket notebook, beside a blank red-ruled imperial memorial folder and bamboo writing brush (STRICTLY NO text, NO Western gavel, NO glass lamps)',
  ],
  dyk_ev_bill: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing rosewood desk lit ONLY by a simple open-flame beeswax pillar candle in a bronze saucer (STRICTLY NO glass lamp, NO kerosene lamp): an opened aged thread-bound Early Qing merchant bank ledger of soft buff xuan paper covered solely with faint abstract unintelligible vertical ink brush strokes and abacus-style blank grid columns, resting beside two folded antique cream-paper silver promissory notes each marked ONLY with a single small abstract solid vermilion-red square ink stamp shape and a faint red thumbprint smudge, next to a worn wooden abacus and a small silver sycee ingot (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  dyk_ev_scroll: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing lacquered examination desk under warm open-flame beeswax candlelight: two opened traditional Chinese vertical red-ruled examination booklets side by side—one written in faint abstract unintelligible black ink brush strokes with a folded glued upper-right corner flap, and the second copied in faint abstract unintelligible vermilion-red ink strokes showing tiny distinct pinpoint needle holes with faint red ink dots along the center page fold, alongside a fine brass sewing needle and a tremblingly blotted unfinished blank practice sheet (STRICTLY NO legible Chinese characters, NO letters, NO numbers, NO modern objects)',
  ],
  dyk_ev_seal: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing clerk table under warm open-flame beeswax candlelight: an opened thick dark-blue cloth-bound Early Qing examination hall seal register showing faint abstract unintelligible vertical brush lines and an overturned blank white folded paper corner seal strip visibly wrinkled with damp dried rice-paste watermarks and a fresh bright solid vermilion-red abstract square stamp block, with a narrow blank crimson-red paper tally slip and a charred corner fragment of pale buff paper tucked into the bottom page edge beside a round porcelain red seal-paste box (STRICTLY NO legible Chinese characters, NO letters, NO numbers)',
  ],
  dyk_end_truth: [
    '16:9',
    'Solemn luminous cinematic wide shot of the Early Qing dynasty Beijing Board of Punishments courtyard and dark tiled eaves at crisp clearing winter dawn after sleet ceases (1657 CE): pale golden winter morning sunlight breaking through parting slate-grey clouds to gild snow-dusted sweeping Qing roofs and glistening wet bluestone steps, while on a stone balustrade foreground rests a neatly tied imperial-yellow silk-wrapped red-ruled memorial dossier sealed with a crisp solid red wax stamp (STRICTLY NO text, NO plaques, NO modern structures)',
  ],
  dyk_end_scapegoat: [
    '16:9',
    'Bleak sleet-soaked grey brick lane outside a plain unmarked Early Qing Beijing prison gatehouse under falling winter sleet at dusk (walls and archway are 100% bare plain grey bricks and dark timber, STRICTLY NO stone plaque, NO text anywhere): a lone frail Early Qing minor clerk in soaked dark indigo padded robe wearing a heavy wooden cangue escorted away by two Qing guards holding plain oiled-paper umbrellas, while towering dark-roofed imperial ministry halls loom untouched through cold winter sleet mist in the background, desaturated melancholic cinematic tone',
  ],
  dyk_end_curved: [
    '16:9',
    'Oppressive dim interior of the Early Qing dynasty imperial archive hall during relentless winter sleet: rows of neatly bound dark-blue thread-bound official dossier volumes and untouched blank red-ruled folded memorials sealed tightly with fresh red paper strips resting motionless on a long dark rosewood table illuminated by still beeswax candles behind shut carved wooden lattice doors, while through a narrow crack snow and sleet swirl outside, heavy bureaucratic silence burying the scandal',
  ],
  dyk_end_sealed: [
    '16:9',
    'Cold dim Early Qing dynasty Board of Punishments archive vault at dreary winter sleet twilight: a heavy iron-clasped dark cedar archive chest bound tightly with rough hemp cord and blank aged paper seal strips pushed deep into shadowy timber shelves, while a freshly snuffed beeswax pillar candle sends up a thin curling wisp of white smoke on a bare dark wooden desk in the foreground, haunting unresolved silence',
  ],
  dyk_end_partial: [
    '16:9',
    'Half-open dark carved Qing wooden lattice doors of an unoccupied Beijing Board of Punishments hall looking out over a sleet-wet bluestone courtyard and snow-dusted bare winter pines at cold dusk (STRICTLY NO people, STRICTLY NO plaques, NO wall scrolls, NO glass lanterns), inside the foreground a dark rosewood judicial table holding an opened red-ruled examination scroll and a narrow blank crimson paper slip resting half in warm amber beeswax candlelight and half in deep slate-blue winter shadow',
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
          if (resp.status === 429) {
            const waitMs = 18000 + attempt * 15000 + Math.floor(Math.random() * 4000);
            console.warn(`[429] ${name} (${model} #${attempt}), sleeping ${(waitMs / 1000).toFixed(1)}s...`);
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
        await new Promise((r) => setTimeout(r, 2500));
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
  const calmName = `dyk_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`dyk_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 DINGYOU ART ASSETS READY!');
