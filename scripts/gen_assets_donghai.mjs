/**
 * 卷宗玖《东海孝妇案》专属西汉写实古风美术批量生成脚本（统一 c9_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：西汉武帝末至宣帝初年六月盛夏亢旱，东海郡郯城，严禁雪景/夜景滥用与明清官服
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、汉服、光影与背景一致
 * - 原始图落盘 art/raw2/c9_*.jpg，自动用 macOS sips 规范压缩至 public/art/c9_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Western Han dynasty (c. 80 BCE) Donghai Commandery courtroom hall during a scorching dry June summer afternoon, warm dusty amber sunlight filtering through high wooden lattice windows, dry ochre and dark lacquered timber shadow background with subtle floating dust motes and soft vignette, 85mm lens, shallow depth of field, chest-up portrait centered, 3/4 turned body looking toward camera, realistic skin texture, authentic Western Han dynasty historical costume (cross-collar right-lapel Han robes, NO Ming/Qing hats, NO square chest rank badges, NO Song long-winged futou hats, NO snow). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Western Han dynasty (c. 80 BCE) Donghai Commandery in Shandong during a harsh three-year June summer drought, parched cracked ochre earth, shimmering dry heat haze, monumental Han rammed-earth and dark timber architecture with grey cylindrical roof tiles, rich film grain and authentic Han dynasty wooden tablets and bamboo slips (NO Ming/Qing style buildings, NO snow, NO bound paper books). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed words on plaques or steles, NO watermarks, NO borders.';

const CHARS = {
  chennu:
    'A 36-year-old Western Han dynasty commoner woman (sister-in-law accuser), sharp narrow features, restless guarded eyes, slightly tanned weathered skin, hair tied in a neat low Han dynasty chignon secured with a plain bone hairpin, wearing an authentic Western Han dynasty coarse muted ochre-brown and faded rust cross-collar right-lapel hemp robe (ruqun/shenyi) with woven dark geometric Han collar trim, shrewd yet uneasy bearing',
  wangcheng:
    'A 48-year-old Western Han dynasty harsh deputy commandery magistrate man (Commandery Assistant), lean stern face, cold calculating narrow eyes, thin neatly trimmed dark goatee and mustache, wearing an authentic black lacquered Western Han dynasty jinxian guan official cap with silk chin cords and a solemn dark charcoal-black and deep crimson cross-collar right-lapel wide-sleeved Han silk official robe with geometric cloud-scroll brocade trim (NO square rank badge, NO Song winged hat), arrogant calculating presence',
  zhaoyuyuan:
    'A 56-year-old Western Han dynasty veteran county prison clerk man (Prison Scribe), lined weary weathered face, deep-set anxious eyes, short graying beard and mustache, wearing an authentic Western Han dynasty dark cloth ze headwrap cap (pingjin ze) and a worn slate-grey and dull brown cross-collar right-lapel Han clerk robe with hemp waist cord, cautious burdened expression',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, cap, beard if any, clothing, warm summer courtroom lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and cold, chin slightly pulled back, guarded suspicious eyes staring defensively at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, cap, beard if any, clothing, warm summer courtroom lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of hot nervous sweat on forehead and temples, panicked eyes darting slightly aside, tense stiff mouth, visibly guilty and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, cap, beard if any, clothing, warm summer courtroom lighting, background, and framing unchanged. ONLY change the facial expression: pale drained face, eyebrows raised in distress and collapse, reddened teary eyes, mouth slightly parted, drenched in sweat, emotionally shattered.',
};

const RELATED = {
  c9_rel_zhouqing:
    'A 28-year-old Western Han dynasty virtuous widowed peasant woman (Zhou Qing, the Filial Daughter-in-law of Donghai), gentle dignified pale face, clear resolute sorrowful eyes, plain neat low Han bun with a simple wooden hairpin, wearing a clean worn undyed off-white coarse linen cross-collar right-lapel Han mourning robe, warm golden summer dust light casting a tragic noble halo behind her',
  c9_rel_yugong:
    'A 60-year-old Western Han dynasty upright judicial official man (Duke Yu / Yu Gong, Justice Clerk of Donghai), kind wise square face, deeply compassionate righteous eyes, long silver-streaked beard, wearing an authentic Western Han black lacquered jinxian guan cap and deep indigo-black cross-collar right-lapel Han official robe holding rolled bamboo slips loosely near his chest, noble scholarly dignity',
  c9_rel_popo:
    'A 68-year-old Western Han dynasty frail elderly peasant woman (Mother Chen), thin deeply wrinkled kind face, gentle tired eyes full of quiet maternal sorrow, silver-white hair neatly bound in a cloth kerchief in Han style, wearing a simple patched muted grey-brown coarse hemp cross-collar Han robe in warm dusty cottage light',
  c9_rel_oldtaishou:
    'A 52-year-old Western Han dynasty severe high-ranking Commandery Governor man (Former Governor of Donghai), standing chest-up portrait only (NO chair, NO desk, NO papers, NO wall banners), heavy stern jaw, cold imperious gaze, thick dark beard, wearing an imposing black lacquered Western Han high official jinxian guan cap with red chin cords and opulent deep crimson-black cross-collar right-lapel Han silk robe with bronze-gold cloud-scroll woven collar borders, bare wooden pillars and warm shadowed plaster wall behind him, ruthless authoritarian aura',
};

const SCENES = {
  c9_cover: [
    '16:9',
    'Monumental Western Han dynasty Donghai Commandery government hall and twin stone que gate towers under a blinding hazy scorching June summer sky during a three-year drought, dark timber grand courtroom roof and red pillars positioned on the right side glowing with dusty golden afternoon sunbeams, vast parched cracked ochre-earth courtyard and drifting hot dust haze occupying the left side for movie poster negative space, solemn tragic historical mystery atmosphere, NO snow, NO rain',
  ],
  c9_open_1: [
    '16:9',
    'Wide cinematic aerial landscape of Western Han dynasty Donghai countryside and ancient walled Tancheng town in scorching June summer drought, miles of parched cracked ochre fields, dried-up riverbed, withered crops shimmering under blinding pale golden sun and swirling warm dust haze',
  ],
  c9_open_2: [
    '16:9',
    'Wide cinematic shot inside the sunlit stone courtyard of a Western Han dynasty commandery hall during a blazing summer afternoon, an elderly Han judicial official in dark cross-collar robe kneeling on the stone steps clutching a thick bundle of bamboo scroll dossiers in grief while stern high officials stand aloof beneath the heavy dark timber portico eaves',
  ],
  c9_open_3: [
    '16:9',
    'Close-up cinematic still life on a Western Han dynasty black-and-red lacquered low judicial desk bathed in a diagonal shaft of dusty June sunlight, unrolled bamboo slip dossiers tied with hemp cords, a wooden writing tablet showing faint pale knife-scraped wood shavings beside a bronze Han scribe knife (shudao), inkstone, and a carved bronze official seal, abstract unreadable brush marks only, NO legible characters',
  ],
  c9_slot_0: [
    '1:1',
    'Modest Western Han dynasty rural rammed-earth courtyard cottage in Donghai village under harsh hot summer sunlight, dried thatched and clay-tile eaves, dusty wooden doorway slightly ajar, withered jujube tree and empty dry clay water jar in the yard, quiet ominous midday stillness',
  ],
  c9_slot_1: [
    '1:1',
    'Dim suffocating interior of a Western Han dynasty commandery prison interrogation chamber during hot summer, harsh shafts of dusty ochre sunlight piercing through high narrow wooden bars, heavy wooden bamboo-rod rack and hemp ropes in deep shadow, bronze oil lamp on a low lacquer bench',
  ],
  c9_slot_2: [
    '1:1',
    'Grand courtyard steps of a Western Han dynasty commandery government hall in scorching midday sun, monumental dark timber pillars, stone stairs casting sharp hot shadows, scattered tied bamboo scroll bundles resting beside the red lacquered threshold',
  ],
  c9_slot_3: [
    '1:1',
    'Desolate earthen burial mound (Han dynasty peasant tomb) on the parched southern outskirts of Tancheng under a blinding hazy June drought sky, cracked dry yellow earth, withered grass swaying in hot dusty wind, a lone weathered wooden offering post and wilted white hemp ribbons',
  ],
  c9_ev_neighbor: [
    '1:1',
    'Detailed overhead close-up on a dark Western Han lacquered desk of an unrolled bundle of aged bamboo slips tied with hemp cords alongside a pale wooden land-deed tablet bearing a small red clay sealing impression (fengni), surrounded by warm dusty summer sunlight, abstract unreadable ink brush strokes only, NO legible text',
  ],
  c9_ev_torture: [
    '1:1',
    'Detailed overhead close-up on a dark wooden prison table of weathered bamboo interrogation slips stained with faint dried crimson smudges, a splintered wooden writing tablet with visible pale scraped wood-knife gouges where old ink was shaved away, a bronze Han scribe knife and heavy split-bamboo bastinado rod beside them, NO legible characters',
  ],
  c9_ev_petition: [
    '1:1',
    'Detailed overhead close-up on a lacquered judicial desk of a weathered grey-black ink rubbing rolled sheet from an ancient stone memorial stele (abstract faint weathered stone pattern, NO legible words) beside a torn corner wooden execution tally board with a streak of cinnabar red ink and hemp cord under warm summer window light',
  ],
  c9_end_truth: [
    '16:9',
    'Dramatic cinematic wide shot of a Western Han dynasty governor in black-and-crimson Han ceremonial robes bowing solemnly in ritual sacrifice before an earthen burial mound in the southern suburbs of Donghai, bronze tripod ding incense burner sending smoke skyward as massive dark rain clouds break open into pouring golden-lit summer monsoon rain soaking the cracked earth at last, cathartic majestic vindication',
  ],
  c9_end_curved: [
    '16:9',
    'Scorching hazy June afternoon outside the imposing closed vermilion timber gates of the Western Han Donghai Commandery hall, blistering white-gold sun beating down on empty cracked courtyard stones, swirling yellow dust clouds rising over parched farmland in the distance, oppressive ironic calm',
  ],
  c9_end_scapegoat: [
    '16:9',
    'Hot dusty Western Han county road outside Tancheng earthen city wall under harsh pale afternoon glare, a lone bound peasant woman in coarse hemp robe led away by two Han halberd guards through dry yellow dust while the towering commandery hall rooftops stand untouched behind them, bleak desaturated ochre tone',
  ],
  c9_end_sealed: [
    '16:9',
    'Dim hot dusty Han dynasty archive storeroom inside the commandery hall, tall wooden racks stacked with hemp-tied bundles of bamboo and wooden dossiers covered in dust, a thin beam of late afternoon amber sunlight catching drifting dust motes over a freshly sealed lacquer archive chest',
  ],
  c9_end_partial: [
    '16:9',
    'Half-open heavy wooden lattice doors of a Western Han courtroom looking out onto a blinding dusty summer drought courtyard, completely bare plain rammed-earth interior wall on the left (STRICTLY NO hanging banners, NO wall scrolls, NO plaques, NO characters anywhere), scattered unrolled blank bamboo slips on a low black lacquer desk inside, dramatic contrast of harsh golden drought light and deep interior shadows, melancholic unresolved mood',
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
  const calmName = `c9_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`c9_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 CASE-9 ART ASSETS READY!');
