/**
 * 郡县奇冤《长安北阙假太子案》专属西汉始元五年长安雨雪写实古风美术批量生成脚本（统一 bq_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：西汉昭帝始元五年正月（公元前 82 年），长安未央宫北阙高台汉阙与廷尉诏狱，
 *   早春寒雨夹雪青灰冷光与汉代青铜灯/松明暖橙火光冷暖对比；严守西汉交领右衽深衣襜褕、汉式进贤冠与平巾帻、
 *   黄犊车与无字素黄旐、西汉竹简与漆书木牍形制，严禁纸质线装书、唐宋展脚幞头、明代乌纱帽、清代辫发马褂及一切文字牌匾
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、汉服、光影与背景一致
 * - 原始图落盘 art/raw2/bq_*.jpg，自动用 macOS sips 规范压缩至 public/art/bq_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Western Han dynasty Emperor Zhao reign (82 BCE, Shiyuan 5th year) inside the solemn Chang-an Commandant of Justice imperial prison interrogation hall during chilly early-spring sleet and freezing rain, dramatic cool-warm lighting contrast: pale slate-blue icy sleet window light on one side against warm flickering amber bronze oil-lamp and pine-torch light on the subject face, massive dark Western Han timber pillars and plain weathered grey rammed-earth plaster walls background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered with comfortable headroom, 3/4 turned body looking toward camera, realistic skin texture, authentic Western Han historical attire ONLY (cross-collar right-lapel jiaoling youren wide-sleeved Han shenyi robes with woven brocade borders, authentic Western Han black lacquered ridged official cap jinxian-guan or plain cloth skullcap ze fitting cleanly inside frame; STRICTLY NO Ming winged wushamao hats, NO Song long-wing futou hats, NO Qing Manchu queues or conical mandarin hats, NO modern glasses or clothing). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Western Han dynasty Emperor Zhao reign (82 BCE, early spring January) at Chang-an Weiyang Palace North Watchtowers (Beique), Hu County villages, and the imperial Commandant of Justice prison hall during freezing early-spring sleet and cold rain, cool slate-blue wet stone and icy rain-snow mist contrasted with warm glowing amber bronze tripod braziers, Han bronze oil lamps and pine torches, monumental authentic Western Han architecture with tall sloped rammed-earth gate watchtowers (Han que), broad dark-grey pottery-tiled eaves, vermilion-black lacquered timber beams, stone steps slick with sleet (STRICTLY NO paper stitched books — ONLY authentic Western Han bamboo slips zhujian and wooden tablets mudu; STRICTLY NO Ming/Qing palace styling, NO Qing queues or hats, NO Song hats, NO modern electric lights, NO glass kerosene lamps, NO modern objects). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques, NO wooden signboards with letters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  huxianli:
    'A 58-year-old Western Han dynasty veteran Hu County census and burial clerk elder man (Elder Zhao), weathered deeply lined anxious face with graying temples and thin wispy gray beard, fearful conscientious downcast eyes, wearing an authentic Western Han worn slate-grey coarse hemp cross-collar right-lapel clerk robe (Han zhiju) with faded dark trim, plain cloth waist sash, and a modest authentic Western Han soft black cloth flat skullcap (pingjin ze) fitting cleanly inside frame, humble trembling fearful bearing',
  chengfangsui:
    'A 40-year-old Western Han dynasty crafty fortune-teller imposter posing as the deceased Crown Prince (Cheng Fangsui), striking aristocratic-looking sharp-featured middle-aged face with neatly trimmed dark mustache and beard, shrewd calculating eyes masking feigned imperial dignity, wearing an authentic Western Han ochre-gold and muted imperial-yellow cross-collar right-lapel wide-sleeved silk robe (huang chanyu) with dark bronze-black woven geometric Han brocade collar borders and a muted amber-yellow silk Western Han wrapped head-cloth cap (huangmao ze — strictly authentic Han style, NOT a Qing dragon robe) fitting cleanly inside frame, pompous sly theatrical composure',
  sheren:
    'A 46-year-old Western Han dynasty former Crown Prince palace attendant man (Attendant Zhou), lean guarded pale face with thin neatly trimmed dark goatee, sharp nervous watchful eyes, wearing an authentic Western Han faded deep slate-indigo and dark crimson-trimmed cross-collar right-lapel scholar-attendant silk robe (Han shenyi) showing subtle age wear and an authentic Western Han plain black lacquered ridged courtier cap (single-ridge jinxian-guan, NO side wings) fitting cleanly inside frame, tense scheming guarded bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Western Han cap/headcloth, beard, Western Han dynasty robe attire, icy sleet and warm bronze lamp lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and tense, chin slightly drawn back, guarded defensive suspicious eyes staring at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Western Han cap/headcloth, beard, Western Han dynasty robe attire, icy sleet and warm bronze lamp lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, startled uneasy eyes glancing slightly aside, tense stiff mouth, visibly rattled and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Western Han cap/headcloth, beard, Western Han dynasty robe attire, icy sleet and warm bronze lamp lighting, background, and framing unchanged. ONLY change the facial expression: natural slightly pale human skin tone (NEVER grey, NEVER zombie-like), eyebrows raised in deep anguish and collapse, moist reddened eyes, trembling slightly parted mouth in defeat, emotionally shattered.',
};

const RELATED = {
  bq_rel_liuju:
    'A 38-year-old Western Han dynasty deceased Crown Prince man (Prince Wei Liu Ju), noble gentle yet deeply sorrowful aristocratic face with fine trimmed beard and compassionate dark eyes, wearing an authentic Western Han deep crimson-vermilion and ebony-black cross-collar right-lapel imperial heir silk robe with subtle archaic cloud-scroll woven borders and a dignified Western Han dark jade-pinned black court crown (Han tongtian-guan style, NO side wings) fitting cleanly inside frame, poignant tragic dignity',
  bq_rel_huoguang:
    'A 52-year-old Western Han dynasty Grand Marshal and Regent Statesman man (General Huo Guang), stern commanding angular face with dignified graying beard and piercing authoritative eyes, wearing an authentic Western Han solemn ebony-black and deep crimson cross-collar wide-sleeved grand regent silk robe with subtle gold-bronze archaic Han cloud weave and an authentic Western Han tall black lacquered court official cap (jinxian-guan, NO side wings) fitting cleanly inside frame, immense unyielding political gravity',
  bq_rel_zhaodi:
    'A 13-year-old Western Han dynasty young Emperor boy (Emperor Zhao Liu Fuling), composed intelligent aristocratic teenage boy face with clear calm resolute dark eyes, wearing an authentic Western Han solemn black-and-vermilion cross-collar right-lapel imperial silk robe with subtle archaic brocade collar borders and a stately Western Han young emperor black silk cap secured with a plain jade hairpin fitting cleanly inside frame, precocious quiet imperial majesty',
  bq_rel_tingwei:
    'A 56-year-old Western Han dynasty Commandant of Justice senior minister man (Tingwei, Chief Justice), austere bony upright face with neatly trimmed silver-streaked beard and keen penetrating judicial eyes, wearing an authentic Western Han solemn charcoal-black and muted rust-red cross-collar right-lapel high-minister silk robe and an authentic Western Han black lacquered ridged court official cap (jinxian-guan, NO side wings) fitting cleanly inside frame, incorruptible austere legal gravitas',
};

const SCENES = {
  bq_cover: [
    '16:9',
    'Monumental cinematic Western Han dynasty Chang-an Weiyang Palace North Watchtowers (Beique) rising majestically on the right side in freezing early-spring sleet and cold rain, massive sloped grey-earth and dark-timber twin Han palace watchtowers (que) and rain-slicked broad stone stairs glowing under warm flickering bronze tripod fire braziers (STRICTLY NO hanging plaques or signboards), a solitary authentic Western Han wooden ox-drawn carriage with a yellow ox and a plain uninscribed muted-yellow silk pennant (huangzhao) halted below the stone steps, swirling cold blue-grey sleet and misty pine silhouettes filling the left side for cinematic poster negative space, STRICTLY NO text, NO plaques, NO characters',
  ],
  bq_open_1: [
    '16:9',
    'Dramatic cinematic wide shot outside the towering Western Han dynasty Weiyang Palace North Watchtowers (Beique) in Chang-an during cold early-spring sleet and freezing rain, an authentic Western Han wooden roofed two-wheeled carriage pulled by a yellow ox (huangduche) with a plain uninscribed muted-yellow silk banner fluttering in icy wind halted before the massive wet stone palace steps, a dignified man in a muted yellow Western Han robe standing beside the carriage while distant palace guards in Han iron lamellar armor hold bronze halberds (ji) in misty rain-snow, gripping historical mystery',
  ],
  bq_open_2: [
    '16:9',
    'Tense cinematic wide shot at the grand rain-slicked stone plaza before Western Han Weiyang Palace North Watchtowers during freezing early-spring sleet, a vast crowd of Western Han court officials in dark cross-collar robes with black Han caps and onlookers standing hushed and hesitant in cold mist, while an upright stern Western Han Governor of the Capital (Jun Buyi) in deep crimson-black Han official robe steps forward authoritatively pointing his hand as armed Han yamen bailiffs rush forward to bind the yellow-robed imposter beside the ox carriage, decisive historical drama',
  ],
  bq_open_3: [
    '16:9',
    'Solemn atmospheric cinematic wide interior shot inside the Western Han dynasty Commandant of Justice imperial prison interrogation hall at chilly sleet-swept night, icy pale blue sleet drifting outside tall dark wooden lattice openings contrasted with warm glowing bronze tripod braziers and Han bronze goose-foot oil lamps illuminating a low dark-lacquered Han judicial desk laid with tied Western Han bamboo-slip census scrolls, lacquered wooden tablets (mudu), and a dark jade pendant, bare rammed-earth walls and heavy dark timber columns with STRICTLY NO hanging plaques or calligraphy anywhere, brooding judicial suspense',
  ],
  bq_slot_0: [
    '1:1',
    'Somber atmospheric interior of a humble Western Han dynasty rammed-earth thatched cottage in Quanjiu Village of Hu County at rainy twilight, woven straw sandals hanging dimly beside a cracked wooden door forced open, a faint length of rough hemp rope dangling near a dark timber roof beam above an overturned wooden stool while cold rain streaks outside a small wooden window, haunting tragic Western Han historical still life, STRICTLY NO text',
  ],
  bq_slot_1: [
    '1:1',
    'Atmospheric Western Han dynasty empty fortune-teller stall under a damp dark-timber awning in a quiet Hu County market lane during chilly autumn dusk mist (no people in modern hoodies — purely atmospheric still life with only distant blurred Han silhouettes in robes), a low dark wooden divination table holding a bamboo cup of slender milfoil divination stalks (shicao), an antique round bronze mirror on a wooden stand, a small hemp pouch spilling antique round-hole Han bronze wuzhu coins, an unrolled tied bamboo-slip register, and a simple OPEN shallow unglazed terracotta saucer oil lamp with a small bare wick flame (STRICTLY NO glass lamp, NO glass chimney, NO kerosene lamp), secretive conspiracy atmosphere, STRICTLY NO text',
  ],
  bq_slot_2: [
    '1:1',
    'Dramatic close atmospheric scene beside the rain-drenched wooden wheel and shaft of a Western Han dynasty yellow-ox carriage halted at Weiyang Palace North Watchtowers during freezing sleet, a plain uninscribed muted-yellow silk pennant wet with sleet hanging overhead, rain droplets glistening on dark lacquered carriage rails and wet grey cobblestones lit by distant orange bronze braziers, tense public confrontation mood, STRICTLY NO text',
  ],
  bq_slot_3: [
    '1:1',
    'Solemn candlelit and firelit interior of the Western Han dynasty Commandant of Justice interrogation court at freezing sleet night, warm amber flames from Han bronze oil lamps and a low iron brazier illuminating a dark lacquered judicial low table laid with tied Western Han bamboo slips, wooden tablets sealed with red clay seal impressions, and a heavy coiled iron shackle resting in deep shadow on wet stone flagstones, decisive interrogation tension, STRICTLY NO text',
  ],
  bq_ev_burial: [
    '1:1',
    'Tight indoor macro studio close-up on a dark Western Han black-lacquered judicial table lit ONLY by warm flickering Han bronze oil-lamp light and cool slate-blue sleet window light (STRICTLY NO paper book, NO glass lamp, NO modern objects): authentic Western Han narrow wooden burial and coroner tablets (mudu) bound with aged hemp cord showing ONLY faint abstract blurred dark-ink brush marks and a vermilion clay seal impression (STRICTLY NO legible Chinese characters or letters), resting beside an antique pale celadon jade palace tally plaque and a short coil of frayed hemp rope, authentic Western Han forensic still life',
  ],
  bq_ev_census: [
    '1:1',
    'Detailed overhead macro studio close-up on a dark Western Han lacquered wooden table in cool sleet window light and warm bronze-lamp glow (STRICTLY NO paper book, NO modern objects): an authentic Western Han rolled-out fan of weathered bamboo slips (zhujian) woven together with aged hemp strings showing ONLY faint abstract blurred vertical ink strokes and red ink check dots (STRICTLY NO legible Chinese characters or letters), resting beside a small bundle of slender fortune-telling bamboo stalks (shicao) and several antique round-hole bronze Western Han wuzhu coins, authentic historical evidence still life',
  ],
  bq_ev_palace: [
    '1:1',
    'Detailed macro studio close-up on a dark Western Han black-and-vermilion lacquered wooden box opened on a judicial table lit by cool icy window light and a simple OPEN shallow Han bronze saucer oil lamp on a bronze pedestal with a bare naked flame in the soft background (STRICTLY NO glass lamp, NO glass globe, NO glass chimney, NO kerosene lamp, NO paper book, NO modern objects): authentic Western Han smooth wooden palace verification tablets (mudu) showing ONLY faint abstract blurred ink marks and a red clay seal (STRICTLY NO legible Chinese characters or letters), resting beside a carved deep obsidian-black archaic Han dragon jade pendant (xuan yupei) tied with crimson silk cord and an antique patina-covered three-edged Han bronze hunting arrowhead, solemn forensic still life',
  ],
  bq_end_truth: [
    '16:9',
    'Majestic cinematic wide shot of the towering Western Han dynasty Weiyang Palace North Watchtowers (Beique) as pale golden early-spring dawn light breaks through clearing sleet clouds over wet broad stone stairs and dark pottery-tiled Han roofs, a resolute Western Han Governor of the Capital in deep crimson-black Han official robe standing calmly on the stone terrace holding a tied bundle of bamboo-slip memorials as mist lifts over ancient Chang-an, completely bare timber eaves with STRICTLY NO plaques or text, dignified historical vindication',
  ],
  bq_end_curved: [
    '16:9',
    'Dreary freezing sleet falling quietly over the massive wet stone plaza before Western Han Weiyang Palace North Watchtowers under heavy lead-grey clouds, empty broad stone stairs glistening with icy slush, a single abandoned plain uninscribed yellow silk pennant lying half-submerged in a grey puddle while distant palace doors stand firmly shut in cold mist, stifling unresolved political compromise, STRICTLY NO text or plaques',
  ],
  bq_end_scapegoat: [
    '16:9',
    'Bleak freezing sleet along a muddy grey-earth road outside towering Western Han Chang-an city rammed-earth walls in cold mist, a solitary frail silver-haired elderly Western Han county clerk stripped of his cloth cap wearing worn coarse hemp clothes trudging slowly away under armed Han escort into icy sleet while grand warm-lit palace watchtowers rise untouched behind him, tragic melancholic injustice',
  ],
  bq_end_sealed: [
    '16:9',
    'Dim chilly Western Han dynasty Commandant of Justice subterranean stone archive vault at icy sleet dusk, a narrow shaft of cold slate-blue light cutting across dark dusty timber shelves onto hemp-tied bundles of bamboo slips and wooden tablets sealed with red clay inside a heavy bronze-clasped lacquer archive chest locked in shadow, quiet unresolved historical melancholy, STRICTLY NO text or labels',
  ],
  bq_end_partial: [
    '16:9',
    'Half-open massive dark-timber doors of a Western Han dynasty judicial hall looking out onto freezing early-spring sleet falling over a quiet grey stone courtyard at dusk, completely plain bare muted rammed-earth and dark timber interior walls (STRICTLY NO wall scrolls, NO plaques, NO banners, NO characters anywhere), a single flickering bronze oil lamp beside a half-rolled bundle of blank bamboo slips and a dark jade pendant on a low lacquered desk in cool-warm shadow',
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
  const calmName = `bq_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`bq_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 BEIQUE ART ASSETS READY!');
