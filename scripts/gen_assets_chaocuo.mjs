/**
 * 《东市斩晁错案》专属西汉风雪长安写实古风美术批量生成脚本（统一 chaocuo_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：西汉景帝前元三年正月（前 154 年），关中长安未央宫与东市风雪严寒，严守汉代冠服形制
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、汉服、光影与背景一致
 * - 原始图落盘 art/raw2/chaocuo_*.jpg，自动用 macOS sips 规范压缩至 public/art/chaocuo_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Western Han dynasty (154 BCE, Reign of Emperor Jing) Weiyang Palace chamber in Chang\'an during a bitter freezing January snowstorm, cold steel-blue winter snow daylight from high palace lattice windows contrasted with subtle warm bronze brazier firelight on one cheek, dark lacquered timber palace pillars and cold grey-blue shadowed background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Western Han dynasty historical costume (cross-collar right-lapel heavy winter Han robes, authentic black lacquered Han official cap jinxian guan or wubian cap with silk chin cords, geometric cloud-scroll Han brocade collar trim, NO Ming/Qing hats, NO square chest rank badges, NO Song long-winged futou hats, NO Tang robes). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Western Han dynasty (154 BCE) Chang\'an imperial capital and monumental Weiyang Palace during a harsh freezing January snowstorm, cold slate-blue and desaturated frost tones accented by dim warm bronze palace braziers and crimson lacquer pillars, massive Han rammed-earth walls, high terraces, sweeping dark timber eaves with grey cylindrical roof tiles covered in heavy windblown snow, authentic Western Han bamboo slips, wooden tablets, and bronze artifacts (NO Ming/Qing buildings, NO Forbidden City golden tiles, NO bound paper books). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed words on plaques or banners, NO watermarks, NO borders.';

const CHARS = {
  douying:
    'A 42-year-old Western Han dynasty aristocratic Grand General and imperial kinsman man (Dou Ying), strong square resolute face, proud yet shadowed conflicted eyes, neatly trimmed dark beard and mustache, wearing an authentic Western Han black lacquered noble court cap with crimson silk chin cords, heavy deep-crimson and obsidian-black cross-collar right-lapel Han winter silk robe trimmed with dark sable fur collar and bronze-gold geometric Han cloud-scroll brocade borders',
  yuanang:
    'A 58-year-old Western Han dynasty shrewd veteran court strategist and newly appointed Grand Ceremonialist man (Yuan Ang), lean angular patrician face, sharp sly calculating eyes, neatly trimmed graying wispy beard and mustache, wearing an authentic tall black lacquered Western Han jinxian guan official cap with scarlet chin cords, sumptuous charcoal-black and muted maroon layered cross-collar right-lapel wide-sleeved Han winter silk robe with geometric Han woven trim, fox-like composed poise',
  zhongweijia:
    'A 46-year-old Western Han dynasty stern Capital Commandant official man (Commandant Jia), gaunt rigid jaw, cold wary watchful eyes, trimmed dark mustache and short beard, wearing an authentic Western Han black lacquered military-official wubian cap with subtle bronze clasp, solemn iron-grey and lacquer-black cross-collar right-lapel Han winter official robe with thick dark leather waist belt and muted crimson lapel border, tight guarded bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, cap, beard, clothing, cold snowy palace lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, cap, beard, clothing, cold snowy palace lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples despite the winter chill, startled eyes darting slightly aside, stiff parted mouth, visibly cornered and rattled.',
  broken:
    'Keep the EXACT same person, face, age, hair, cap, beard, clothing, cold snowy palace lighting, background, and framing unchanged. ONLY change the facial expression: natural slightly pale human skin tone (NEVER grey, NEVER zombie-like), eyebrows raised in deep anguish and despair, moist tearful eyes, mouth slightly parted in defeat, glistening cold sweat on brow, emotionally shattered.',
};

const RELATED = {
  chaocuo_rel_jingdi:
    'A 35-year-old Western Han dynasty Emperor man (Emperor Jing of Han, Liu Qi), refined sovereign features burdened by deep royal anxiety and silent regret, neatly trimmed dark beard, wearing an authentic Western Han imperial black lacquered court crown (tongtian guan style with subtle jade pin) and solemn obsidian-black and deep vermilion cross-collar right-lapel Han imperial winter silk robe with woven gold cloud-scroll collar trim, standing chest-up before dark red palace pillars in cold snow light',
  chaocuo_rel_chaocuo:
    'A 46-year-old Western Han dynasty upright Imperial Counsellor man (Chao Cuo), austere dignified scholarly face, clear unyielding loyal eyes, neatly trimmed dark beard, wearing formal Western Han vermilion-and-black cross-collar right-lapel court ceremonial robe (chaoyi) and black lacquered jinxian guan cap with silk chin cords, faint cold snowflakes catching on his dark robe shoulders, tragic solitary nobility',
  chaocuo_rel_denggong:
    'A 50-year-old Western Han dynasty outspoken military colonel and imperial messenger man (Colonel Deng Gong), weathered wind-chapped face, fearless righteous gaze, short salt-and-pepper beard, wearing a snow-dusted dark indigo-black Western Han cross-collar military travel robe with rough wolf-fur collar over subtle bronze-and-lacquer lamellar shoulder plates and dark cloth headwrap cap',
  chaocuo_rel_liubi:
    'A 62-year-old Western Han dynasty ambitious rebel Prince of Wu man (Liu Bi), haughty imperious weathered face, arrogant cold smirking eyes, long white-streaked full beard, wearing an opulent Western Han royal prince black-and-gold court cap and sumptuous dark crimson-and-gold brocade cross-collar right-lapel Han winter robe draped with heavy lynx fur collar in cold shadowed camp light',
};

const SCENES = {
  chaocuo_cover: [
    '16:9',
    'Monumental Western Han dynasty Weiyang Palace grand hall and twin stone que watchtowers in Chang\'an under a fierce howling January blizzard, dark timber palace eaves and massive crimson pillars positioned on the right side glowing faintly with warm bronze snow-lit braziers, vast wind-swept snow-covered stone courtyard and swirling ice-blue snowflakes occupying the left side for movie poster negative space, solemn tragic political thriller atmosphere',
  ],
  chaocuo_open_1: [
    '16:9',
    'Wide cinematic aerial shot of snow-buried Western Han dynasty Chang\'an imperial city walls and monumental elevated Weiyang Palace halls during a heavy January snowstorm, swirling pale blue blizzard winds sweeping across dark grey tiled roofs and dim distant bronze beacon fires along the frozen ramparts',
  ],
  chaocuo_open_2: [
    '16:9',
    'Wide cinematic shot inside the dimly lit Western Han Xuan Shi palace hall during a winter blizzard, dark lacquer pillars and glowing bronze braziers, a lone solemn Han minister in crimson-and-black ceremonial court robe walking silently toward a shadowed eastern side chamber behind heavy woven bamboo curtains while two shadowed figures whisper near the emperor\'s dais',
  ],
  chaocuo_open_3: [
    '16:9',
    'Dramatic solemn wide shot of snow-blanketed Chang\'an East Market square in freezing January winter dusk, dark wooden Han market eaves dusted with heavy snow, distant rows of armored Han halberd guards standing motionless in swirling snow around an empty frosted timber platform, a single discarded crimson silk Han official sash half-buried in fresh pale snow in the foreground, tragic austere mood (NO gore, NO blood splatter)',
  ],
  chaocuo_slot_0: [
    '1:1',
    'Shadowed interior of an opulent Western Han dynasty noble mansion study in Wu State during winter twilight, low black-and-red lacquered desk holding stacked bronze coins, jade bi-discs, and rolled bamboo account scrolls illuminated by a flickering bronze oil lamp, tense clandestine intrigue atmosphere',
  ],
  chaocuo_slot_1: [
    '1:1',
    'Secluded eastern side chamber (Dongxiang) of Western Han Weiyang Palace during a January blizzard, heavy red lacquer columns, dark woven screen partitions, a bronze charcoal brazier casting low amber light across cold stone floor tiles while pale blue snow blows past the high wooden lattice window',
  ],
  chaocuo_slot_2: [
    '1:1',
    'Freezing snow-swept Western Han dynasty Chang\'an East Market thoroughfare under overcast grey-blue winter skies, dark rammed-earth arches and snow-laden timber eaves, an official Han lacquer horse-drawn carriage halted on frosted cobblestones surrounded by winter mist and swirling snow',
  ],
  chaocuo_slot_3: [
    '1:1',
    'Grand snow-dusted stone steps and colossal vermilion timber colonnade outside Western Han Weiyang Palace hall at cold winter dusk, tall bronze tripod braziers burning against slanting blizzard wind, footprints leading up the frosted imperial stairs toward the silent closed palace doors',
  ],
  chaocuo_ev_wuli: [
    '1:1',
    'Detailed overhead close-up on a dark Western Han lacquered desk illuminated by cold winter window light and dim oil lamp: two unrolled bundles of aged bamboo slips tied with hemp cords alongside three glinting ancient Western Han gold bullion ingots (wuzhu-era gold cakes) and a dark lacquer seal box, abstract unreadable ink brush strokes only, STRICTLY NO legible characters',
  ],
  chaocuo_ev_edict: [
    '1:1',
    'Detailed overhead close-up on a black-and-red Western Han lacquered palace table: an unrolled pale bamboo court diary scroll resting beside an authentic Western Han bronze diplomatic tally staff (fujie) adorned with aged crimson yak-tail tassels and a carved wooden dispatch tablet stamped with red clay sealing impression (fengni), abstract unreadable strokes only, STRICTLY NO legible text',
  ],
  chaocuo_ev_deng: [
    '1:1',
    'Detailed overhead close-up on a dark wooden imperial historian desk dusted with fine winter frost: an unrolled weathered bamboo military dispatch scroll bound with dark hemp twine beside a neatly tied dark bamboo memorial slip bundle sealed with a small round terracotta-red clay sealing lump (fengni) and an ancient bronze military pass tally token, bronze oil lamp glowing softly, abstract unreadable ink traces only, STRICTLY NO red cross marks, STRICTLY NO legible Chinese characters',
  ],
  chaocuo_end_truth: [
    '16:9',
    'Cinematic wide shot inside the solemn Western Han Imperial Historian archive hall (Shiqu Pavilion) at cold winter dawn after a snowstorm, shafts of pale clear ice-gold morning sunlight piercing high lattice windows onto a long black lacquer desk where fresh unrolled bamboo chronicle scrolls sit neatly beside an inkstone and upright bronze brush holder, fresh white snow blanketing the silent palace rooftops outside, dignified austere historical justice',
  ],
  chaocuo_end_curved: [
    '16:9',
    'Cold bleak wide shot of Western Han Chang\'an East Market and palace avenue buried under thick untouched white January snow under a flat steel-grey sky, massive closed dark lacquer palace gates in the distance, swirling windblown snow erasing all footprints across the silent empty stone road, oppressive chilly irony',
  ],
  chaocuo_end_scapegoat: [
    '16:9',
    'Desolate snow-swept Western Han palace outer avenue outside Weiyang Palace at freezing dusk, a lone solitary Han noble general in dark fur-trimmed winter cloak walking away head bowed through blowing blizzard snow while towering snow-covered palace rooftops stand cold and unmoved behind him, bleak desaturated slate-blue palette',
  ],
  chaocuo_end_sealed: [
    '16:9',
    'Dim icy interior of the Western Han stone-walled imperial archive vault (Shiquge), towering dark timber racks filled with hemp-tied bundles of bamboo slips sealed with clay impressions, a cold blue beam of winter light catching drifting dust over a newly locked black-and-red lacquer archive chest',
  ],
  chaocuo_end_partial: [
    '16:9',
    'Half-open heavy dark timber lattice doors of a Western Han palace archive chamber looking out onto a howling blue-grey January blizzard courtyard, completely bare plain dark rammed-earth and lacquer timber interior wall on the left (STRICTLY NO hanging banners, NO wall scrolls, NO plaques, NO text anywhere), scattered unrolled blank bamboo slips on a low black lacquer desk beside a single flickering bronze lamp, melancholic unresolved winter atmosphere',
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
  const calmName = `chaocuo_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`chaocuo_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 CHAOCUO ART ASSETS READY!');
