/**
 * 朝堂大狱《于谦「意欲」案》专属明代天顺元年北京雨雪宫城与诏狱写实古风美术批量生成脚本（统一 yuqian_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：明 · 天顺元年正月十六至廿二日（公元 1457 年）北京南宫、东华门与锦衣卫诏狱，
 *   隆冬寒雪冻雨（sleet），冰冷青灰雪霰与暖琥珀蜂蜡烛光强烈对比；严守明代乌纱帽、圆领补服、翼善冠、飞鱼服形制，
 *   严禁清代辫子/顶戴花翎/旗头、宋代极长硬直展脚幞头与现代物件；严格无文字无牌匾错字
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、明代官服、光影与背景一致
 * - 原始图落盘 art/raw2/yuqian_*.jpg，自动用 macOS sips 规范压缩至 public/art/yuqian_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Mid-Ming dynasty Beijing Forbidden City West Courtroom and Jinyiwei Imperial Prison (1457 CE, Tianshun first year) during a freezing winter sleet and snowstorm night, cold steel-blue driving sleet and wet snow visible through dark vermilion carved Ming wooden lattice doors behind, contrasted with warm flickering amber beeswax candlelight illuminating the face from the side, dark timber columns and plain bare grey plaster courtroom wall background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Ming dynasty attire (Ming black gauze wushamao hat with medium rounded oval side wings, Ming round-collar official robe yuanlingpao with embroidered square rank badge buzi and jade-inlaid leather belt, or Ming Jinyiwei feiyufu embroidered robe; STRICTLY NO Qing dynasty braided queues, NO Manchu conical hats or peacock feathers, NO Song ultra-long straight stiff horizontal hat wings, NO modern objects). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Mid-Ming dynasty Beijing (1457 CE, Tianshun first year) Forbidden City Nanggong Southern Palace, Donghuamen Gate, and Jinyiwei Imperial Prison during freezing winter sleet and wind-driven wet snow, deep crimson palace walls dusted with slushy snow, glazed palace roof tiles glistening with icy sleet, warm glowing amber beeswax candles and Ming red-tasseled palace horn lanterns contrasting against cold steel-blue winter sleet (STRICTLY NO Qing queues, NO Manchu architecture badges, NO modern objects, NO glass hurricane lamps, NO electric lights). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed plaques, NO wall scrolls with characters, NO banners with text, NO watermarks, NO borders.';

const CHARS = {
  linzhen:
    'A 35-year-old Ming dynasty Jinyiwei imperial guard investigator officer man (Lin Zhen), earnest weathered modest face, cautious uneasy eyes with quiet moral tension, neat short dark mustache, wearing an authentic Ming dynasty black lacquered Jinyiwei brimmed guard hat with upturned dark brim (NOT Qing red-tasseled hat) and a sleet-dampened deep indigo-black Ming dynasty Jinyiwei embroidered feiyufu cross-collar robe (yisa) with muted gold cloud patterns and a dark leather waist belt (STRICTLY NO Qing queue, NO modern gear), restrained anxious officer bearing',
  xuyouzhen:
    'A 50-year-old Ming dynasty Grand Secretary senior court statesman man (Xu Youzhen), lean sharp austere scholarly face, cold calculating narrowed eyes, neat graying thin beard and mustache, wearing an authentic Ming dynasty black gauze official wushamao hat with medium rounded oval side wings and a deep crimson silk Ming round-collar official robe (yuanlingpao) with a finely embroidered golden crane square chest rank badge (buzi) and jade-plaque belt (STRICTLY NO Qing hat, NO Song ultra-long straight wings), frosty shrewd aristocratic bearing',
  shiheng:
    'A 51-year-old Ming dynasty veteran military duke general man (Shi Heng, Duke of Zhongguo), broad rugged weathered face, thick furrowed eyebrows, proud domineering eyes with concealed tension, full trimmed dark beard and mustache, wearing an authentic Ming dynasty dark steel-and-crimson ceremonial military duke robe (mangpao / zhaojia over dark scale-armor collar, dark crimson silk with subtle woven gold beast medallion and wide Ming leather war-belt) and a Ming black gauze official hat with short rounded wings (STRICTLY NO Qing hat or queue), imposing aggressive veteran general bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Ming hat/headwear, beard if any, Ming attire, cold winter sleet and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Ming hat/headwear, beard if any, Ming attire, cold winter sleet and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Ming hat/headwear, beard if any, Ming attire, cold winter sleet and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in cold sweat, emotionally shattered.',
};

const RELATED = {
  yuqian_rel_yingzong:
    'A 30-year-old Ming dynasty Emperor (Emperor Yingzong Zhu Qizhen), dignified pale slightly weary royal features, conflicted hesitant eyes carrying years of confinement, neat dark trimmed imperial mustache and short beard, wearing an authentic Ming dynasty black gauze winged imperial crown (yishanguan with two small upward-folded rear tabs, STRICTLY NO Qing hat) and a rich golden-ochre Ming dynasty round-collar dragon robe (longpao) with embroidered circular dragon medallions, bathed in warm palace candlelight with freezing winter sleet outside carved vermilion lattice windows, solemn conflicted sovereign gravitas',
  yuqian_rel_yuqian:
    'A 59-year-old Ming dynasty heroic Minister of War and Grand Guardian statesman (Yu Qian), noble resolute weathered face, calm fearless upright eyes, silver-streaked scholarly beard and mustache, wearing an authentic Ming dynasty black gauze official wushamao hat with rounded side wings and a plain austere dark crimson-brown Ming dynasty round-collar official robe showing subtle wear of honest poverty (STRICTLY NO Qing hat, NO extravagant jewels), standing straight in dim candlelit freezing sleet courtyard, unyielding righteous martyr dignity',
  yuqian_rel_wangwen:
    'A 64-year-old Ming dynasty senior Grand Secretary scholar-official (Wang Wen), stern angular elderly scholarly face, indignant sharp upright eyes, white-streaked full beard and mustache, wearing an authentic Ming dynasty black gauze official wushamao hat with rounded side wings and a deep scarlet-crimson Ming round-collar official robe with embroidered square rank badge, holding a plain ivory Ming court tablet (hu) firmly at chest height (STRICTLY NO text on tablet), fierce outspoken integrity',
  yuqian_rel_caojixiang:
    'A 55-year-old Ming dynasty powerful senior palace eunuch Director of Ceremonial (Cao Jixiang), smooth pale clean-shaven (strictly NO beard, NO mustache) sharp-featured calculating face, cold scheming eyes, wearing an authentic Ming dynasty black gauze round-crowned eunuch official hat (neiguan hat without long wings) and a deep plum-crimson Ming eunuch embroidered mang-pattern round-collar silk robe with wide jade belt (STRICTLY NO Qing attire), sinister quiet inner-court power',
};

const SCENES = {
  yuqian_cover: [
    '16:9',
    'Atmospheric wide cinematic view of Ming dynasty Beijing Forbidden City Donghuamen Gate and deep vermilion palace walls at night during freezing driving winter sleet and wet snow: towering curved glazed palace eaves and dark crimson gate towers rising on the right side glowing faintly with warm amber palace lanterns, icy sleet streaking across slush-covered marble flagstones, an abandoned wooden palace beam and a single discarded crimson official tassel lying in dark wet snow on the lower right, leaving moody cold slate-blue sleet-filled winter night negative space on the left side for cinematic poster composition',
  ],
  yuqian_open_1: [
    '16:9',
    'Dramatic wide cinematic shot of the Ming dynasty Southern Palace (Nanggong) in Beijing during a freezing sleet night in January 1457: armoured Ming soldiers and court conspirators carrying flickering red-tasseled horn lanterns surging past a breached brick palace wall dusted with wet snow, crimson palace gates forced open under icy wind-driven sleet, urgent chaotic palace coup atmosphere',
  ],
  yuqian_open_2: [
    '16:9',
    'Wide cinematic shot of the snow-and-sleet-swept white marble courtyard before Ming Fengtian Hall at frigid dawn: ranks of Ming court officials in crimson round-collar robes and black wushamao hats standing shocked in freezing sleet as Jinyiwei guards in dark feiyufu robes and brimmed hats seize two dignified elderly Ming ministers beneath dripping glazed eaves, tense tragic morning arrest',
  ],
  yuqian_open_3: [
    '16:9',
    'Cinematic wide shot inside the grim candlelit Ming Jinyiwei Imperial Prison courtroom (West Courtroom) during freezing sleet night: tall dark vermilion lacquer pillars, flickering beeswax candles casting warm orange pools across a dark judicial table holding blank folded dossiers, an intact brass palace seal tally box, and a wooden archive chest, driving blue sleet visible outside barred Ming timber windows',
  ],
  yuqian_slot_0: [
    '1:1',
    'Ming dynasty Beijing Southern Palace (Nanggong) outer crimson brick wall and locked heavy timber gate at midnight under driving winter sleet and wet snow (STRICTLY NO people), a thick wet timber battering log resting against broken snow-dusted bricks beside a single fallen glowing Ming horn lantern on glistening icy bluestones, stark suspenseful night coup aftermath',
  ],
  yuqian_slot_1: [
    '1:1',
    'Unoccupied empty Ming dynasty Grand Secretariat East Cabinet study room at freezing dawn (STRICTLY NO people), a single flickering amber beeswax pillar candle in a simple bronze saucer candlestick on a dark hardwood official desk (STRICTLY NO glass lamp, NO kerosene lamp) illuminating a half-rolled blank yellowish mulberry-paper memorial scroll tucked partly inside a dark waxed cloth pouch, sleet and snow visible through carved vermilion Ming lattice doors',
  ],
  yuqian_slot_2: [
    '1:1',
    'Sparse humble interior of an honest Ming statesman residence in Beijing during freezing winter sleet (STRICTLY NO people): bare grey brick walls, simple worn dark wooden furniture, and in the center an opened heavy wooden storage chest revealing a folded untouched crimson-gold Ming imperial python ceremonial robe (mangyi) and an ornate sheathed ceremonial sword still wrapped with intact yellow silk seals, warm beeswax candlelight highlighting austere purity',
  ],
  yuqian_slot_3: [
    '1:1',
    'Solemn unoccupied Ming dynasty West Courtroom tribunal chamber at freezing dusk during sleet storm (STRICTLY NO people), dark carved hardwood judicial bench with a pair of burning tall beeswax candles, a red-lacquered Ming court docket ledger lying beside an empty iron brazier with dying embers, icy sleet clinging to lattice windowpanes outside, oppressive impending doom',
  ],
  yuqian_ev_inventory: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming lacquered hardwood tribunal desk lit by warm amber candlelight: an open thread-bound Ming official inventory ledger with faint abstract unintelligible brush strokes whose final right-hand page shows a freshly torn jagged vertical paper edge with a tiny surviving strip of faint ink beside a folded corner of rich untouched gold-embroidered crimson silk sleeve and an ornate ceremonial bronze sword hilt wrapped in yellow silk seal ribbon (STRICTLY NO legible Chinese characters or letters)',
  ],
  yuqian_ev_memorial: [
    '1:1',
    'Detailed overhead studio close-up on a dark Ming carved wooden desk under warm beeswax candlelight: an unfolded cream-yellow Ming official palace memorial accordion-fold booklet (zouzhe / tiben) covered only with faint abstract unintelligible vertical brush lines, its folded back corner turned up revealing a small cluster of finer darker abstract brush marks in the margin, resting half-pulled out of a dark oiled-cloth Jinyiwei confiscation pouch beside a black-stone inkslab (STRICTLY NO legible Chinese characters or letters)',
  ],
  yuqian_ev_tally: [
    '1:1',
    'Detailed macro studio close-up on a dark wooden tribunal table in warm candlelight against plain bare dark timber walls (STRICTLY NO hanging wall scrolls, NO calligraphy anywhere): a carved dark red lacquer Ming Ministry of Rites treasury box opened to display two gleaming heavy embossed brass-and-gold imperial oval dispatch tallies (jinpai xinfu with cloud relief patterns, NO characters) still tightly sealed with intact faded yellow silk cords and unbroken wax seals, juxtaposed next to a visibly fresh crisp blank white paper sheet bearing a blurred wet half-smudged crimson vermilion square ink blot corner with purely abstract geometric cloud borders (STRICTLY NO English letters, NO Latin letters, NO legible text, NO Chinese characters)',
  ],
  yuqian_end_truth: [
    '16:9',
    'Majestic cinematic wide shot of Ming dynasty Beijing Forbidden City palace rooftops and inner marble courtyard at crisp winter daybreak as dark sleet clouds part, brilliant golden morning sunlight illuminating snow-dusted glazed yellow-and-crimson Ming eaves and icicles melting into bright drops, with ONLY ancient Ming dynasty palace watchtowers and distant snow-covered misty mountains along the horizon (STRICTLY NO modern skyline, NO modern buildings, NO apartment blocks, NO skyscrapers), a cleanly tied blank crimson-wrapped official review dossier with NO title label resting atop a sunlit white marble balustrade, triumphant righteous historical dignity',
  ],
  yuqian_end_curved: [
    '16:9',
    'Quiet dim interior of the Ming dynasty Grand Secretariat courtroom under steady cold winter sleet, neatly stacked blank official court chronicles sealed with fresh red wax resting undisturbed on a polished dark lacquer desk while tall beeswax candles burn steadily behind closed vermilion lattice doors, stifling bureaucratic calm masking grave injustice',
  ],
  yuqian_end_scapegoat: [
    '16:9',
    'Bleak sleet-soaked grey brick lane outside a plain unmarked Ming dynasty Beijing prison archway in dreary winter sleet (the grey brick wall above the arched gate is 100% bare plain bricks, STRICTLY NO stone plaque, NO carved lintel sign, NO inscribed tablet, NO text anywhere), a lone stripped low-ranking guard officer in rumpled wet dark tunic escorted away in chains by two Ming soldiers wearing straw rain cloaks while towering crimson palace roofs loom untouched through icy winter mist behind, desaturated melancholic tone',
  ],
  yuqian_end_sealed: [
    '16:9',
    'Cold dim Ming dynasty Censorate archive vault at freezing winter dusk in driving sleet, a wooden case chest tightly bound in rough hemp rope and blank paper seals pushed deep onto high dark timber shelves while a dying beeswax candle sends up a thin wisp of white smoke on a bare stone table in the foreground, haunting unresolved gloom',
  ],
  yuqian_end_partial: [
    '16:9',
    'Half-open dark vermilion carved wooden lattice doors of the Ming dynasty West Courtroom looking out onto snow-and-sleet-covered stone courtyard in cold misty twilight, completely bare plain plaster walls (NO plaques, NO wall scrolls), an opened lacquer tally box and scattered unrolled blank scrolls resting half in warm amber candlelight and half in deep slate shadow',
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
  const calmName = `yuqian_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`yuqian_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 YUQIAN ART ASSETS READY!');
