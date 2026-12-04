/**
 * 易鼎秘档《瀛台暴崩案》专属晚清光绪三十四年十月西苑瀛台涵元殿深秋冷雨写实古风美术批量生成脚本（统一 yt_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：清 · 光绪三十四年十月（公元 1908 年 11 月）北京西苑南海瀛台涵元殿与太医院，
 *   深秋冷雨凄风（autumn-rain），冷青灰秋雨湖雾与殿内暖琥珀蜂蜡烛光强烈对比；
 *   严守晚清宫廷建筑（琉璃瓦重檐、汉白玉栏杆、朱红殿柱、西苑水桥孤岛）与晚清服制（清代太监红缨暖帽与马蹄袖袍服且无须、
 *   晚清御医补服顶戴与清代朝珠、满洲后妃旗头朝服），严禁明代乌纱帽、民国服饰、眼镜、煤油玻璃灯与现代物件；
 *   严格无文字无牌匾错字
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、晚清服饰、光影与背景一致
 * - 原始图落盘 art/raw2/yt_*.jpg，自动用 macOS sips 规范压缩至 public/art/yt_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Late Qing dynasty Beijing West Park Xiyuan imperial palace Hanyuan Hall on Yingtai island (1908 CE, Guangxu 34th year, late autumn tenth lunar month) during a cold dreary autumn rainstorm, cold slate-blue autumn rain streaks and misty palace lake visible through dark carved wooden lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, dark vermilion palace timber and plain bare grey-gold silk screen wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Late Qing dynasty 1908 imperial court attire and hairstyles (Qing shaved front forehead with back queue, Qing domed black-velvet winter official hat nuanmao with crimson silk fringe, Qing horse-hoof cuff silk robe changpao or dark navy bufu surcoat with square embroidered rank badge, authentic Late Qing Manchu noblewoman headdress for empresses; STRICTLY NO Ming winged hats, NO Song hats, NO modern clothes, NO glasses, NO kerosene lamps). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Late Qing dynasty Beijing West Park Xiyuan imperial garden and Nanhai lake Yingtai island Hanyuan Hall (1908 CE, Guangxu 34th year, cold late autumn November rain), wet imperial glazed tile curved palace roofs, carved white marble balustrades glistening in cold pouring autumn rain over dark misty lake water, dark vermilion wooden palace pillars, wet bluestone courtyards strewn with fallen golden autumn leaves, warm glowing amber beeswax candles and traditional plain horn palace lanterns contrasting against cold blue-grey autumn rain mist (STRICTLY NO modern buildings, NO electric lights, NO glass kerosene lamps, NO power lines, NO modern clothes). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed palace plaques (leave all lintel spaces completely plain bare carved wood or blank), NO couplets, NO wall scrolls with characters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  xiaodelu:
    'A 22-year-old Late Qing dynasty junior imperial palace eunuch attendant man (Xiao Delu), completely clean-shaven smooth youthful pale oval face with NO beard and NO mustache, anxious nervous pleading eyes carrying quiet dread and conscience, wearing a rain-dampened plain dark slate-blue Late Qing palace eunuch cotton-silk robe (changpao) with neat horse-hoof cuffs and a simple black cloth domed Qing eunuch cap without finial knob, humble trembling junior palace servant bearing',
  cuiyugui:
    'A 52-year-old Late Qing dynasty senior chief palace eunuch steward man (Cui Yugui), completely clean-shaven sharp-featured austere weathered face with NO beard and NO mustache, cold calculating narrowed eyes radiating sinister inner-palace authority, wearing an authentic Late Qing dark black-sable-trimmed conical official palace hat (nuanmao) with bright crimson silk tassel and brass finial button, rich dark midnight-blue silk eunuch steward robe with subtle cloud-dragon embroidery, wide dark satin surcoat, and horse-hoof cuffs, intimidating scheming senior imperial eunuch bearing',
  chenbingjun:
    'A 58-year-old Late Qing dynasty senior imperial court physician scholar-official man (Chen Bingjun), lean dignified weary refined Jiangnan scholar face, cautious troubled intelligent eyes, neatly trimmed thin graying mustache and short goatee beard, wearing an authentic Late Qing black velvet winter official court hat (nuanmao) with crimson silk fringe and translucent crystal civil official finial button, dark indigo-black Qing official bufu surcoat with embroidered square civil crane rank badge over dark silk robe and amber wooden court beads, restrained upright yet fearful imperial doctor bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, clean-shaven or bearded status, Late Qing hat/headwear, Late Qing palace attire, cold autumn rain and warm candlelight imperial hall lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, clean-shaven or bearded status, Late Qing hat/headwear, Late Qing palace attire, cold autumn rain and warm candlelight imperial hall lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, clean-shaven or bearded status, Late Qing hat/headwear, Late Qing palace attire, cold autumn rain and warm candlelight imperial hall lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  yt_rel_guangxu:
    'A 38-year-old Late Qing dynasty Chinese Emperor (Emperor Guangxu, Zaitian), pale gaunt refined melancholic imperial face with deep sorrowful resolute eyes, very sparse thin dark mustache, wearing an authentic Late Qing dark imperial golden-ochre silk dragon court robe with dark fur-trimmed winter collar and a black sable Qing imperial court hat with crimson silk fringe and pearl finial, frail isolated tragic monarch bearing',
  yt_rel_cixi:
    'A 73-year-old Late Qing dynasty Empress Dowager (Empress Dowager Cixi), stern aged gaunt imperious Manchu matriarch face with piercing cold commanding eyes and pale ill complexion, wearing an authentic Late Qing black satin Manchu headdress (liangbatou) adorned with subtle green jade hairpins and a crimson silk tassel on the right side, clad in a sumptuous dark plum-and-gold embroidered Late Qing imperial silk jacket with dark sable fur trim and pearl court necklace, formidable dying imperial ruler gravitas',
  yt_rel_yuanshikai:
    'A 49-year-old Late Qing dynasty powerful Grand Councilor minister man (Yuan Shikai), stocky broad-shouldered resolute square-jawed face with sharp calculating ambitious eyes and a thick neat dark mustache, wearing an authentic Late Qing sable-trimmed winter official hat (nuanmao) with crimson silk fringe and coral red 1st-rank finial button, dark indigo-black Qing official bufu surcoat with embroidered square civil rank badge and court beads, imposing shrewd late Qing statesman bearing',
  yt_rel_longyu:
    'A 40-year-old Late Qing dynasty Chinese Empress (Empress Longyu), slender pale pensive melancholic aristocratic Manchu noblewoman face with downcast quiet watchful eyes, wearing an authentic Late Qing black satin Manchu headdress (liangbatou) decorated with understated ivory pearl blossoms and crimson tassel, dressed in a restrained dark muted teal-and-bronze embroidered Late Qing imperial silk robe with white silk neck scarf, silent guarded imperial consort bearing',
};

const SCENES = {
  yt_cover: [
    '16:9',
    'Atmospheric wide cinematic view of Late Qing dynasty Beijing Xiyuan Nanhai lake and the isolated imperial island pavilion of Yingtai (Hanyuan Hall) under cold pouring late autumn rain at dusk: curved imperial glazed tile palace roofs, dark vermilion columns, and carved white marble lake balustrades rising on the right side behind a rain-lashed stone water bridge glowing faintly with two warm amber plain horn palace lanterns (STRICTLY NO characters on lanterns or eaves, completely blank plaques removed), cold rain ripples across the dark mirror lake strewn with wet fallen golden autumn willow leaves, leaving moody cold slate-blue autumn rain negative space on the left side for cinematic poster composition',
  ],
  yt_open_1: [
    '16:9',
    'Moody wide cinematic shot across the cold rain-lashed Nanhai imperial lake in Beijing West Park at twilight (1908): a solitary arched stone and timber water bridge leading out into thick cold blue-grey autumn rain mist toward the isolated Yingtai island imperial palace pavilion whose dark curved glazed roofs and dim flickering amber candlelight behind carved lattice windows look trapped and cut off from the distant north shore palace lights, fallen yellow autumn leaves floating on dark rippling water (STRICTLY NO text, NO plaques, NO modern structures)',
  ],
  yt_open_2: [
    '16:9',
    'Dramatic wide cinematic shot inside a dim candlelit Late Qing imperial palace side gallery of Hanyuan Hall during heavy cold autumn rain at night: a tall senior Qing palace eunuch in dark satin robe and red-tasseled official hat walking silently past rain-wet vermilion pillars carrying a closed dark crimson-lacquered wooden food box with a small blank yellow paper seal strip (NO characters), while a trembling young blue-robed junior eunuch steps back in fear beside flickering tall beeswax candles in bronze palace stands, bare carved lattice doors behind (STRICTLY NO text anywhere)',
  ],
  yt_open_3: [
    '16:9',
    'Solemn cinematic wide shot inside the Late Qing dynasty imperial historiography review chamber at night during cold autumn rain: heavy vermilion palace columns, bare silk screen walls without any inscribed plaques or scrolls, a long polished rosewood desk illuminated by tall burning amber beeswax candles in bronze candlesticks holding stacked thread-bound blank imperial pulse dossiers, a carved wooden night-pass waist tally token, and an imperial yellow-glazed porcelain bowl beside a tarnished silver chopstick, cold blue-grey autumn rain streaking outside carved lattice windows',
  ],
  yt_slot_0: [
    '1:1',
    'Quiet unoccupied interior of the Late Qing dynasty Hanyuan Hall heated study chamber (nuange) on a dreary rainy autumn afternoon (STRICTLY NO people): carved dark rosewood imperial desk beside a silk-draped daybed with folded yellow brocade quilt, a delicate blue-and-white porcelain half-empty gruel bowl and spoon, a small antique silk-wrapped physician wrist pulse pillow and closed blank thread-bound pulse booklet lit softly by warm amber beeswax candles against cold misty autumn rain outside lattice windows',
  ],
  yt_slot_1: [
    '1:1',
    'Atmospheric unoccupied view of the Late Qing dynasty Yingtai island stone water bridge and locked wooden bridge gatehouse under pouring cold late autumn rain at dusk (STRICTLY NO people): dark heavy timber gate doors slightly ajar with iron padlock and chain, wet white marble bridge railings lined with fallen wet yellow willow leaves over dark rippling lake water, one dim traditional carved dark-redwood hexagonal Chinese palace lantern with plain translucent warm amber silk panels hanging under curved glazed tile eaves (STRICTLY NO plaques, NO characters, NO western glass hurricane lamp, NO kerosene lantern, NO glass chimney)',
  ],
  yt_slot_2: [
    '1:1',
    'Tense grim unoccupied interior of the Late Qing dynasty Hanyuan Hall imperial bedchamber on a stormy autumn night (STRICTLY NO people): rumpled pale yellow silk imperial bedsheets on a carved dragon-wood canopy bed behind half-parted gauze curtains, a low rosewood bedside stool holding an overturned porcelain basin and a delicate yellow-glazed covered dessert bowl beside flickering tall beeswax candles casting dramatic restless shadows across dark brick tiles, cold driving rain outside dark lattice windows',
  ],
  yt_slot_3: [
    '1:1',
    'Cold dim unoccupied corridor outside the Late Qing dynasty Imperial Medical Bureau duty room in Xiyuan during dreary autumn rain at twilight (STRICTLY NO people): dark vermilion wooden gallery pillars wet with blown rain, closed carved wooden doors sealed with blank crossed paper strips, a lone rosewood clerk table dimly lit by one beeswax candle holding an old dark indigo embroidered herbal medicine pouch with a subtle unstitched seam, stacked blank medical ledgers, and a brass inkwell',
  ],
  yt_ev_pulse: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing rosewood imperial palace desk lit ONLY by a simple open-flame beeswax pillar candle in a low bronze saucer (STRICTLY NO glass lamp, NO kerosene lamp, NO glass chimney anywhere): an opened aged thread-bound Qing Imperial Medical Bureau pulse dossier booklet of soft yellowing xuan paper covered solely with faint abstract unintelligible vertical ink brush lines, showing a ragged torn missing page edge on the left and a noticeably darker fresh hastily rewritten ink column with a small blurred ink blotch on the right, next to a traditional ceramic inkstone and bamboo brush (STRICTLY NO legible Chinese characters, NO English letters, NO numbers)',
  ],
  yt_ev_tally: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing lacquered wooden desk under warm beeswax candlelight: an authentic Late Qing oval carved dark redwood and aged brass palace night-pass waist tally token decorated ONLY with abstract traditional cloud scroll relief and hanging crimson silk cord (STRICTLY blank of all characters), resting atop an opened rain-spotted thread-bound imperial kitchen dispatch ledger with faint abstract unintelligible vertical ink brush strokes and one clearly empty blank verification box highlighted beside a small round vermilion wax blotch (STRICTLY NO legible Chinese characters, NO letters, NO numbers)',
  ],
  yt_ev_bowl: [
    '1:1',
    'Detailed overhead studio close-up on a dark Qing rosewood palace table under warm beeswax candlelight: an exquisite Late Qing imperial yellow-glazed porcelain dessert bowl with painted golden floral rim and a tiny blank yellow paper seal strip attached to the rim (NO characters), holding a small half-eaten remnant of creamy white fermented milk curd (tala) with subtle fine powdery pale-grey crystalline specks clinging along the inner glazed rim, and a slender antique sterling silver tasting chopstick resting across the bowl edge with its dipped tip clearly tarnished deep matte charcoal-black (STRICTLY NO legible characters, NO modern lab items, NO glass lamps)',
  ],
  yt_end_truth: [
    '16:9',
    'Solemn poignant cinematic wide shot of Beijing West Park Nanhai lake and Yingtai island pavilion at cold crisp dawn just as the heavy autumn rain clears: pale golden sunrise light breaking through receding slate clouds to gild the wet imperial glazed tile roofs and white marble balustrades across calm dark lake water strewn with golden autumn leaves, while in the stone pavilion foreground a neatly bound crimson-silk imperial secret archive box sealed with gold cord rests serenely in morning light (STRICTLY NO modern buildings, NO text)',
  ],
  yt_end_curved: [
    '16:9',
    'Oppressive dim interior of the Late Qing imperial historiography archive hall under relentless cold autumn rain: rows of neatly tied blank imperial yellow-bound official chronicle volumes sealed with fresh red wax strips stacked undisturbed on a dark rosewood table while tall beeswax candles burn motionless behind tightly shut carved lattice doors, heavy gilded silence burying the palace secret',
  ],
  yt_end_scapegoat: [
    '16:9',
    'Bleak rain-soaked grey brick inner palace back alley outside a plain unmarked Late Qing palace service gate in dreary autumn rain (walls and gatehouse are 100% bare plain bricks and dark timber, STRICTLY NO stone plaque, NO text anywhere): a lone young palace eunuch in soaked plain blue robe led away in wooden shackles by two dark-robed imperial guards carrying plain oiled-paper umbrellas while towering yellow-roofed imperial palaces loom untouched through cold autumn rain mist behind, melancholic desaturated tone',
  ],
  yt_end_sealed: [
    '16:9',
    'Cold dim Late Qing Grand Secretariat palace archive vault at dreary autumn twilight in steady rain: a heavy iron-clasped dark wooden archive chest tightly bound with rough hemp rope and blank aged paper seal strips pushed deep into shadowy timber shelving while a freshly snuffed beeswax candle sends up a thin curling wisp of white smoke on a bare rosewood desk in the foreground, haunting unresolved silence',
  ],
  yt_end_partial: [
    '16:9',
    'Half-open dark carved wooden lattice doors of an unoccupied Late Qing imperial hall on Yingtai island looking out over the misty rain-swept Nanhai lake and wet stone bridge strewn with fallen autumn leaves at cold twilight (STRICTLY NO people, STRICTLY NO glass lanterns, NO plaques, NO wall scrolls), inside the foreground a dark rosewood table holding an opened old dark indigo cloth medicine pouch and scattered blank folded medical papers resting half in warm amber beeswax candlelight and half in deep blue-grey shadow',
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
  const calmName = `yt_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`yt_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 YINGTAI ART ASSETS READY!');
