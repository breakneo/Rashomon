/**
 * 稗官公案（新 4 阶）《乌盆记（定远窑主奇冤）》专属北宋嘉祐元年深秋冷雨写实古风美术批量生成脚本（统一 wpj_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：北宋 · 嘉祐元年深秋（公元 1056 年）濠州定远县赵家黑窑与东京开封府公堂，深秋冷雨（autumn-rain），
 *   冷青灰秋雨、黑窑冷灰焦烟与公堂暖琥珀蜂蜡烛光强烈对比；
 *   严守北宋庶民与官差服饰规制（男子北宋布裹头巾/巾帻、交领右衽粗布短褐或直裰长衫，妇人北宋低盘髻木簪素布衫裙，
 *   官员北宋展脚长翅幞头与圆领绛紫公服；严禁清代剃发留辫、明代乌纱帽、玻璃煤油灯、西方木槌、现代物件及任何可读汉字/牌匾）。
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、北宋服饰、光影与背景一致。
 * - 原始图落盘 art/raw2/wpj_*.jpg，自动用 macOS sips 规范压缩至 public/art/wpj_*.jpg。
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
  'Cinematic historical drama film still, photorealistic oil-ink tinted portrait photography, Northern Song dynasty China (1056 CE, Jiayou reign, Dingyuan County and Kaifeng Prefecture) during a cold dreary late-autumn rainstorm at night, cold slate-blue autumn rain streaks and wet dark grey clay courtyard visible through carved Song timber lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, weathered dark Song wood pillars and plain bare lime-washed plaster wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Northern Song dynasty 1056 CE hairstyles and attire (authentic Song wrapped cloth headscarves toujin or cloth caps futou for men with full natural hair — STRICTLY NO Qing dynasty shaved forehead, STRICTLY NO braided queue pigtail, NO Ming wushamao, NO modern clothes, NO glasses, NO glass kerosene lamps). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic painterly ink-oil photography, Northern Song dynasty China (1056 CE, Jiayou reign, Dingyuan County rural black-pottery kiln yard and Kaifeng Prefecture judicial hall) in cold pouring late-autumn night rain, authentic Northern Song timber-and-grey-brick vernacular architecture with upturned curved dark clay tile eaves, weathered rammed-earth and brick dome pottery kilns, wet cobblestones and muddy puddles, warm glowing amber beeswax pillar candles and plain translucent oiled-paper traditional Chinese lanterns contrasting against cold slate-blue autumn rain mist and dark kiln smoke (STRICTLY NO modern buildings, NO electric lights, NO glass kerosene hurricane lamps, NO glass chimneys, NO power lines, NO modern clothes, NO Qing braided queues, NO Western judge gavel). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed hall plaques (leave all lintels, doors, lanterns, banners, and walls 100% blank plain bare wood or stone), NO couplets, NO wall scrolls with characters, NO watermarks, NO borders.';

const CHARS = {
  zhangbiegu:
    'A 58-year-old Northern Song dynasty Dingyuan rustic straw-sandal cobbler elder man (Zhang Biegu), deeply weathered tanned lined face with grizzled short beard and mustache, shrewd earnest dark eyes full of humble folk grit, wearing a plain faded brown-grey Song dynasty wrapped cloth headscarf (toujin) covering full graying hair (STRICTLY NO shaved forehead, NO Qing queue), dressed in a rain-dampened coarse ash-brown hemp cross-collar Northern Song peasant short tunic (duanhe) with a worn braided straw cord draped over one shoulder, humble stubborn Song commoner craftsman bearing',
  zhaoda:
    'A 43-year-old Northern Song dynasty Dingyuan black-pottery kiln owner man (Zhao Da / Zhao Heizi), thickset rugged sun-darkened face with heavy dark brows, coarse dark stubble beard, fierce calculating shrewd eyes, and a faint healed kiln-burn scar near his wrist cuff, wearing a coarse charcoal-black Song dynasty cloth headband/wrapped scarf (toujin) over thick black hair (STRICTLY NO shaved forehead, NO Qing queue), dressed in a soot-smudged dark brown-black coarse linen cross-collar Northern Song workman jacket with rolled sleeves and broad woven cloth waist belt, intimidating ruthless rural kiln master bearing',
  zhaolishi:
    'A 40-year-old Northern Song dynasty rural kiln-keeper wife woman (Zhao Lishi), pale worn anxious face with faint dark circles under apprehensive sorrowful eyes and trembling restraint, authentic Northern Song commoner woman hairstyle with dark hair neatly tied into a low chignon secured by a simple plain wooden hairpin (no ornate palace jewelry), wearing a muted slate-blue and faded grey-green coarse linen Northern Song cross-collar jacket and pleated skirt (Song shanqun), fearful conscience-troubled Song housewife bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard/hairstyle, Northern Song dynasty headscarf/hairpin, Northern Song attire, cold autumn rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard/hairstyle, Northern Song dynasty headscarf/hairpin, Northern Song attire, cold autumn rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, natural skin tone, beard/hairstyle, Northern Song dynasty headscarf/hairpin, Northern Song attire (clean and unchanged, do NOT paint white smears onto clothes), cold autumn rain and warm candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained expression of grief and defeat, eyebrows furrowed and raised inward in distress, moist glistening tear-filled eyes with realistic natural tear tracks on cheeks (STRICTLY NO bright red eyes, NO pink eyelids, NO bloodshot horror makeup, keep whites of eyes natural), mouth slightly parted in trembling despair, subtle beads of cold sweat on forehead, emotionally shattered.',
};

const RELATED = {
  wpj_rel_liushichang:
    'A 38-year-old Northern Song dynasty prosperous Huizhou silk merchant man (Liu Shichang), refined honest weary face with neat dark mustache and chin beard, wearing an authentic Northern Song black gauze folded scholar-merchant cloth cap (Song zijing headscarf cap over full hair, STRICTLY NO Qing queue), dressed in a rain-spattered deep indigo fine silk cross-collar Northern Song traveling robe (zhiduo) with a dark oiled-cloth rain cape draped over his shoulders and a dark blue woven cloth bundle strap across his chest, standing inside a dim Song hall lit ONLY by a single plain open-flame beeswax pillar candle in a low stoneware saucer on a low side table (100% bare dark wooden pillar and plain bare plaster wall behind him, STRICTLY NO wall lamp, NO glass lamp, NO kerosene lamp, NO glass chimney, NO hanging lantern anywhere on the walls), respectable upright Song traveling merchant bearing',
  wpj_rel_liusheng:
    'A 49-year-old Northern Song dynasty loyal elderly merchant manservant man (Liu Sheng), earnest weathered humble face with graying wispy mustache and anxious watchful eyes, wearing a plain faded dark grey Song wrapped peasant cloth headscarf (toujin over full hair, STRICTLY NO Qing queue), dressed in a soaked coarse dark blue-grey Song hemp servant short jacket with cloth belt and damp hemp travel wrap over his shoulders, faithful hardworking Song travel retainer bearing',
  wpj_rel_husi:
    'A 35-year-old Northern Song dynasty rural black-pottery kiln firing laborer man (Hu Si), lean soot-smudged honest face with wide uneasy eyes and rough stubble, wearing a worn dark grey cotton cloth kerchief tied around his head (Song peasant headscarf over full black hair, STRICTLY NO Qing queue), dressed in an ash-dusted rough ochre-brown hemp cross-collar Northern Song kiln laborer tunic, anxious intimidated Song workman bearing',
  wpj_rel_baozheng:
    'A 57-year-old Northern Song dynasty high court magistrate official man (Bao Zheng, Prefect of Kaifeng), dignified stern deeply sun-bronzed upright face with thick resolute dark brows, piercing incorruptible eyes, and long neat graying beard (realistic historical human face, STRICTLY NO theatrical opera makeup, NO painted crescent moon on forehead), wearing an authentic Northern Song black silk official hat with two long straight horizontal stiff wings (Song zhanjiao futou) and a formal deep crimson-purple Song dynasty round-collar official court robe (gongfu) with carved dark jade waist belt, solemn majestic Song jurist presence',
};

const SCENES = {
  wpj_cover: [
    '16:9',
    'Atmospheric wide cinematic view of a Northern Song dynasty rural black-pottery kiln yard (Dingyuan County, 1056 CE) under cold pouring late-autumn rain at night: a looming weathered grey-brick dome pottery kiln rising on the right side with faint ominous dark smoke and dim orange ember glow leaking from its mud-sealed furnace door, rain-slicked muddy courtyard holding a solitary thick glossy-dark coarse black-glazed earthenware basin (wupen) collecting cold rainwater beside wet wooden pottery racks and a plain amber oiled-paper lantern under dark timber eaves (STRICTLY NO characters on lantern or walls, zero plaques), cold slate-blue autumn rain mist leaving moody dark negative space on the left side for cinematic poster composition',
  ],
  wpj_open_1: [
    '16:9',
    'Dramatic wide cinematic shot outside a lonely Northern Song dynasty rural pottery kiln compound on a muddy countryside road in pouring late-autumn rain at night (1056 CE): two weary Song traveling silhouettes (a merchant and his servant wearing woven bamboo rain hats and oiled rain cloaks, carrying heavy cloth-wrapped luggage bundles — STRICTLY NO Qing queues) knocking at a dark wet wooden courtyard gate beneath a single dim flickering plain oiled-paper lantern, towering dark brick pottery kiln dome and skeletal autumn trees silhouetted in cold blue rain mist (STRICTLY NO text, NO signage)',
  ],
  wpj_open_2: [
    '16:9',
    'Haunting wide cinematic shot of a Northern Song dynasty black-pottery dome kiln furnace in pouring late-autumn night rain: a thick freshly plastered wet mud seal clamped shut across the heavy brick kiln door while eerie greasy dark grey smoke curls violently from the stone chimney into the slate-blue rainstorm, faint sinister orange firelight glowing through tiny cracks in the mud seal, beside a dark timber shed where a single newly fired heavy matte-black earthenware basin sits cooling on a rough wooden plank in the damp mist (STRICTLY NO people, STRICTLY NO text)',
  ],
  wpj_open_3: [
    '16:9',
    'Solemn unoccupied cinematic wide shot inside the Northern Song dynasty Kaifeng Prefecture judicial courtroom at night during cold autumn rain (STRICTLY NO people): tall dark weathered Song timber columns, completely bare plain dark wood lintels with ZERO plaques or wall scrolls, a long dark lacquered Song magistrate bench lit by tall burning amber beeswax pillar candles in simple bronze candlesticks, holding in the center of the bench a heavy rough black-glazed earthenware basin (wupen) on a hemp mat beside a plain flat rectangular dark hardwood Chinese magistrate desk block (jingtangmu, STRICTLY NO Western hammer or gavel), stacked blank rolled Song paper scrolls, and a bronze inkstone, cold slate-blue autumn rain visible beyond dark wooden lattice doors',
  ],
  wpj_slot_0: [
    '1:1',
    'Dim moody unoccupied interior of a humble Northern Song dynasty kiln-yard back guest room during a heavy late-autumn night rainstorm (STRICTLY NO people): weathered dark timber walls and plain clay-plaster masonry, a rough wooden table lit by a single flickering beeswax candle in a low stoneware saucer holding a dark coarse clay wine ewer and two overturned coarse stoneware bowls with dark herbal wine spilled across the wood beside a damp folded indigo silk travel cloak, cold blue rain streaking outside a small wooden lattice window (STRICTLY NO text, NO glass lamps)',
  ],
  wpj_slot_1: [
    '1:1',
    'Tense ominous unoccupied close architectural view of the heavy brick arched furnace mouth of a Northern Song dynasty No.2 black-pottery kiln during a cold autumn night rainstorm (STRICTLY NO people): fresh wet clay sealing mud smeared hastily over the furnace bricks with angry orange embers glowing through narrow fissures, wet dark charcoal ash, half-burned firewood, and cold rain puddles pooled across the muddy threshold, faint oily dark smoke drifting into pouring blue rain (STRICTLY NO text)',
  ],
  wpj_slot_2: [
    '1:1',
    'Gloomy overcast late-autumn daytime street view outside a small Northern Song dynasty rural town pawnshop counter and roadside straw-sandal stall under cold drizzle (STRICTLY NO people, STRICTLY NO inscribed shop signboards or hanging banners with characters — keep all wood eaves and counters 100% plain bare weathered wood): a dark wooden shop counter holding three folded bolts of luminous pale ivory-white Huzhou silk fabric beside a string of antique bronze square-hole Song coins, while on a wet stone stoop in the foreground rest several hand-woven rustic straw sandals beside a single heavy dark black-glazed earthenware basin (STRICTLY NO text, NO characters)',
  ],
  wpj_slot_3: [
    '1:1',
    'Solemn dramatic unoccupied close view of a Northern Song dynasty Kaifeng Prefecture official courtroom evidence bench at night lit by warm flickering beeswax pillar candles in bronze candlesticks (STRICTLY NO people, STRICTLY NO pottery kilns outside — beyond the open wooden lattice doors is only a rain-swept stone prefectural courtyard and dark tiled yamen eaves, STRICTLY NO plaques, STRICTLY NO Western gavel): in the center of the dark lacquered bench sits a heavy coarse dark black-glazed earthenware basin on a woven hemp mat, flanked on the left by a sleek flat low rectangular dark hardwood Chinese magistrate desk block (jingtangmu, flat rectangular bar, NOT a cube), an opened plain dark cloth cosmetic box revealing a hidden sewn false bottom lining, and three neatly rolled 100% blank plain aged Song paper scrolls tied with hemp cord (STRICTLY NO flat books with title boxes, STRICTLY NO ink characters or labels anywhere)',
  ],
  wpj_ev_basin: [
    '1:1',
    'Detailed overhead studio close-up on a dark Northern Song wooden judicial inspection table lit ONLY by warm amber beeswax candlelight (STRICTLY NO glass lamp, NO kerosene lamp): a heavy broken-rim thick black-glazed coarse stoneware basin (wupen) showing a small freshly scraped patch on its inner dark glaze exposing dark ash-grey clay embedded with tiny stark pale-white calcined bone splinters, resting beside a small woven bamboo sieve tray holding fine dark grey kiln charcoal ash mixed with tiny pale bone shards and dark greasy soot clumps, stark Northern Song forensic inspection proof (STRICTLY NO legible text, NO characters, NO letters, NO numbers)',
  ],
  wpj_ev_silk: [
    '1:1',
    'Detailed overhead studio close-up on a dark Northern Song wooden judicial desk under warm beeswax candlelight: a folded bolt of fine luminous pale cream Huzhou silk fabric with a neatly snipped corner edge, placed beside two aged yellowed Song dynasty mulberry-paper official travel-pass and pawnshop stub sheets bearing faint abstract unintelligible vertical ink brush strokes and crimson wax-ink square official stamp impressions (STRICTLY NO legible Chinese characters, NO English letters, NO numbers, NO glass lamps)',
  ],
  wpj_ev_tally: [
    '1:1',
    'Detailed overhead studio close-up on a dark Northern Song wooden judicial table under warm beeswax candlelight: three rustic physical evidence items arranged on dark hemp cloth — a notched split-bamboo wooden debt tally stick bearing an aged red thumbprint mark, a pair of neatly woven rustic straw sandals, and a torn mud-spattered indigo-blue cloth bundle corner stained with dark brown herbal wine blotches and dried rust-red blood spots (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  wpj_end_truth: [
    '16:9',
    'Solemn uplifting cinematic wide shot of the Northern Song dynasty Kaifeng Prefecture courtyard and traditional upturned dark grey tile roofs at crisp golden dawn right after a cold late-autumn rain clears: warm sunrise rays breaking through parting slate clouds onto wet stone flagstones and autumn leaves, while in the foreground on a dark Song timber bench sits the heavy black-glazed earthenware basin neatly wrapped in clean white hemp cloth beside a neatly rolled crimson-tied Song judicial scroll, an official bronze seal box, and extinguished beeswax candles (STRICTLY NO modern buildings, NO plaques, NO text)',
  ],
  wpj_end_scapegoat: [
    '16:9',
    'Bleak rain-soaked Northern Song dynasty muddy rural road outside a plain bare grey-brick prefecture prison wall in dreary cold late-autumn rain (walls and timber gate 100% plain bare grey brick and dark wood, STRICTLY NO stone plaque, NO text, NO Qing queues): a lone haggard middle-aged Northern Song woman in soaked faded grey-blue linen garments wearing a heavy wooden cangue led away into cold rain mist by two Northern Song yamen bailiffs in dark cloth headscarf caps and oiled rain cloaks, while in the misty distance a dark brick dome pottery kiln sends up a thin smug wisp of smoke',
  ],
  wpj_end_curved: [
    '16:9',
    'Oppressive dim interior of a Northern Song dynasty judicial chamber under relentless late-autumn rain (STRICTLY NO people, STRICTLY NO Western judge gavel, NO plaques, NO text): on a dark wooden magistrate bench, neatly tied blank official paper scrolls sealed with heavy dark red wax sit undisturbed beside a closed bronze seal box and a flat rectangular dark hardwood Chinese desk block, while on the cold wet stone floor outside the half-open lattice door lie shattered dark black-glazed earthenware basin shards half-submerged in muddy rainwater',
  ],
  wpj_end_sealed: [
    '16:9',
    'Cold dim Northern Song dynasty Kaifeng Prefecture archive vault at dreary rainy twilight: a heavy iron-clasped dark camphorwood document chest tightly bound with rough hemp rope and blank aged mulberry-paper seal strips pushed deep into shadowy timber shelving beside a dusty cloth-wrapped black earthenware basin, while a freshly snuffed beeswax candle sends up a thin curling wisp of white smoke on a bare dark wooden desk in the foreground, haunting unresolved Northern Song mystery (STRICTLY NO text, NO plaques)',
  ],
  wpj_end_partial: [
    '16:9',
    'Half-open dark carved Northern Song wooden lattice doors of an unoccupied judicial hall looking out over a misty rain-swept wet stone courtyard and autumn bare branches at cold twilight (STRICTLY NO people, STRICTLY NO glass lamps, NO plaques, NO wall scrolls): inside the foreground a dark wooden judicial desk holding the heavy black-glazed earthenware basin, a torn indigo cloth corner, and scattered blank paper scrolls resting half in warm amber beeswax candlelight and half in deep cold slate-blue rain shadow',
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
  const calmName = `wpj_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`wpj_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 WUPENJI ART ASSETS READY!');
