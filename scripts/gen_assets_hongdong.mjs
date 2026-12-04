/**
 * 稗官公案《洪洞毒面案》专属明代正德年间晋地晨雾写实古风美术批量生成脚本（统一 hd_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：明正德十五年腊月至十六年正月（约公元 1520 年），山西洪洞县沈府、洪洞县衙死牢与太原府按察使司三堂，
 *   晋地冬末初春清晨薄雾寒霜青白冷光与公堂暖橘蜜蜡烛火冷暖对比；严守明代圆领补服官袍与乌纱帽、明代女装立领袄裙与狄髻、
 *   明代衙役皂衣毡帽形制，严禁清代辫发马褂、宋代展脚幞头、现代物件及一切文字牌匾
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、明服、光影与背景一致
 * - 原始图落盘 art/raw2/hd_*.jpg，自动用 macOS sips 规范压缩至 public/art/hd_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Ming dynasty Zhengde reign (circa 1520 CE) inside the solemn Shanxi Provincial Surveillance Commission courtroom in Taiyuan during a chilly frosty winter dawn mist, dramatic cool-warm lighting contrast: pale silver-blue frosty morning mist window light on one side against warm flickering amber beeswax candlelight on the subject face, dark weathered Ming Shanxi timber columns and plain carved wooden lattice screens background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered with comfortable headroom, 3/4 turned body looking toward camera, realistic skin texture, authentic Ming dynasty historical attire (Ming round-collar official silk robes with embroidered rank badge buzi and black gauze winged official hat wushamao, Ming women silk padded jacket aoqun with traditional Ming hair bun, Ming yamen bailiff dark indigo-black uniform and rounded black felt cap; STRICTLY NO Qing dynasty Manchu queues or mandarin hats, NO Song dynasty long-wing futou hats, NO modern glasses or clothing). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Ming dynasty Zhengde reign (circa 1520 CE) in Hongdong County and Taiyuan Prefectural Yamen in Shanxi Province during a crisp frosty winter dawn mist, cool silver-blue early morning fog and white hoarfrost on grey brick roofs contrasted with warm glowing amber beeswax candles in bronze candlesticks and oiled-paper Ming wooden lanterns, authentic Shanxi Ming dynasty grey-brick courtyard walls, dark timber eaves, stone lions, wooden lattice windows and heavy timber prison bars (STRICTLY NO Qing dynasty queues or hats, NO modern electric lights, NO glass kerosene lamps, NO modern objects). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques, NO wooden signboards with letters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  chonggongdao:
    'A 62-year-old Ming dynasty veteran Shanxi county yamen escort bailiff man (Chong Gongdao), kindly weathered lined face with graying temples and thin wispy white-gray beard, warm anxious cautious eyes, wearing an authentic Ming dynasty worn dark slate-black cotton yamen bailiff robe (zaoli) with faded crimson cloth waist sash, weathered leather belt and a modest Ming rounded dark felt runner cap (zhanmao), humble conscientious yet fearful bearing',
  wangchun:
    'A 51-year-old Ming dynasty county magistrate official man (Wang Chun, Magistrate of Hongdong), slightly plump smooth calculating face with neatly trimmed dark graying mustache and goatee, shrewd narrow greedy eyes, wearing an authentic Ming dynasty deep teal-green round-collar wide-sleeved seventh-rank official silk robe (qipin qingpao) with subtle embroidered mandarin-bird chest badge (buzi), black horn-inlaid official belt, and an authentic Ming dynasty black gauze official hat with rounded side wings (wushamao) fitting cleanly inside frame, pompous corrupt bureaucratic slyness',
  pishi:
    'A 36-year-old Ming dynasty wealthy Shanxi merchant wife woman (Lady Pi, Madam Shen), sharp handsome pale oval face with subtly rouged lips and calculating arched brows, glossy black hair styled in an authentic Ming dynasty neat chignon bun adorned with delicate silver and jade hairpins (diji), wearing an authentic Ming dynasty rich plum-burgundy brocade stand-collar jacket (Ming ao) with subtle gold cloud weave and dark silk trim over a pleated skirt, holding a folded embroidered silk handkerchief near her sleeve, scheming brittle composure',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Ming hat/hairpins, beard (or clean-shaven/feminine face), Ming dynasty attire, cool frosty dawn mist and warm candlelight lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and tense, chin slightly drawn back, guarded defensive suspicious eyes staring at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Ming hat/hairpins, beard (or clean-shaven/feminine face), Ming dynasty attire, cool frosty dawn mist and warm candlelight lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, startled uneasy eyes glancing slightly aside, tense stiff mouth, visibly rattled and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Ming hat/hairpins, beard (or clean-shaven/feminine face), Ming dynasty attire, cool frosty dawn mist and warm candlelight lighting, background, and framing unchanged. ONLY change the facial expression: natural slightly pale human skin tone (NEVER grey, NEVER zombie-like), eyebrows raised in deep anguish and collapse, moist reddened eyes, trembling slightly parted mouth in defeat, emotionally shattered.',
};

const RELATED = {
  hd_rel_susan:
    'A 22-year-old Ming dynasty graceful young woman prisoner (Su San, Yutangchun), delicate pale tear-stained noble face with resilient sorrowful dark eyes, neat dark hair tied loosely with a plain cloth ribbon without ornate jewels, wearing an authentic Ming dynasty plain coarse crimson-russet prisoner padded cotton jacket over a white linen inner collar with a weathered wooden neck cangue resting gently on her shoulders in soft morning mist, poignant innocent dignity',
  hd_rel_wangjinlong:
    'A 28-year-old Ming dynasty Imperial Censor Inspector man (Wang Jinlong, Inspector of Shanxi), refined upright handsome young scholar-official face with resolute deep eyes and faint scholar mustache, wearing an authentic Ming dynasty majestic deep cobalt-blue round-collar wide-sleeved censor official silk robe (lanpao) with subtle embroidered xiezhi chest badge (buzi) and authentic Ming black gauze winged official hat (wushamao fitting cleanly inside frame), righteous restrained composure',
  hd_rel_shenyanlin:
    'A 44-year-old Ming dynasty wealthy Shanxi salt-and-cloth merchant man (Shen Yanlin), prosperous ruddy square-jawed middle-aged face with trimmed dark mustache and short beard, wearing an authentic Ming dynasty warm dark-brown silk fur-trimmed winter merchant robe (daopao) with jade waist toggle and a plain wingless soft black silk Ming civilian scholar-merchant square cap (fangjin — STRICTLY NO hat wings, NO official hat, NO side tabs of any kind), affable unsuspecting merchant demeanor',
  hd_rel_zhaojiansheng:
    'A 38-year-old Ming dynasty provincial gentry scholar-rake man (Zhao Jiansheng), handsome slick pale face with sly narrow eyes and thin trimmed mustache, wearing an authentic Ming dynasty rich slate-blue silk pleated literati robe (yesa) with brocade sash and an authentic Ming black silk gentry soft cap (si-fang pingding jin), arrogant cunning scheming aura',
};

const SCENES = {
  hd_cover: [
    '16:9',
    'Atmospheric Ming dynasty frosty winter dawn mist over the historic Shanxi Hongdong county prison courtyard and dark grey-brick yamen gate rising on the right side, heavy timber gate beams and curved grey Ming eaves dusted with thin silver hoarfrost (STRICTLY NO hanging wooden plaques or signboards), warm glowing amber oiled-paper Ming lanterns illuminating frost-slicked bluestone steps and dark wooden prison bars, delicate bare winter locust tree branches and swirling pale blue-silver morning fog filling the left side for cinematic poster negative space, STRICTLY NO text, NO plaques, NO characters',
  ],
  hd_open_1: [
    '16:9',
    'Wide cinematic establishing shot inside a dim candlelit Ming dynasty wealthy Shanxi merchant dining hall in Hongdong on a cold winter dusk, dark carved wooden dining table with a steaming blue-and-white porcelain noodle bowl knocked slightly beside fallen chopsticks and an overturned wine cup, flickering amber beeswax candles casting dramatic shadows over carved wooden lattice doors as silver cold mist drifts outside, sudden poisoning mystery atmosphere',
  ],
  hd_open_2: [
    '16:9',
    'Poignant cinematic wide shot on a frosty Shanxi winter morning dirt road winding through pale silver dawn mist outside dark grey-brick Hongdong county walls, an elderly kind-faced Ming yamen bailiff in dark winter cloak wearing a simple plain rounded dark-grey Ming cloth skullcap/felt cap (STRICTLY NO conical Qing hat, NO red hat finial, NO upturned brim) walking carefully beside a fragile young Ming woman prisoner in coarse crimson padded winter coat wearing a light wooden cangue, bare winter willow trees and distant misty loess hills, moving historical drama',
  ],
  hd_open_3: [
    '16:9',
    'Solemn cinematic wide interior shot inside the grand Ming dynasty Shanxi Provincial Surveillance Commission courtroom in Taiyuan at frosty dawn, pale blue morning fog filtering through tall open timber lattice doors against warm glowing beeswax candles on a long crimson-draped magistrate bench where three Ming officials in deep blue and crimson silk robes with embroidered chest badges sit in solemn tri-court review wearing authentic Ming dynasty black gauze official hats with SHORT ROUNDED OVAL side wings (Ming wushamao — STRICTLY NO long straight Song dynasty horizontal wings), completely plain bare dark timber beams above (STRICTLY NO hanging plaques or calligraphy scrolls anywhere), tense judicial majesty',
  ],
  hd_slot_0: [
    '1:1',
    'Dimly lit Ming dynasty wealthy Shanxi courtyard house kitchen at late winter afternoon, warm cooking hearth steam mingling with cool dusk light, a heavy dark iron wok resting on a brick stove beside a wooden counter holding a white-and-blue Ming porcelain bowl of hand-pulled noodles, a small celadon vinegar cruet, and a subtle smudge of rose-pink rouge powder resting quietly beside the rim of the porcelain bowl, hushed domestic intrigue, STRICTLY NO text',
  ],
  hd_slot_1: [
    '1:1',
    'Cold solemn interior of the Ming dynasty Hongdong county magistrate hall at frosty mid-morning, shafts of pale winter daylight slanting across dark grey flagstone floor onto heavy wooden Ming interrogation ankle-press rods (jiagun) and finger-press sticks resting beside an overturned red ink seal dish and a blank hemp confession sheet on a low wooden bench, grim oppressive yamen atmosphere, STRICTLY NO text',
  ],
  hd_slot_2: [
    '1:1',
    'Misty pitch-black winter midnight alley behind the grey-brick rear gate of Ming dynasty Hongdong County Yamen, thick pale fog swirling around a single low amber paper lantern held beside a half-open dark wooden rear gate, two shadowy servants in dark winter cloaks setting down a heavy iron-bound dark wooden chest sealed with plain red paper strips on the frost-rimed cobblestones, secretive bribery suspense, STRICTLY NO text',
  ],
  hd_slot_3: [
    '1:1',
    'Solemn candlelit interior of the Ming dynasty Taiyuan tri-court courtroom at frosty winter dawn, cool silver morning mist drifting across dark bluestone threshold toward warm flickering beeswax candles in bronze candlesticks on the magistrate desk holding a traditional Chinese flat solid rectangular dark rosewood sounding block lying flat on the table (Ming jingtangmu — STRICTLY NO Western hammer gavel, NO handle), a sealed blue-and-white porcelain bowl, and a tied cloth-wrapped evidence bundle, completely plain dark timber backdrop, decisive revelation mood, STRICTLY NO text',
  ],
  hd_ev_bowl: [
    '1:1',
    'Tight indoor macro studio close-up on a dark Ming dynasty lacquered courtroom table lit ONLY by a single warm beeswax candle in a simple bronze candlestick and cool frosty window light (STRICTLY NO glass lamp, NO kerosene chimney lamp, NO oil lamp, NO outdoor courtyard background): an authentic Ming dynasty blue-and-white porcelain large noodle bowl containing pale soup remnants with a tarnished blackened silver testing needle resting across its rim, a distinct vivid rose-pink rouge powder fingerprint smudge on the outer white-and-blue porcelain rim, resting beside an opened hemp-paper forensic inspection sheet showing ONLY faint abstract blurred ink brush strokes and vermilion red seal impressions (STRICTLY NO legible Chinese characters or letters), authentic forensic still life',
  ],
  hd_ev_ledger: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming wooden evidence table in cool morning mist light and warm candlelight: an authentic Ming dynasty stitched bamboo-paper apothecary account book opened flat showing ONLY faint abstract blurred ink columns and vermilion chops (STRICTLY NO legible Chinese characters or letters), resting beside a small folded coarse-paper medicinal packet revealing a pinch of dark crimson-red mineral arsenic powder and two small stamped silver ingots, authentic historical evidence still life',
  ],
  hd_ev_bloodletter: [
    '1:1',
    'Detailed macro studio close-up on a dark Ming lacquered table in cool frosty light and warm candlelight: a crumpled strip of worn white linen cloth bearing faint blurred dark-crimson reddish brush strokes and a small red thumbprint impression (STRICTLY NO legible Chinese characters or letters), resting beside a bound dark-blue stitched Ming yamen punishment logbook and a pair of weathered wooden finger-press interrogation sticks, poignant forensic still life',
  ],
  hd_end_truth: [
    '16:9',
    'Majestic cinematic wide shot of the Ming dynasty Taiyuan Provincial Yamen bluestone courtyard as pale golden winter sunrise breaks through clearing morning mist over frost-dusted curved grey roofs, a young woman freed from her wooden cangue standing quietly in crisp sunlight beside an upright Ming official in deep blue censor robe on the stone steps while warm morning light floods the courtyard, completely bare timber eaves with STRICTLY NO plaques or text, uplifting historical vindication',
  ],
  hd_end_curved: [
    '16:9',
    'Dreary misty grey morning outside the heavy dark timber doors of the Ming dynasty Hongdong county death-row prison courtyard, a solitary wooden cangue resting on cold frost-covered stone steps while thick silver fog swallows the distant curved yamen eaves and a single dim lantern flickers behind barred windows, stifling unjust silence, STRICTLY NO text or plaques',
  ],
  hd_end_scapegoat: [
    '16:9',
    'Bleak frosty morning dirt road outside dark grey-brick Taiyuan city walls in thick winter mist, a solitary silver-haired elderly Ming yamen bailiff stripped of his felt cap and sash wearing a worn coarse winter coat trudging away slowly into cold fog escorted by two guards while grand warm-lit yamen roofs rise untouched in the distance, tragic melancholic injustice',
  ],
  hd_end_sealed: [
    '16:9',
    'Dim chilly Ming dynasty Taiyuan Surveillance Commission archive storeroom at misty twilight, a narrow shaft of cold pale blue foggy light cutting across dusty dark timber shelves onto a hemp-tied wooden case chest holding an untouched blue-and-white porcelain bowl and sealed blank scrolls locked away in shadow, quiet unresolved historical melancholy, STRICTLY NO text or labels',
  ],
  hd_end_partial: [
    '16:9',
    'Half-open dark wooden lattice doors of a Ming dynasty Shanxi courtroom looking out onto a misty frost-covered bluestone courtyard at dawn, completely plain bare muted plaster and dark Ming timber interior walls (STRICTLY NO wall scrolls, NO plaques, NO banners, NO characters anywhere), a single flickering beeswax candle in a bronze dish, an unrolled blank hemp scroll, and a blue-and-white porcelain bowl resting on the dark wooden desk in cool-warm misty shadow',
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
  const calmName = `hd_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`hd_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 HONGDONG ART ASSETS READY!');
