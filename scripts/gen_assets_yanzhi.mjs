/**
 * 稗官公案《胭脂绣鞋冤案》专属清初顺治末年山东东昌府晨雾写实古风美术批量生成脚本（统一 yz_ 前缀）
 * 共 32 张：封面(1) + 开场(3) + 时辰场景(4) + 3 证人×4 表情(12) + 4 关联人物(4) + 3 物证(3) + 5 结局(5)
 * - 时代与气候硬约束：清 · 顺治末年（公元 1661 年），山东东昌府（聊城）青瓦深巷、卞宅后园、南关酒肆与学使公署，
 *   夏夜雨霁与清晨薄雾（dawn-mist），鲁西晨雾冷银青光与公堂暖橘蜂蜡烛光冷暖对比；
 *   严守清初服制：男子清初剃发留辫、清式长衫/短褐与顺治官帽（红缨顶戴、圆领补服马蹄袖），
 *   汉族民间女子严守“男从女不从”穿清初汉女斜襟袄裙与脑后素雅发髻（绝非晚清满洲大拉翅两把头！）；
 *   严禁明代乌纱帽、宋代长翅幞头、玻璃煤油灯、现代物件及一切可读文字牌匾
 * - 证人 4 表情以 calm 图为参考图做图生图编辑，严格保持同人物五官、服饰、光影与背景一致
 * - 原始图落盘 art/raw2/yz_*.jpg，自动用 macOS sips 规范压缩至 public/art/yz_*.jpg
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
  'Cinematic historical drama film still, photorealistic portrait photography, Early Qing dynasty Shunzhi reign (1661 CE) inside the solemn Shandong Provincial Education Commissioner courtroom in Dongchang Prefecture (Liaocheng) during a cool silvery summer-morning mist after night rain, dramatic cool-warm lighting contrast: pale silver-blue misty dawn window light on one side against warm flickering amber beeswax candlelight on the subject face, dark weathered northern Chinese timber pillars and plain carved lattice wooden screens background with subtle vignette, 85mm lens, shallow depth of field, chest-up portrait centered with comfortable headroom, 3/4 turned body looking toward camera, realistic skin texture, authentic Early Qing 1661 Shandong attire ONLY (for men: Early Qing shaved front forehead with back queue, Qing domed silk skullcap guapimao or early Qing conical official hat with crimson silk fringe, Qing side-fastening changshan robe or coarse cotton duanhe; for Han Chinese commoner women: authentic Early Qing Han women side-fastening silk/cotton jacket ao with neat low chignon hair bun pinned at back of head — STRICTLY NO late-Qing Manchu liangbatou winged headdress, NO Ming winged wushamao official hats, NO Song hats, NO modern glasses or clothing). STRICTLY NO text, NO Chinese characters, NO calligraphy, NO plaques with letters, NO watermarks, NO borders.';

const SCENE_STYLE =
  'Cinematic historical drama film still, photorealistic photography, Early Qing dynasty Shunzhi reign (1661 CE, late summer night rain clearing into cool silvery dawn mist) in Dongchang Prefecture (Liaocheng, Shandong Province): northern Chinese grey-brick courtyard alleys, dark wet pottery-tiled eaves, wooden lattice windows, moss-rimmed courtyard wells, rustic tavern lanes, and solemn Early Qing prefectural yamen courtroom, cool silver-blue early morning fog contrasted with warm glowing amber beeswax candles in brass candlesticks and plain oiled-paper lanterns (STRICTLY NO glass kerosene lamps, NO glass lamp chimneys, NO modern electric lights, NO Ming official winged hats, NO modern objects). STRICTLY NO text, NO Chinese characters, NO legible calligraphy, NO inscribed wooden plaques (leave all lintel spaces completely plain bare wood), NO couplets, NO street shop signs with letters, NO watermarks, NO borders.';

const CHARS = {
  wangshi:
    'A 31-year-old Early Qing dynasty Han Chinese neighborhood housewife woman in Shandong (Madam Wang), lively sharp-featured pretty oval face with subtle pale powder and lightly rouged lips, quick anxious clever eyes masking guilty unease, glossy black hair combed smoothly into an authentic Early Qing Han Chinese woman neat low back chignon bun adorned with a delicate plain silver hairpin and tiny osmanthus blossom ornament (STRICTLY NO Manchu liangbatou headdress), wearing an authentic Early Qing muted sage-green figured silk side-fastening jacket (Han ao) with dark plum piped edges over a pale inner collar, defensive gossipy yet flustered bearing',
  maoda:
    'A 34-year-old Early Qing dynasty Shandong street ruffian and tavern rogue man (Mao Da), coarse stocky weathered ruddy face with thick knitted brows, rough short beard stubble, sly brazen swaggering eyes, authentic Early Qing shaved front forehead with messy dark hair tied into a back queue tucked behind his collar, wearing a worn coarse ash-grey hemp short-jacket (duanhe) loosely fastened over a dark soiled cotton under-shirt with a faded cloth waist sash, rough bullying crafty bearing',
  sujie:
    'A 27-year-old Early Qing dynasty rakish young licentiate scholar man in Shandong (Su Jie), handsome pale smooth clean-shaven face with delicate arched brows and shifty frivolous eyes masking nervous dread, authentic Early Qing shaved front forehead wearing a neat dark indigo silk round scholar skullcap (guapimao) fitting cleanly inside frame, clad in an authentic Early Qing pale moon-white and soft celadon-blue silk scholar long robe (changshan) with narrow cuffs, slick nervous libertine scholar bearing',
};

const MOOD_EDITS = {
  guarded:
    'Keep the EXACT same person, face, age, hair, Early Qing headwear/hairpins, beard/stubble or clean feminine face, Early Qing attire, cool dawn mist and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: brows furrowed tightly, lips pressed firm and tense, chin slightly drawn back, guarded defensive suspicious eyes staring at the camera.',
  sweating:
    'Keep the EXACT same person, face, age, hair, Early Qing headwear/hairpins, beard/stubble or clean feminine face, Early Qing attire, cool dawn mist and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: glistening beads of cold nervous sweat on forehead and temples, startled uneasy eyes glancing slightly aside, tense stiff mouth, visibly rattled and cornered.',
  broken:
    'Keep the EXACT same person, face, age, hair, Early Qing headwear/hairpins, beard/stubble or clean feminine face, Early Qing attire, cool dawn mist and warm candlelight courtroom lighting, background, and framing unchanged. ONLY change the facial expression: natural slightly pale human skin tone (NEVER grey, NEVER zombie-like), eyebrows raised in deep anguish and collapse, moist reddened eyes, trembling slightly parted mouth in defeat, emotionally shattered.',
};

const RELATED = {
  yz_rel_yanzhi:
    'A 17-year-old Early Qing dynasty virtuous Han Chinese maiden woman in Shandong (Yanzhi, daughter of Veterinarian Bian), delicate gentle pale oval face with tear-moistened sorrowful dark eyes and pure refined grace, glossy black hair styled in an authentic Early Qing modest Han maiden neat low chignon bun secured with a simple white cloth mourning ribbon and plain jade pin (STRICTLY NO Manchu liangbatou headdress), wearing an authentic Early Qing understated pale blush-ivory and soft mist-grey Han side-fastening linen-silk jacket, poignant grieving innocence',
  yz_rel_eqiusun:
    'A 25-year-old Early Qing dynasty wrongfully accused young white-robed licentiate scholar man (E Qiusun), slender pale upright handsome face showing faint bruises of prison torture yet unbroken calm integrity in his clear dark eyes, authentic Early Qing shaved front forehead with unbound slightly disheveled dark queue, wearing a dust-stained plain white cotton scholar long robe (changshan) with a weathered light wooden prison neck cangue resting on his shoulders, noble tragic wrongful-imprisonment dignity',
  yz_rel_wunandai:
    'A 49-year-old Early Qing dynasty Prefectural Magistrate official man (Wu Nandai, Prefect of Dongchang), stern square-jawed authoritative middle-aged face with neatly trimmed dark mustache and short goatee, impatient proud sharp eyes, wearing an authentic Early Qing Shunzhi-era black satin winter/cool-morning conical official hat (nuanmao) with bright crimson silk fringe and dark blue finial button fitting cleanly inside frame, dressed in an authentic Early Qing deep navy-black official bufu surcoat with square embroidered civil bird rank badge over a dark silk robe with horse-hoof cuffs and wooden court beads, rigid hasty official bearing',
  yz_rel_bianfu:
    'A 54-year-old Early Qing dynasty honest Shandong elderly livestock veterinarian man (Old Bian), kindly deeply wrinkled sun-tanned rustic face with short graying beard and gentle honest eyes, authentic Early Qing shaved front forehead wearing a humble worn dark brown cotton cloth skullcap, dressed in a simple weathered russet-brown coarse cotton quilted peasant jacket over dark linen tunic, warm humble honest fatherly demeanor',
};

const SCENES = {
  yz_cover: [
    '16:9',
    'Atmospheric cinematic wide view of an Early Qing dynasty Shandong Dongchang Prefecture (Liaocheng) historic grey-brick courtyard alley and solemn dark-timber Education Commissioner yamen gate rising on the right side in cool silvery summer dawn mist after rain, wet dark curved pottery-tiled eaves and rain-slicked bluestone steps glowing softly under two warm amber plain oiled-paper lanterns (STRICTLY NO hanging wooden plaques or text), ONE SINGLE solitary vivid crimson embroidered Chinese silk woman slipper (STRICTLY ONLY ONE single shoe, NEVER a pair of two shoes) lying abandoned near mossy wet flagstones in the misty foreground shadow, swirling pale silver-blue dawn fog and distant willow silhouettes filling the left side for cinematic poster negative space, STRICTLY NO text, NO plaques, NO characters',
  ],
  yz_open_1: [
    '16:9',
    'Atmospheric cinematic wide shot inside a quiet Early Qing dynasty Shandong grey-brick residential courtyard (Bian family home) at misty pre-dawn twilight after light summer rain, damp moss-rimmed stone well beside a dark timber west corridor where an overturned wooden lantern flickers dimly on wet flagstones next to a single vivid crimson embroidered Chinese silk slipper resting near dark wet soil and faint crimson bloodstain in shadow, misty grey-tiled eaves and garden wall behind, gripping classic Chinese mystery mood, STRICTLY NO text',
  ],
  yz_open_2: [
    '16:9',
    'Poignant cinematic wide shot inside a grim dimly lit Early Qing dynasty Dongchang Prefecture prison cell at chilly misty dawn, cold silver-blue morning mist light filtering through heavy dark timber prison bars onto wet grey flagstones where a slender young Early Qing scholar man with authentic Early Qing shaved front forehead and back braided queue (STRICTLY NO Ming topknot hair bun) in a torn dust-stained white scholar robe wearing a wooden neck cangue sits upright in quiet despair beside wooden ankle-press interrogation rods lying in shadow, plain oiled-paper candle lantern on wooden bench (STRICTLY NO glass lamp), deeply atmospheric wrongful imprisonment drama, STRICTLY NO text',
  ],
  yz_open_3: [
    '16:9',
    'Solemn atmospheric cinematic wide interior shot inside the Early Qing dynasty Shandong Provincial Education Commissioner courtroom in Dongchang during cool silvery dawn mist, pale silver-blue morning fog drifting outside tall open carved wooden lattice doors contrasted with ten warm flickering amber beeswax candles on brass candlesticks along a crimson-draped magistrate bench where a refined upright Early Qing scholar-official (Shi Runzhang) in deep indigo official robe and crimson-fringed Qing official hat examines a single crimson silk slipper and wooden tablets on the desk, completely plain bare dark timber beams above with STRICTLY NO hanging plaques or calligraphy anywhere, compelling judicial intelligence',
  ],
  yz_slot_0: [
    '1:1',
    'Atmospheric Early Qing dynasty narrow grey-brick Shandong residential alley outside a dimly lit carved wooden lattice window at night after light rain, warm candlelight glowing softly through oiled window paper onto crushed wild mugwort weeds in damp dark mud beneath the windowsill where deep worn straw-sandal footprints and two antique round-hole bronze coins glisten faintly in dark shadow, secretive eavesdropping suspense, STRICTLY NO text',
  ],
  yz_slot_1: [
    '1:1',
    'Atmospheric Early Qing dynasty quiet moon-misty rear garden of a Shandong courtyard house at midnight third watch, grey-brick arched garden gate draped with damp summer vines, a half-open dark wooden lattice boudoir window glowing softly from deep inside with warm beeswax candlelight (STRICTLY NO glass kerosene lamp, NO glass chimney, NO oil lamp sitting on windowsill), a blurred dark male intruder silhouette escaping through the misty garden archway while ONE SINGLE vivid crimson embroidered silk woman slipper rests on the damp bluestone steps below the window, tense nocturnal intrusion mood, STRICTLY NO text',
  ],
  yz_slot_2: [
    '1:1',
    'Somber atmospheric pre-dawn fifth-watch scene inside the mossy grey-brick courtyard of the Bian home in cool thick morning mist, beside a damp moss-covered stone well and reddish clay soil patch rests a heavy rough splintered wooden horse-tethering club (short wooden pestle) next to large worn straw-sandal mud prints leading toward a low grey-tiled west courtyard wall, grim murder-scene mystery still life, STRICTLY NO text',
  ],
  yz_slot_3: [
    '1:1',
    'Solemn candlelit interior close-wide view of the Early Qing Education Commissioner judicial desk at misty dawn, warm amber flames from tall beeswax candles in brass candlesticks illuminating ONE SINGLE crimson embroidered Chinese silk slipper, a plain uninscribed folded yellow-paper coroner ledger, a traditional Chinese flat rectangular dark hardwood magistrate striking block (jingtangmu — a simple rectangular dark wood brick lying flat on the table, STRICTLY NO Western round hammer gavel), and two antique square-hole bronze coins laid neatly on dark lacquered wood against cool blue morning fog outside the open hall doors, decisive courtroom interrogation tension, STRICTLY NO text',
  ],
  yz_ev_shoe: [
    '1:1',
    'Tight indoor macro studio close-up on a dark lacquered Early Qing judicial table lit by warm flickering beeswax candlelight and cool silver-blue dawn mist window light (STRICTLY NO glass lamp, NO modern objects, NO text): a single exquisite authentic Early Qing Han Chinese woman crimson silk embroidered slipper (left shoe) with tiny dark crimson blood flecks along the satin upper and damp green moss mixed with wet reddish clay soil visibly caked onto the white cloth sole, resting beside a tiny open white porcelain ointment box holding pale golden osmanthus fragrant balm, authentic forensic historical still life, STRICTLY NO text or characters',
  ],
  yz_ev_coroner: [
    '1:1',
    'Detailed overhead macro studio close-up on a dark lacquered Early Qing judicial table in cool dawn mist light and warm candlelight (STRICTLY NO glass lamp, NO modern objects): an authentic antique uninscribed folded yellow-paper Qing coroner dossier showing ONLY faint abstract blurred dark brush outlines and blank red seal marks (STRICTLY NO legible Chinese characters or letters), resting beside a heavy rough weathered splintered cylindrical wooden horse-tethering short club (pestle with rough wood splinters along the grip), a tiny torn snagged thread of coarse ash-grey cloth, and a clay cast of a large worn straw-sandal footprint, authentic historical forensic evidence still life',
  ],
  yz_ev_wall: [
    '1:1',
    'Detailed macro studio close-up on a dark lacquered Early Qing judicial table lit by cool morning mist window light and warm beeswax candle glow (STRICTLY NO glass lamp, NO modern objects): a wooden tray holding a lifted dried mud impression of a large worn broken straw-sandal footprint with missing forefoot tread, two antique corroded square-hole brass Qing coins visibly smudged with dark reddish fermented wine-lees residue (STRICTLY NO legible Chinese characters on coins — smooth weathered patina only), a freshly snapped green wild mugwort stem, and a torn scrap of coarse grey hemp cloth, authentic forensic evidence still life',
  ],
  yz_end_truth: [
    '16:9',
    'Luminous cinematic wide shot of historic Early Qing Shandong Dongchang Prefecture grey-tiled rooftops, willow-lined canal stone arch bridge, and solemn open yamen gates as warm golden morning sunlight finally clears away silvery dawn mist, a freed young Early Qing white-robed scholar standing serenely on the sunlit stone bridge gazing toward the bright eastern horizon while an official sedan silhouette departs along the clean wet avenue, completely plain bare timber eaves with STRICTLY NO plaques or text, uplifting poetic vindication',
  ],
  yz_end_scapegoat: [
    '16:9',
    'Melancholic cinematic wide shot along a chilly mist-shrouded Early Qing Shandong grey-brick street at dawn, a frail disheveled Han woman in a muted green jacket wearing a wooden cangue escorted away into pale fog by yamen runners in the middle distance, while in the foreground dark tavern alley shadow a stocky coarse rogue man in grey short-jacket slips away unpunished behind a brick corner, bitter unresolved injustice, STRICTLY NO text or signs',
  ],
  yz_end_curved: [
    '16:9',
    'Cold stifling cinematic wide shot of the towering closed dark-timber doors of the Early Qing Dongchang Prefectural Yamen standing shut under heavy leaden grey morning fog, empty rain-slicked bluestone steps with a single vivid crimson embroidered silk slipper lying abandoned and half-soaked at the base of the stone stairs while faint cold mist swallows the silent street, poignant bureaucratic compromise, STRICTLY NO text or plaques',
  ],
  yz_end_sealed: [
    '16:9',
    'Dim chilly interior of an Early Qing dynasty prefectural yamen wooden archive vault at misty dawn, a solitary pale blue-silver shaft of morning fog light cutting across dusty timber shelves onto a heavy dark lacquered wooden evidence chest sealed across its brass clasp with blank plain red paper strips (STRICTLY NO characters or writing on strips), a cold extinguished tallow candle beside it in deep quiet shadow, unresolved mystery melancholy',
  ],
  yz_end_partial: [
    '16:9',
    'Half-open dark carved timber doors of an Early Qing Shandong judicial hall looking out onto lingering silvery morning mist drifting across an empty wet grey-brick courtyard, completely plain bare dark wooden interior walls (STRICTLY NO hanging plaques, NO scrolls, NO characters anywhere), a single flickering low beeswax candle beside a crimson silk slipper and a half-rolled blank paper dossier on a dark wooden desk in cool-warm twilight',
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
  const calmName = `yz_npc_${cid}_calm`;
  const calmRaw = await generateImage(calmName, `${desc}, calm composed expression. ${PORTRAIT_STYLE}`, '1:1');
  for (const [mood, editPrompt] of Object.entries(MOOD_EDITS)) {
    await generateImage(`yz_npc_${cid}_${mood}`, `${editPrompt} ${PORTRAIT_STYLE}`, '1:1', calmRaw);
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
console.log('ALL 32 YANZHI ART ASSETS READY!');
