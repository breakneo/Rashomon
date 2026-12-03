/**
 * 卷宗捌《两淮盐引泄密案》专属写实古风美术批量生成脚本（统一 c8_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 严格对齐清代乾隆三十三年五月（1768年盛夏）扬州两淮盐运司与京师军机处光色，严禁雪夜
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、清代官服、背景一致
 * - 原始图落盘 art/raw2/c8_*.jpg，自动用 macOS sips 规范压缩至 public/art/c8_*.jpg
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
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.slice('--only='.length).split(',').filter(Boolean)) : null;
const MODELS = ['gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'];

const PORTRAIT_STYLE =
  'Cinematic historical drama film still, photorealistic portrait photography, Qing dynasty Qianlong era midsummer May 1768 Beijing Grand Council and Yangzhou salt bureau hall, sultry warm golden-amber summer late afternoon sunlight and flickering candle key light, subtle humid summer heat haze glow, rich warm dark rosewood interior shadow background with soft vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Qing dynasty 18th-century summer official costume and hairstyle (NO winter fur, NO snow). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with words, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Qing dynasty Qianlong era midsummer May 1768 Yangzhou Grand Canal salt bureau and Beijing Forbidden City Grand Council, hot sultry golden summer sunlight, warm amber dust motes, humid summer haze and dramatic chiaroscuro candlelight, rich 35mm film grain and authentic 18th-century Qing architectural detail (STRICTLY NO snow, NO winter, NO frost). STRICTLY NO text, NO Chinese characters, NO readable calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const CHARS = {
  pufu:
    'A 56-year-old Qing dynasty Manchu senior salt commissioner man, slightly plump round smooth face, narrow nervous shrewd eyes, thin neatly trimmed mustache, wearing an authentic Qing dynasty summer conical bamboo official hat (liangmao) with red silk tassels and blue finial knob, dressed in a deep navy-blue Qing summer silk gauze official robe with subtle embroidered rank badge on chest and amber court beads (chaozhu), faintly glistening forehead in summer heat, sly yet uneasy bureaucratic demeanor',
  gaoheng:
    'A 51-year-old Qing dynasty high-ranking Manchu aristocratic Imperial Household Minister and brother-in-law to the Emperor, sharp hawk-like noble face, piercing cold eyes, aquiline nose, neatly groomed short dark-graying mustache and goatee, wearing an authentic Qing dynasty summer conical official hat (liangmao) with red silk tassels, coral-red finial knob, and peacock feather plume trailing behind, dressed in an opulent dark aubergine-black Qing summer silk gauze official robe with gold-threaded motif and jade-green court beads (chaozhu), arrogant calculating composure',
  lujianzeng:
    'A 76-year-old Qing dynasty renowned Jiangnan scholar-official and retired Lianghuai Salt Controller man, lean dignified scholarly face with deep thoughtful wrinkles, long silver-white wispy beard and mustache, weary intelligent eyes, traditional Qing shaved forehead with gray braided queue neatly tucked behind, bareheaded (no official hat, retired scholar style), wearing an understated slate-gray Qing summer linen scholar long gown (changshan) with dark sleeveless vest (magua), holding a folded paper fan edge near chest, restrained melancholic integrity',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard, exact headwear (never remove or alter the hat), clothing, lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard, exact headwear (MUST keep the exact same conical red-tasseled official hat and peacock feather plume intact on his head, do NOT remove the hat), clothing, lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of hot nervous sweat on forehead and temples beneath the hat brim, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, beard, exact headwear (never remove or alter the hat), clothing, lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in sweat, emotionally shattered.',
};

const RELATED = {
  c8_rel_qianlong:
    'A 57-year-old Qing dynasty Emperor (Emperor Qianlong) in midsummer 1768, regal sharp commanding face, refined imperial features, neat dark mustache and short imperial goatee, wearing an authentic Qing dynasty imperial summer conical crown hat with gold filigree and pearl finial, dressed in a bright imperial yellow Qing summer silk gauze dragon robe with intricate gold dragon embroidery and pearl court beads (chaozhu), golden midsummer Forbidden City hall light',
  c8_rel_jiyun:
    'A 44-year-old Qing dynasty Hanlin Academy scholar-official man (Ji Yun / Ji Xiaolan), clever witty slightly full scholarly face, bright perceptive eyes, neat black mustache and short beard, wearing a Qing summer conical bamboo official hat with red silk tassels and crystal finial, dressed in a dark indigo-blue Qing summer silk official robe with bird rank badge and dark wooden court beads, warm Beijing summer study window light',
  c8_rel_youbashi:
    'A 48-year-old Qing dynasty upright imperial Salt Censor man (You Bashi), resolute angular face, sharp determined eyebrows and honest stern gaze, neat short black beard, wearing a Qing summer conical official hat with red silk tassels, dressed in a dark teal-blue Qing summer gauze official robe with court beads, warm midsummer Yangzhou government hall sunlight',
  c8_rel_mingde:
    'A 55-year-old Qing dynasty Provincial Governor of Jiangsu man (Mingde), weathered stern authoritative face, graying short beard and firm jaw, wearing a Qing summer conical official hat with coral-red finial and red silk tassels, dressed in a deep midnight-blue Qing summer official robe with court beads, dramatic warm late-afternoon courtyard sunlight and shadow',
};

const SCENES = {
  c8_cover: [
    '16:9',
    'Qing dynasty Qianlong era midsummer sunset over Yangzhou Grand Canal and the grand Lianghuai Salt Administration yamen compound on the right side, ornate dark-tiled upturned eaves glowing with warm amber lanterns amid lush green weeping willows and ornate wooden pleasure boats moored along shimmering golden canal water, wide expansive sultry amber-purple summer twilight sky and hazy canal expanse on the left for movie poster composition, opulent yet ominous mood, NO readable plaques or text',
  ],
  c8_open_1: [
    '16:9',
    'High aerial cinematic wide shot of Qing dynasty Yangzhou Grand Canal in hot midsummer May golden hour, bustling wooden salt transport barges and ornate canal boats lined along white-walled black-tiled riverside mansions, lush green weeping willow trees and warm hazy golden summer dust in the air, prosperous yet tense atmosphere',
  ],
  c8_open_2: [
    '16:9',
    'Qing dynasty wealthy Yangzhou courtyard mansion being raided at sultry golden dusk, heavy red lacquered wooden double gates flung wide open, silhouettes of Qing guards with polearms casting long shadows across sun-baked stone courtyard tiles, overturned empty wooden treasure chests and a smoking bronze brazier with burnt paper ash in the foreground, ominously emptied house',
  ],
  c8_open_3: [
    '16:9',
    'Close-up cinematic still life on a dark rosewood Qing Grand Council desk on a hot summer night, a thick thread-bound aged paper ledger book with blank red bookmark strips, folded blank aged bank draft papers, and a singed unaddressed kraft paper envelope with broken red wax seal spilling a pinch of dry tea leaves and coarse white salt crystals beside a flickering brass candle and bronze ice-cooling vessel, zero legible characters',
  ],
  c8_slot_0: [
    '1:1',
    'Interior of Qing dynasty Yangzhou Lianghuai Salt Administration treasury warehouse in midsummer afternoon, slanted hot golden sunbeams cutting through high wooden lattice windows illuminating dusty air, towering stacks of coarse burlap salt sacks and shelves of thread-bound ledger books, NO text on walls or books',
  ],
  c8_slot_1: [
    '1:1',
    'Qing dynasty Yangzhou Pingshan Hall midsummer lakeside pavilion overlooking blooming green lotus pond and weeping willows in warm late afternoon sunlight, carved rosewood table inside with blue-and-white porcelain tea cups, open brocade gift box with jade ornament, and wooden abacus, quiet decadent secrecy',
  ],
  c8_slot_2: [
    '1:1',
    'Exterior and half-open doorway of the Qing dynasty Grand Council duty room (Junjichu) beside red palace walls in Beijing Forbidden City during hot midsummer afternoon, shimmering summer heat light on courtyard flagstones, yellow silk imperial dispatch tube and vermilion brush resting on an interior desk, hushed imperial tension, NO plaques with words',
  ],
  c8_slot_3: [
    '1:1',
    'Ransacked Qing dynasty scholar study inside a Yangzhou mansion at warm twilight, carved rosewood bookshelves mostly emptied, an overturned bronze brazier spilling charred black paper ash across stone floor, hot summer breeze fluttering sheer window gauze and willow leaves outside',
  ],
  c8_ev_ledger: [
    '1:1',
    'Detailed overhead close-up shot of an opened aged Qing dynasty yellow-paper thread-bound salt treasury ledger book on a dark rosewood desk, narrow red paper bookmark tabs and abstract unreadable vermilion and black ink brush marks (STRICTLY NO legible Chinese characters or letters), resting beside a polished dark wooden abacus and brass paperweight under warm amber candlelight',
  ],
  c8_ev_bribe: [
    '1:1',
    'Detailed overhead close-up shot of folded aged Qing dynasty native bank remittance slips with only abstract blurred red seal stamp patterns (NO readable characters), placed beside an open dark red velvet brocade box containing gleaming silver sycee ingots and a carved translucent white jade pendant on a rosewood table under warm amber lamp light',
  ],
  c8_ev_teasalt: [
    '1:1',
    'Detailed overhead close-up shot of a charred-edge blank Qing dynasty kraft paper envelope with a cracked dark-red sealing wax stamp, spilling a small pinch of dried curled green tea leaves and a small pile of sparkling coarse white salt crystals onto a dark lacquered wooden desk beside gray fire-brazier ash, dramatic warm candlelight, STRICTLY NO writing or characters',
  ],
  c8_end_truth: [
    '16:9',
    'Crisp radiant midsummer morning sunlight flooding the grand marble courtyard of Beijing Forbidden City, golden sunbeams clearing away the summer haze, a Qing dynasty Grand Council clerk seen from behind carrying a sealed yellow-silk imperial memorial dossier walking calmly toward the sunlit crimson palace gate, solemn justice restored',
  ],
  c8_end_scapegoat: [
    '16:9',
    'Harsh blinding midsummer midday sunlight on a dusty dirt imperial highway outside Yangzhou city wall, a lone wooden prisoner cart escorted by guards rolling away into shimmering heat dust while grand aristocratic crimson-walled mansions stand untouched and serene in the hazy background, bitter ironic contrast',
  ],
  c8_end_curved: [
    '16:9',
    'Lavish midsummer evening banquet aboard ornate lantern-lit Qing pleasure barges drifting on Yangzhou Grand Canal, warm red silk lanterns and lush willows reflected in dark stagnant summer water beneath a heavy hazy amber sky, gilded decadence hiding corruption',
  ],
  c8_end_sealed: [
    '16:9',
    'Dim stuffy Qing dynasty Grand Council archive room at hot summer dusk, thick stacks of paper case dossiers tied with yellow silk ribbons locked deep inside a tall dark sandalwood cabinet, a burnt-down candle on a desk sending a thin wisp of smoke into warm stagnant amber air',
  ],
  c8_end_partial: [
    '16:9',
    'Half-open carved crimson wooden doors of Yangzhou Salt Administration hall in fading midsummer sunset light, long golden shadows stretching over stone steps where a few half-burnt blank ledger pages blow lazily in the warm evening wind, haunting unfinished tension',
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
  if (refImagePath && fs.existsSync(refImagePath)) {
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
  const calmName = `c8_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`c8_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 CASE-8 ART ASSETS READY!');
