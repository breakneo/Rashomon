/**
 * 稗官公案（新 5 阶）《沈小霞相会出师表》专属明代嘉靖三十六年隆冬飞雪写实古风美术批量生成脚本（统一 sxx_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：明 · 嘉靖三十六年冬（公元 1557 年）塞北保安州风雪驿道与京师顺天府公堂，飞雪（snow），
 *   冷钢蓝冬雪朔风与暖琥珀蜂蜡烛光强烈对比；
 *   严守明代服饰规制（官员明代乌纱帽圆领补服/飞鱼曳撒、幕僚明代黑纱方巾藏青直身长袍、差官明代黑色毡帽皂隶圆领公服、
 *   侠士明代布网巾深灰云纹棉袍、妇人明代冬袄比甲马面裙；严禁清代剃发留辫/顶戴花翎、玻璃煤油灯、现代路灯、西方木槌、
 *   画面任何可读汉字/牌匾/水印及 broken 表情充血红眼）。
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、明代服饰、光影与背景一致。
 * - 原始图落盘 art/raw2/sxx_*.jpg，自动用 macOS sips 规范压缩至 public/art/sxx_*.jpg。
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
  'Cinematic historical drama film still, photorealistic painterly ink-oil portrait photography, Ming dynasty China (1557 CE, Jiajing 36th year winter, Baoan Prefecture and Beijing Shuntian Prefecture courtroom) during a heavy freezing winter snowstorm at night, cold steel-blue falling snowflakes visible through carved dark Ming wooden lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, weathered dark Ming timber pillars and 100% plain bare plaster wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Ming dynasty 1557 CE hairstyles and winter attire (men have FULL natural hair hidden under authentic Ming black gauze hats, scholar square caps fangjin, felt caps, or cloth headbands — STRICTLY NO Qing dynasty shaved forehead, STRICTLY NO braided queue pigtail, STRICTLY NO Qing conical hat with red tassel or finial button, NO modern clothes, NO glasses, NO glass kerosene lamps, NO wall lanterns). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic painterly ink-oil photography, Ming dynasty China (1557 CE, Jiajing 36th year winter, northern frontier Baoan Prefecture snow-covered post station road and Beijing Shuntian Prefecture judicial hall) during heavy winter snowfall at night, authentic Ming dynasty timber-and-grey-brick architecture with thick snow piled on dark curved grey clay tile roofs and stone eaves, warm glowing amber beeswax pillar candles in simple bronze candlesticks and plain blank oiled-paper traditional Ming lanterns contrasting against freezing steel-blue snowstorm mist (STRICTLY NO modern buildings, NO electric streetlights, NO glass kerosene hurricane lamps, NO glass chimneys, NO power lines, NO modern clothes, NO Qing dynasty shaved heads or braided queues, NO Qing conical hats, NO Western judge gavel). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed hall plaques (leave all lintels, doors, lanterns, banners, scrolls, and walls 100% blank plain bare wood, stone, or blank aged paper), NO couplets, NO wall scrolls with legible characters, NO watermarks, NO borders.';

const CHARS = {
  zhangqian:
    'A 36-year-old Ming dynasty northern frontier yamen escort runner officer man (Zhang Qian), weathered wind-chapped sharp-featured face with thin sly mustache and wary restless eyes, wearing an authentic Ming dynasty black round-crown brimmed felt yamen bailiff cap (Ming zaoli felt cap over full black hair, STRICTLY NO Qing red-tassel conical hat, NO shaved forehead, NO queue), dressed in a snow-dusted dark navy-blue Ming dynasty round-collar yamen bailiff winter padded uniform robe (Ming yuanling zaoli gown) fastened with a dark leather waist belt and plain brass waist token (no text on token), nervous slick Ming yamen runner bearing',
  zhouwenxian:
    'A 46-year-old Ming dynasty senior governor legal secretary advisor man (Zhou Wenxian), lean pale calculating face with thin cold eyes, arched brows, and neatly trimmed long Ming scholar mustache and three-tuft chin beard, wearing an authentic Ming dynasty tall black silk gauze square scholar cap (Ming Sifang Pingdingjin / fangjin over full hair, STRICTLY NO Qing shaved forehead, NO queue, NO Qing conical hat), dressed in a refined dark slate-navy Ming dynasty cross-collar silk winter robe (Ming zhishen / daopao) with dark fur-trimmed collar lining, frosty poised ruthless Ming bureaucratic strategist bearing',
  jiashi:
    'A 40-year-old Ming dynasty former Jinyiwei guard turned Beijing art-shop chivalrous warrior man (Jia Shi), strong resolute square-jawed face with weathered northern complexion, neat short dark beard, and steady watchful righteous eyes, wearing an authentic Ming dynasty dark grey-brown woven cloth hair-net cap and plain folded felt winter cap over full black hair (STRICTLY NO Qing shaved forehead, NO queue), dressed in a worn heavy charcoal-grey Ming dynasty cross-collar quilted winter robe (Ming cotton padded pao) with subtle tonal cloud-pattern brocade embroidery near the cuffs and dark sash, holding the top of a plain dark ebony scroll tube near his chest, calm stoic Ming chivalrous swordsman bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, beard/hairstyle, Ming dynasty hat/cap, Ming dynasty winter robe, cold snowstorm and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, beard/hairstyle, Ming dynasty hat/cap, Ming dynasty winter robe, cold snowstorm and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, natural skin tone, beard/hairstyle, Ming dynasty hat/cap, Ming dynasty winter robe (clean and unchanged, do NOT paint white smears onto clothes), cold snowstorm and warm beeswax candlelight hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained expression of grief and defeat, eyebrows furrowed and raised inward in distress, moist glistening tear-filled eyes with realistic natural tear tracks on cheeks (STRICTLY NO bright red eyes, NO pink eyelids, NO bloodshot horror makeup, keep whites of eyes natural), mouth slightly parted in trembling despair, subtle beads of cold sweat on forehead, emotionally shattered.',
};

const RELATED = {
  sxx_rel_shenlian:
    'A 49-year-old Ming dynasty upright exiled former Jinyiwei secretary official and scholar man (Shen Lian), noble gaunt weathered face with resolute righteous eyes and dignified graying long beard, wearing an authentic Ming dynasty plain black silk scholar headscarf cap (Ming dongpojin over full hair, STRICTLY NO Qing queue), dressed in a worn deep indigo-slate Ming dynasty cross-collar padded scholar winter robe (daopao) with humble fur collar, standing calmly inside a dimly lit Ming room with snow drifting outside carved lattice window, unyielding loyalist Ming statesman bearing',
  sxx_rel_shenxiang:
    'A 25-year-old Ming dynasty young scholar-official son man (Shen Xiang / Shen Xiaoxia), refined pale anxious young face with clear earnest eyes and neat faint youth mustache, wearing an authentic Ming dynasty dark blue cloth scholar cap (Ming rujin over full black hair, STRICTLY NO Qing queue), dressed in a snow-flecked muted blue-grey Ming dynasty cross-collar quilted scholar winter robe with dark wool travel cape over his shoulders, persecuted resilient young Ming scholar bearing',
  sxx_rel_wenshunu:
    'SOLO portrait of ONLY ONE person alone (STRICTLY NO other people, NO background figures, NO officials, NO guards anywhere in frame — 100% empty dark Ming wooden interior with bare plain plaster wall and carved lattice window showing falling night snow behind her): a 24-year-old Ming dynasty courageous intelligent young woman (Wen Shunu), poised slender face with calm sharp intelligent dark eyes and quiet bravery, authentic Ming dynasty woman winter hairstyle with neat dark hair pinned with a simple silver hairpin and a narrow dark fur-trimmed winter brow-band (Ming moe), wearing an authentic Ming dynasty muted plum-red and cream stand-collar buttoned winter padded jacket (Ming ao) with a dark slate sleeveless Ming bijia vest and fur-lined winter cloak, lit softly by a warm beeswax candle off-camera, fearless resourceful Ming heroine bearing',
  sxx_rel_yangshun:
    'A 53-year-old Ming dynasty corrupt arrogant northern frontier governor-general official man (Yang Shun), heavy cold imperious face with calculating narrowed eyes and graying goatee beard, wearing an authentic Ming dynasty official black silk gauze hat with two horizontal oval-rounded wings (Ming wushamao, STRICTLY NO Qing conical hat or red tassel) and a formal deep crimson Ming dynasty round-collar official court winter robe with embroidered gold-thread rank badge square on the chest and fur-lined collar, ruthless power-hungry Ming official presence',
};

const SCENES = {
  sxx_cover: [
    '16:9',
    'Atmospheric wide cinematic view of a lonely Ming dynasty northern frontier post station courtyard (Baoan Prefecture, 1557 CE) in a heavy freezing winter snowstorm at night: snow-blanketed dark upturned curved grey clay tile eaves and weathered wooden gate on the right side lit by a solitary plain warm amber oiled-paper lantern hanging under the timber eave (STRICTLY NO characters on lantern or walls, zero plaques), deep snow tracks of a blue-cloth covered Ming mule cart curving past a dark lacquered wooden coffin resting on snowy wooden trestles beside a half-unrolled blank aged silk handscroll with a small red seal impression, swirling steel-blue night snow leaving moody dark negative space on the left side for cinematic poster composition',
  ],
  sxx_open_1: [
    '16:9',
    'Dramatic wide cinematic shot of a snowy Ming dynasty northern frontier walled town street and dim exile study courtyard in Baoan Prefecture during winter 1557 CE: thick snow piled on dark grey Ming tile roofs and bare winter poplars, warm amber candlelight glowing through carved timber lattice windows of a modest scholar pavilion where a partially unrolled blank silk scroll and crimson ink seal box sit on a dark wooden writing desk beside a burning beeswax candle, cold steel-blue winter snow swirling through the courtyard (STRICTLY NO people, STRICTLY NO legible characters or plaques)',
  ],
  sxx_open_2: [
    '16:9',
    'Haunting wide cinematic shot inside the snowy back courtyard of a lonely Ming dynasty northern post station during a heavy midnight snowstorm (1557 CE): snowdrifts covering flagstones, a dark blue-cloth covered wooden Ming mule cart paused silently beside a shadowy wooden back gate while warm faint candlelight leaks from a front tavern window showing an overturned wine pot, and a heavy dark lacquered wooden coffin rests near the shadowed timber porch with fresh footprints fading into swirling blue night snow (STRICTLY NO Qing queues, STRICTLY NO text or plaques)',
  ],
  sxx_open_3: [
    '16:9',
    'Solemn unoccupied cinematic wide shot inside the Ming dynasty Beijing Shuntian Prefecture judicial courtroom at night during heavy winter snow (1557 CE, STRICTLY NO people): towering dark lacquered Ming timber columns, 100% bare plain dark wood lintels with ZERO plaques or wall scrolls, a long dark lacquered Ming magistrate bench lit by tall burning amber beeswax pillar candles in simple bronze candlesticks, holding in the center a partially unrolled blank aged silk handscroll with a tiny crimson square seal beside a flat rectangular dark hardwood Chinese magistrate desk block (jingtangmu, STRICTLY NO Western hammer or gavel), a dark ebony cylindrical scroll tube, and a bound Ming thread-stitched paper register, swirling blue snow visible beyond open carved lattice doors',
  ],
  sxx_slot_0: [
    '1:1',
    'Dim moody unoccupied interior of a Ming dynasty northern governor legal-clerks office at snowy twilight (STRICTLY NO people, STRICTLY NO plaques, NO text): dark weathered Ming timber desk lit by a single amber beeswax pillar candle in a bronze holder, holding an open Ming thread-stitched paper register with a red square official wax-ink seal impression, a dark inkstone, a fine wolf-hair calligraphy brush resting on a porcelain brush rest, and a sealed wooden official stamp box, freezing blue winter snow visible through a carved paper-lattice window',
  ],
  sxx_slot_1: [
    '1:1',
    'Tense ominous unoccupied architectural view of the snowy rear courtyard of a Ming dynasty frontier post station during a heavy midnight blizzard (STRICTLY NO people, STRICTLY NO text): deep footprints and wheel ruts of a blue-cloth covered Ming mule cart pressed into thick fresh snow leading toward a half-ajar wooden courtyard gate, while beneath snow-laden eaves sits a heavy dark lacquered wooden coffin beside a low table with a pewter wine pot and overturned porcelain wine cups glowing dimly under a single plain blank oiled-paper lantern',
  ],
  sxx_slot_2: [
    '1:1',
    'Atmospheric unoccupied interior of a modest Ming dynasty Beijing calligraphy and painting mounting workshop outside Xuanwumen gate on a snowy winter night (STRICTLY NO people, STRICTLY NO legible characters on scrolls or walls, STRICTLY NO glass hurricane lamp, NO kerosene camping lantern, NO small metal-and-glass lantern anywhere in the room — lit ONLY by a single warm beeswax pillar candle in a bronze candlestick on the wooden table and one plain round translucent oiled-paper Chinese ceiling lantern): a long weathered dark wooden mounting table holding wooden scroll rollers, a porcelain bowl of pale grey pine-soot mounting paste with a wide flat mounting brush, a neatly wrapped blank silk scroll with dark wooden roller knobs, and a plain dark ebony cylindrical scroll case, cold blue falling snow outside the carved wooden lattice window',
  ],
  sxx_slot_3: [
    '1:1',
    'Solemn dramatic unoccupied close view of a Ming dynasty Shuntian Prefecture official judicial courtroom evidence bench at night lit by warm flickering beeswax pillar candles in bronze candlesticks (STRICTLY NO people, STRICTLY NO plaques, STRICTLY NO Western gavel, STRICTLY NO glass lamps): in the center of the dark lacquered bench sits a partially unrolled blank aged silk scroll beside a plain dark ebony cylindrical scroll tube with an unscrewed brass end-cap revealing a tightly rolled blank thin mulberry-paper slip, a sleek flat low rectangular dark hardwood Chinese magistrate desk block (jingtangmu), and a Ming thread-stitched archive ledger, heavy snow falling in a dark yamen stone courtyard beyond open lattice doors',
  ],
  sxx_ev_scroll: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming wooden judicial inspection table lit ONLY by warm amber beeswax candlelight (STRICTLY NO glass lamp): an aged cream-silk Ming handscroll partially unrolled displaying purely abstract blurred decorative ink brushwork strokes (STRICTLY NO legible Chinese characters, NO letters, NO numbers) with a small aged vermilion square seal impression in the lower corner, while the exposed detached dark wooden scroll roller seam on the right reveals fresh grey-black pine-soot mounting paste residue beside a small wooden magnifying inspection lens',
  ],
  sxx_ev_roster: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming wooden judicial desk under warm beeswax candlelight: two open aged Ming dynasty thread-stitched paper official registers lying side by side, showing faint unintelligible vertical ink brushwork lines (STRICTLY NO legible Chinese characters, NO English letters, NO numbers) — across the central page seam of the right register, a sharp bright crimson rectangular official stamp impression is visibly overlapped on top by a darker fresh glossy black ink brushstroke line, placed beside a black Huizhou pine-soot inkstick and bronze seal box',
  ],
  sxx_ev_corpse: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming wooden judicial inspection table under warm beeswax candlelight: a dark lacquered wooden post-station inspection tally board and folded aged blank mulberry-paper transit pass tied with crimson silk cord and wax seal (STRICTLY NO legible Chinese characters, NO letters, NO numbers), arranged beside a weathered pewter winter wine flagon, a torn swatch of dark grey cloud-embroidered Ming quilted cotton sleeve cloth, and a small iron coffin nail dusted with snow frost',
  ],
  sxx_end_truth: [
    '16:9',
    'Solemn uplifting cinematic wide shot of the Ming dynasty Beijing Shuntian Prefecture snow-covered stone courtyard and grand dark curved tile roofs at crisp golden sunrise right after a heavy winter snowstorm clears: warm golden morning sunbeams illuminating fresh pristine snow on carved stone steps and pine branches, while on a dark Ming timber bench in the foreground rests a neatly unrolled blank aged silk handscroll with a small vermilion seal beside an open bronze seal box, a dark ebony scroll tube, and extinguished beeswax candles (STRICTLY NO modern buildings, NO plaques, NO text)',
  ],
  sxx_end_scapegoat: [
    '16:9',
    'Bleak freezing Ming dynasty snow-covered road outside a plain bare grey-brick Beijing prison wall in falling winter snow (walls and timber gate 100% plain bare grey brick and dark wood, STRICTLY NO stone plaque, NO text, NO Qing queues): a lone haggard Ming yamen runner in dark blue winter robes wearing a heavy wooden cangue led away into cold blue snow mist by two Ming guards in black felt caps and dark cloaks, while in the distant snowy mist stands the silhouette of a grand high-walled Ming official mansion with warm lanterns glowing unscathed',
  ],
  sxx_end_curved: [
    '16:9',
    'Oppressive dim interior of a Ming dynasty judicial chamber during relentless winter night snowfall (STRICTLY NO people, STRICTLY NO Western judge gavel, NO plaques, NO text): on a dark lacquered magistrate bench, neatly tied blank official archive registers sealed with heavy dark red wax sit undisturbed beside a closed bronze seal box and a flat rectangular dark hardwood Chinese desk block, while inside a glowing bronze charcoal brazier beside the desk the charred edge of a silk handscroll turns slowly into grey ash',
  ],
  sxx_end_sealed: [
    '16:9',
    'Cold dim Ming dynasty Shuntian Prefecture archive vault at freezing snowy twilight: a heavy iron-clasped dark camphorwood document chest tightly bound with rough hemp rope and blank aged paper seal strips pushed deep into shadowy timber shelving beside a dusty dark ebony scroll tube, while a freshly snuffed beeswax pillar candle sends up a thin curling wisp of white smoke on a bare dark wooden desk in the foreground, haunting unresolved Ming mystery (STRICTLY NO text, NO plaques)',
  ],
  sxx_end_partial: [
    '16:9',
    'Half-open dark carved Ming dynasty wooden lattice doors of an unoccupied judicial hall looking out over a snow-blanketed stone courtyard and bare winter trees at freezing blue twilight (STRICTLY NO people, STRICTLY NO glass lamps, NO plaques, NO wall scrolls): inside the foreground a dark lacquered judicial bench holding a partially unrolled blank silk scroll, an unopened dark ebony cylindrical scroll tube, and scattered blank paper dossiers resting half in warm amber beeswax candlelight and half in deep cold steel-blue winter shadow',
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
  const calmName = `sxx_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`sxx_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 SHENXIAOXIA ART ASSETS READY!');
