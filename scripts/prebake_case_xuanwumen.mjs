/**
 * 卷宗伍：唐 · 《玄武门密档》独立离线语音预录脚本（54 条全链路 + Gemini 3.8 Flash TTS 对比实测）
 *
 * 严格遵循主人指定规格：
 * 1. 总计 54 条：先录全部 42 条证人语音（100% gemini-3.8-flash-tts），最后录全部 12 条旁白语音。
 * 2. 纯中文文本输入（不加英文风格指令），避免英文指令干扰 3.8 Flash TTS 中文吐字。
 * 3. 若最后 12 条旁白阶段 gemini-3.8-flash-tts 触发日限额 429（RPD 耗尽），剩余旁白自动切 gemini-3.8-flash-lite-tts 兜底
 *    （间隔 >= 7200ms + 429 退避重试，避让并行支线共享 RPM）；严禁切往 3.1-flash 或 2.5 系列。
 * 4. 全部音频命名统一 c5_ 前缀，自动增量合并写入 src/audio/staticVoiceMap.ts（绝不触碰既有卷宗映射）。
 * 5. 生成完整实测台账 art/c5_voice_report.json（记录每条实际模型、音色、时长、体积与是否兜底）。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractSpokenText } from '../server/audioCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'audio', 'voice');
const REPORT_PATH = path.join(ROOT, 'art', 'c5_voice_report.json');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });

const FORCE = process.argv.includes('--force');
const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

const PRIMARY_MODEL = 'gemini-3.8-flash-tts';
const FALLBACK_NARRATOR_MODEL = 'gemini-3.8-flash-lite-tts';

/** 单角色锁定单音色，与 Algenib 低沉评书旁白及彼此之间清晰拉开区分 */
const ROLE_VOICE = {
  chang: 'Iapetus',     // 常何：38 岁北门中郎将，清朗冷峻、警惕克制
  yuchi: 'Fenrir',      // 尉迟敬德：41 岁沙场猛将，洪亮刚烈、霸气护主
  chen: 'Sadaltager',   // 陈叔达：54 岁南陈遗贵老相，温润雅致、老成圆滑
  narrator: 'Algenib',  // 旁白：低沉沙哑评书声线（正常语速 1.0，不加速）
};

// === 第一部分：42 条证人语音（21 张卡片 + 21 条过场），必须全部先录 ===
const WITNESS_CARDS = [
  // 常何 3 张初始 + 1 张锁档密令帛书
  { id: 'c5_slip_c1', npcId: 'chang', text: '“六月初三夜末将一直按兵部常例守在玄武门，营中仍是东宫旧卒轮值，半个外人也没放进来过！”' },
  { id: 'c5_slip_c2', npcId: 'chang', text: '“初四卯初天还没亮，北门夹道静悄悄的，末将哪见过什么九百伏兵？更没收过秦王府半张令箭！”' },
  { id: 'c5_slip_c3', npcId: 'chang', text: '“辰初听见临湖殿喊杀震天，末将怕乱兵冲撞宫禁，这才仓促命人落下玄武门铁闸，绝非有意截断东宫援军！”' },
  { id: 'c5_slip_c4_secret', npcId: 'chang', text: '“好个尉迟敬德，事成之后便想把背主卖城的脏水全泼给末将！史官请看这卷秦王府初三亥时密令帛书——连海池御舟怎么请敕、由谁在门下省起草诏书，早在初三夜里便已同陈侍中那边递过话了！”' },
  // 尉迟敬德 4 张初始
  { id: 'c5_slip_y1', npcId: 'yuchi', text: '“六月初三夜俺一直守在秦王府廊下擦拭马槊，从未派人去过玄武门，跟守将常何更是素无密约！”' },
  { id: 'c5_slip_y2', npcId: 'yuchi', text: '“初四卯初俺们只随秦王带了十余名寻常护卫入宫候旨，手无重甲弓弩，何来什么设伏截杀？”' },
  { id: 'c5_slip_y3', npcId: 'yuchi', text: '“辰初在临湖殿前，是太子与齐王率大批东宫甲士先拔刃围杀秦王，俺们走投无路才奋起自卫反击！”' },
  { id: 'c5_slip_y4', npcId: 'yuchi', text: '“平乱之后俺早已卸去战甲、换上素袍去海池御舟向陛下磕头奏报，绝没带兵器惊扰圣驾！”' },
  // 陈叔达 4 张初始
  { id: 'c5_slip_s1', npcId: 'chen', text: '“老臣身在门下省值宿，初三夜里只知陛下传诏明日勘问诸王，对玄武门换防与秦王府密谋一无所知。”' },
  { id: 'c5_slip_s2', npcId: 'chen', text: '“初四卯初老臣随侍陛下登舟临海池，远远望去宫墙静谧，压根不晓得北门夹道早已藏了伏兵。”' },
  { id: 'c5_slip_s3', npcId: 'chen', text: '“辰初忽报东宫谋逆惊驾，陛下龙颜大怒，当即赞叹秦王临危定乱，丝毫没有惊惶受胁之色。”' },
  { id: 'c5_slip_s4', npcId: 'chen', text: '“那道命诸军受秦王处分的手敕，乃陛下在海池舟中从容御笔亲书，绝非甲士逼迫而成，史册自当如实颂圣！”' },
  // 9 条改口证词卡片（与 src/cases/xuanwumen.ts contradictions[].newText 逐字一致）
  { id: 'c5_rev_chang_stele', npcId: 'chang', text: '“……点验木牌既被史官翻出，末将认下初三亥时确曾调换北门防务！可那是尉迟敬德半夜率甲士叩门威逼，末将势单力薄才不得不让道！”' },
  { id: 'c5_rev_yuchi_arrow', npcId: 'yuchi', text: '“……太子拨马欲逃、俺们抢先放箭不假！可若不是守将常何早早开了玄武门夹道、暗中放进伏兵邀功，俺们怎能布下天罗地网？”' },
  { id: 'c5_rev_chang_yuchi3', npcId: 'chang', text: '“……卯初夹道里确实屯了九百精兵！可那是奉秦王府正式号令行事，岂是末将一人私贪邀功？”' },
  { id: 'c5_rev_yuchi_edict', npcId: 'yuchi', text: '“……明光铠铁扣是俺甲上崩落的！当时事急，俺披着血甲持长矛上舟宿卫不假，可开口劝陛下把军国大事全交秦王的，是侍中陈叔达！”' },
  { id: 'c5_rev_chen_edict', npcId: 'chen', text: '“……手敕末行颤笔确因尉迟将军披血甲登舟、陛下惊悸失神所致。当时大势已定，老臣不劝陛下速颁手敕，长安必起大乱！”' },
  { id: 'c5_rev_yuchi_c4', npcId: 'yuchi', text: '“……常何那厮竟然留着底本！初三亥时确是俺派心腹亲兵把秦王府密令送到玄武门，让常何锁死北门听候号令！”' },
  { id: 'c5_rev_chang_c4', npcId: 'chang', text: '“……帛书上白纸黑字写着‘闻号即闭北门’！辰初冯立、薛万彻率东宫两千精锐猛攻玄武门，末将正是照密令死死顶住城门，寸步未放！”' },
  { id: 'c5_rev_chen_c4', npcId: 'chen', text: '“……常将军这卷帛书竟连门下省都牵进去了。初三夜里确有天策府幕僚暗中递话，老臣料定明日必有剧变，便先在直庐拟好了安抚诸军的诏书腹稿。”' },
  { id: 'c5_rev_chen_arrow', npcId: 'chen', text: '“……临湖殿箭痕既明示太子并未列阵作乱，老臣直言罢：当日陛下听闻二子横死悲惊交加，所谓‘太子齐王谋逆’，实乃事后为安社稷所立之名！”' },
];

const WITNESS_CUTSCENES = [
  // 9 条命中改口过场
  { key: 'xuanwumen:rule:c5-chang-stele', id: 'c5_cut_chang_stele', npcId: 'chang', text: '“史官连库房点验木牌都查到了！初三亥时末将确换了北门防务，可那是尉迟敬德半夜带甲逼门，末将孤营无援怎敢硬抗？”' },
  { key: 'xuanwumen:rule:c5-yuchi-arrow', id: 'c5_cut_yuchi_arrow', npcId: 'yuchi', text: '“马蹄印骗不了人，俺们确是抢先动的手！可若非守将常何早就私开北门夹道放兵邀功，这局哪轮得到他现在装无辜？”' },
  { key: 'xuanwumen:rule:c5-chang-yuchi3', id: 'c5_cut_chang_yuchi3', npcId: 'chang', text: '“好个过河拆桥！卯初夹道确屯了九百精兵，那全凭秦王府密令调度，怎成了末将一人私放？”' },
  { key: 'xuanwumen:rule:c5-yuchi-edict', id: 'c5_cut_yuchi_edict', npcId: 'yuchi', text: '“那是俺明光铠的铁扣！俺披血甲提矛登舟护驾不假，可当着陛下力劝交出兵权、草拟手敕的，分明是陈叔达陈相公！”' },
  { key: 'xuanwumen:rule:c5-chen-edict', id: 'c5_cut_chen_edict', npcId: 'chen', text: '“血甲铁扣既在案上，老臣也不遮掩了。当日甲士临舟、陛下惊悸笔颤，老臣只得进言顺势颁敕，以免京师血洗。”' },
  { key: 'xuanwumen:rule:c5-yuchi-c4', id: 'c5_cut_yuchi_c4', npcId: 'yuchi', text: '“常何竟敢私藏帛书！不错，初三亥时是俺派亲兵去传的密令——两军对阵生死一线，岂容不先夺北门？”' },
  { key: 'xuanwumen:rule:c5-chang-c4', id: 'c5_cut_chang_c4', npcId: 'chang', text: '“密令既已摊开，末将也不辩了。辰初东宫援军扑到门外，末将正是奉令落闸死守，这才定了大局！”' },
  { key: 'xuanwumen:rule:c5-chen-c4', id: 'c5_cut_chen_c4', npcId: 'chen', text: '“好一卷密令帛书……初三夜确有天策府幕僚来递过口信，老臣为防次日京城大乱，确先备好了诏书腹稿。”' },
  { key: 'xuanwumen:rule:c5-chen-arrow', id: 'c5_cut_chen_arrow', npcId: 'chen', text: '“史官既查明了临湖殿箭痕，老臣何必再饰？陛下闻二子殒命岂能不惊？只是事已至此，不记东宫作乱，天下岂不失序？”' },
  // 3 条招供过场
  { key: 'xuanwumen:confess:chang', id: 'c5_cut_confess_chang', npcId: 'chang', text: '“末将全招了！早在武德九年六月初三亥时，末将便已奉秦王府密令撤换玄武门东宫旧卒，卯初放进九百伏兵，辰初又按约落闸锁死北门，绝了东宫二千援军的生路！”' },
  { key: 'xuanwumen:confess:yuchi', id: 'c5_cut_confess_yuchi', npcId: 'yuchi', text: '“痛快，俺尉迟敬德敢作敢当！初三夜是俺派亲兵给常何送去的密令帛书；辰初临湖殿前太子并没拔刀，是俺们伏兵先放的箭；完事后俺也没脱血甲，拎着两颗首级提矛闯进海池，请陛下写了那道交权手敕！”' },
  { key: 'xuanwumen:confess:chen', id: 'c5_cut_confess_chen', npcId: 'chen', text: '“史官何必步步紧逼……初三夜老臣便得了秦王府密信，提前备下安抚诸军的诏稿；辰末尉迟敬德披着血甲提首级踏上御舟，陛下惊得手抖落笔，是老臣顺势劝陛下以国事付秦王——成王败寇，这实录不这么写，天下怎安？”' },
  // 3 条搪塞过场
  { key: 'xuanwumen:miss:chang', id: 'c5_cut_miss_chang', npcId: 'chang', text: '“史官明鉴，这两桩事风马牛不相及，末将值守北门一向按军令行事，实在扯不到一处。”' },
  { key: 'xuanwumen:miss:yuchi', id: 'c5_cut_miss_yuchi', npcId: 'yuchi', text: '“哈哈，史官拿这两件八竿子打不着的东西来问俺，莫不是翻错了卷宗？”' },
  { key: 'xuanwumen:miss:chen', id: 'c5_cut_miss_chen', npcId: 'chen', text: '“起居舍人多虑了，这两处记载各不相干，老臣实不知从何答起，还请再详勘。”' },
  // 3 条闭口过场
  { key: 'xuanwumen:locked:chang', id: 'c5_cut_locked_chang', npcId: 'chang', text: '“军防要务无凭无据，末将恕难奉告！”' },
  { key: 'xuanwumen:locked:yuchi', id: 'c5_cut_locked_yuchi', npcId: 'yuchi', text: '“没拿得出手的铁证，休想从俺嘴里撬出半个字！”' },
  { key: 'xuanwumen:locked:chen', id: 'c5_cut_locked_chen', npcId: 'chen', text: '“此事关乎国朝正统，老臣无可奉告。”' },
  // 3 条重复过场
  { key: 'xuanwumen:repeat:chang', id: 'c5_cut_repeat_chang', npcId: 'chang', text: '“此事方才末将已经禀明，史官何必反复拿旧话追问？”' },
  { key: 'xuanwumen:repeat:yuchi', id: 'c5_cut_repeat_yuchi', npcId: 'yuchi', text: '“方才俺已经说得够明白了，史官别在此空耗烛火！”' },
  { key: 'xuanwumen:repeat:chen', id: 'c5_cut_repeat_chen', npcId: 'chen', text: '“方才老臣已回得一清二楚，史官请勘别处疑点罢。”' },
];

// === 第二部分：12 条旁白语音（3 物证 + 3 开场 + 1 简述 + 5 结局），严格最后录制 ===
const NARRATOR_CARDS = [
  { id: 'c5_ev_stele', npcId: 'narrator', text: '北门屯兵木牌与碑稿。玄武门库房起出的初三亥时点验木牌与常何亲撰家传碑稿明载：早在初四清晨前，常何已按秦王府暗令撤换东宫旧卒，将九百精兵秘密纳入北门夹道。' },
  { id: 'c5_ev_arrow', npcId: 'narrator', text: '临湖殿断箭与马蹄踏痕。临湖殿青石阶前留有深陷的回转马蹄痕：太子建成察觉异动勒马欲返，身旁仅随十余仪仗轻骑且未拔兵刃；而秦王府伏兵却自玄武门内侧暗道抢先齐射。' },
  { id: 'c5_ev_edict', npcId: 'narrator', text: '海池湿渍手敕与血甲残片。高祖于海池舟中所书‘诸军并受秦王处分’手敕，纸角溅有池水且末行笔锋骤颤；舟板缝隙中更拾得一片沾满新鲜血迹的明光铠甲铁扣，绝非素袍礼服佩饰。' },
];

const NARRATOR_CUTSCENES = [
  // 3 条开场动画旁白
  { key: 'xuanwumen:opening:0', id: 'c5_nar_open_0', npcId: 'narrator', text: '武德九年六月初四未明，盛夏晨雾笼罩长安太极宫北门——玄武门。' },
  { key: 'xuanwumen:opening:1', id: 'c5_nar_open_1', npcId: 'narrator', text: '北门夹道寒光暗伏，临湖殿前一声弓弦震响，太子建成、齐王元吉双双落马。' },
  { key: 'xuanwumen:opening:2', id: 'c5_nar_open_2', npcId: 'narrator', text: '血甲闯海池，手敕移天下。这一夜是仓促平乱，还是蓄谋已久的先发制人？' },
  // 1 条剧情背景简述旁白
  { key: 'xuanwumen:briefing', id: 'c5_nar_briefing', npcId: 'narrator', text: '武德九年六月初四拂晓，长安太极宫北门玄武门突生喋血之变。太子李建成与齐王李元吉应诏入朝，竟双双殒命临湖殿前；旋即甲士直入海池，高祖颁敕令诸军并受秦王处分。今夜你将以起居舍人兼秘阁勘案史官之身，当堂核验三方口供，决定这一日如何载入《高祖实录》。' },
  // 5 条结局旁白
  { key: 'xuanwumen:ending:truth', id: 'c5_nar_end_truth', npcId: 'narrator', text: '玄武门真卷，直笔照千秋。你在《高祖实录》秘阁底稿中一字不讳：录明常何初三亥时奉密令换防屯兵九百、临湖殿伏兵先发截杀勒马欲返的二王，更直书尉迟敬德披血甲提首级闯海池、陈叔达早备诏稿促高祖交权之实。千年之后，敦煌石室一纸《常何墓碑》重见天日，恰与你今夜留下的铁证字字相印。' },
  { key: 'xuanwumen:ending:curved', id: 'c5_nar_end_curved', npcId: 'narrator', text: '顺天平乱，盛世自此开篇。你明明已掌握北门木牌、临湖断箭、密令帛书与血甲铁扣，落笔时却仍顺着陈叔达的口径写下东宫构乱、秦王仓促自卫、高祖欣然禅权。正史记下的未必是当年真实发生的事，而是胜者最希望后世相信的事。' },
  { key: 'xuanwumen:ending:scapegoat', id: 'c5_nar_end_scapegoat', npcId: 'narrator', text: '罪归守将，天家体面无瑕。你的卷宗将一切预谋与流血尽数推给玄武门守将常何一人。常何被削去兵权远调外州，而秦王府的密令帛书与海池血甲铁扣却被悄然销毁。权力交接之时，最先被推上祭坛的往往是握着钥匙却无权执笔的旧将。' },
  { key: 'xuanwumen:ending:sealed', id: 'c5_nar_end_sealed', npcId: 'narrator', text: '烛尽卷合，玄武门雾锁千年。十支烛火燃尽，三张嘴仍各有掩饰，你只得将玄武门诸般疑点尽数批作存疑待考。错过破晓前那一刻的对质，玄武门后的真正推手便彻底隐没在盛唐晨雾里。' },
  { key: 'xuanwumen:ending:partial', id: 'c5_nar_end_partial', npcId: 'narrator', text: '裂帛见光，真相犹掩半壁。你戳破了部分谎言，让玄武门暗换防务或海池兵锋露出一角，却仍让最关键的一环从指缝间溜走。实录底稿半真半讳地送进了中书省，留给后人无尽揣测。' },
];

const ORDERED_JOBS = [
  // 先录 42 条证人语音
  ...WITNESS_CARDS.map((x) => ({ ...x, kind: 'card', phase: 'witness' })),
  ...WITNESS_CUTSCENES.map((x) => ({ ...x, kind: 'cutscene', phase: 'witness' })),
  // 最后录 12 条旁白语音
  ...NARRATOR_CARDS.map((x) => ({ ...x, kind: 'card', phase: 'narrator' })),
  ...NARRATOR_CUTSCENES.map((x) => ({ ...x, kind: 'cutscene', phase: 'narrator' })),
];

if (ORDERED_JOBS.length !== 54) {
  throw new Error(`预期 54 条语音，实际 ${ORDERED_JOBS.length}`);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-c5-tts-'));

// 节流间隔：3.8-flash 4500ms（保护 RPM）；3.8-flash-lite 7500ms（按规范 >=7000ms 与并行支线共享 RPM）
const MODEL_MIN_INTERVAL = {
  [PRIMARY_MODEL]: 4500,
  [FALLBACK_NARRATOR_MODEL]: 7500,
};
const lastReqAt = new Map();

async function waitGap(model) {
  const gap = MODEL_MIN_INTERVAL[model] || 7500;
  const prev = lastReqAt.get(model) || 0;
  const waitMs = Math.max(0, prev + gap - Date.now());
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  lastReqAt.set(model, Date.now());
}

async function fetchPcmChunk(model, voice, pureChineseText) {
  await waitGap(model);
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: pureChineseText }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
        },
      }),
    }
  );
  if (!resp.ok) {
    const txt = (await resp.text()).slice(0, 320);
    return { err: `HTTP ${resp.status}: ${txt}`, status: resp.status, body: txt };
  }
  const json = await resp.json();
  const cand = json?.candidates?.[0];
  const part = cand?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
  if (!part?.data) {
    return { err: `empty audio (${cand?.finishReason || 'unknown'})`, finishReason: cand?.finishReason };
  }
  return {
    raw: Buffer.from(part.data, 'base64'),
    mime: part.mimeType || 'audio/L16;codec=pcm;rate=24000',
  };
}

function isDailyQuota429(res) {
  if (!res || res.status !== 429) return false;
  const body = (res.body || res.err || '').toLowerCase();
  return body.includes('perday') || body.includes('per_day') || body.includes('daily') || body.includes('requestsperday');
}

function splitLongSentences(spoken) {
  const rawParts = spoken.match(/[^。；]+[。；]?/g) || [spoken];
  const out = [];
  for (const p of rawParts) {
    const s = p.trim();
    if (!s) continue;
    if (out.length > 0 && out[out.length - 1].length < 16) {
      out[out.length - 1] += s;
    } else {
      out.push(s);
    }
  }
  return out.length > 1 ? out : [spoken];
}

function encodeRawBuffersToMp3(chunks, jobId, mp3Path) {
  const wavPaths = [];
  chunks.forEach((ch, i) => {
    const isWav = ch.raw.length >= 4 && ch.raw.subarray(0, 4).toString('ascii') === 'RIFF';
    const rawPath = path.join(tmpDir, `${jobId}_part${i}.${isWav ? 'wav' : 'pcm'}`);
    const normWav = path.join(tmpDir, `${jobId}_part${i}_norm.wav`);
    fs.writeFileSync(rawPath, ch.raw);
    const inputArgs = isWav ? ['-i', rawPath] : ['-f', 's16le', '-ar', '24000', '-ac', '1', '-i', rawPath];
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputArgs, '-ar', '24000', '-ac', '1', normWav]);
    fs.unlinkSync(rawPath);
    wavPaths.push(normWav);
  });

  // 正常语速（1.0 不加速），裁切首尾静音并做 -16 LUFS 响度统一
  const afChain = 'silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=9';

  if (wavPaths.length === 1) {
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', wavPaths[0],
      '-af', afChain,
      '-ar', '24000', '-ac', '1', '-b:a', '48k',
      mp3Path,
    ]);
  } else {
    const listFile = path.join(tmpDir, `${jobId}_concat.txt`);
    fs.writeFileSync(listFile, wavPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'concat', '-safe', '0', '-i', listFile,
      '-af', afChain,
      '-ar', '24000', '-ac', '1', '-b:a', '48k',
      mp3Path,
    ]);
    fs.unlinkSync(listFile);
  }
  for (const p of wavPaths) {
    try { fs.unlinkSync(p); } catch {}
  }
}

let primaryDailyExhausted = false;

async function synthesizeWithModel(job, model, voice, spoken, allowBailOnDaily429) {
  const mp3Path = path.join(OUT_DIR, `${job.id}.mp3`);
  const maxPerChar = job.npcId === 'narrator' ? 0.65 : 0.52;
  const maxAllowedDur = Math.max(12, spoken.length * maxPerChar);
  let lastErr = '';
  let consecutive429 = 0;

  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      let chunks = null;
      if (attempt <= 3) {
        const r = await fetchPcmChunk(model, voice, spoken);
        if (r?.err) {
          lastErr = `${model} ${r.err}`;
          if (r.status === 429) {
            consecutive429 += 1;
            if (allowBailOnDaily429 && (isDailyQuota429(r) || consecutive429 >= 2)) {
              return { dailyExhausted: true, err: lastErr };
            }
            const backoff = Math.min(60000, 12000 * attempt);
            console.warn(`  [429] ${job.id} via ${model}, backoff ${backoff}ms (${r.err.slice(0, 110)})`);
            await new Promise((res) => setTimeout(res, backoff));
          } else {
            await new Promise((res) => setTimeout(res, 2500 * attempt));
          }
          continue;
        }
        consecutive429 = 0;
        chunks = [r];
      } else {
        const parts = splitLongSentences(spoken);
        const collected = [];
        let partFailed = false;
        for (const seg of parts) {
          const r = await fetchPcmChunk(model, voice, seg);
          if (r?.err) {
            lastErr = `${model} split(${seg.slice(0, 8)}): ${r.err}`;
            partFailed = true;
            if (r.status === 429) {
              consecutive429 += 1;
              if (allowBailOnDaily429 && (isDailyQuota429(r) || consecutive429 >= 2)) {
                return { dailyExhausted: true, err: lastErr };
              }
              await new Promise((res) => setTimeout(res, Math.min(60000, 15000 * attempt)));
            }
            break;
          }
          consecutive429 = 0;
          collected.push(r);
        }
        if (partFailed) continue;
        chunks = collected;
      }

      encodeRawBuffersToMp3(chunks, `${job.id}_a${attempt}`, mp3Path);
      const size = fs.statSync(mp3Path).size;
      const dur = parseFloat(
        execFileSync('ffprobe', [
          '-v', 'error', '-show_entries', 'format=duration',
          '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path,
        ]).toString().trim()
      ) || 0;
      if (size < 2500 || dur < 0.8 || dur > maxAllowedDur) {
        try { fs.unlinkSync(mp3Path); } catch {}
        lastErr = `${model} abnormal duration ${dur.toFixed(1)}s (max ${maxAllowedDur.toFixed(1)}s, size=${size})`;
        continue;
      }
      return { ok: true, size, dur, model, voice };
    } catch (e) {
      lastErr = e?.message || String(e);
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
  return { ok: false, err: lastErr };
}

function mergeIntoStaticVoiceMap() {
  const mapFile = path.join(ROOT, 'src', 'audio', 'staticVoiceMap.ts');
  const raw = fs.readFileSync(mapFile, 'utf8');

  const cardMatch = raw.match(/export const STATIC_VOICE_MAP: Record<string, string> = (\{[\s\S]*?\n\});/);
  const cutMatch = raw.match(/export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = (\{[\s\S]*?\n\});/);
  if (!cardMatch || !cutMatch) {
    throw new Error('无法解析现有 src/audio/staticVoiceMap.ts');
  }

  const cardMap = JSON.parse(cardMatch[1]);
  const cutMap = JSON.parse(cutMatch[1]);

  // 清除旧的 c5 / xuanwumen 键再重新写入，确保干净无残留
  for (const k of Object.keys(cardMap)) {
    if (String(cardMap[k]).includes('/c5_')) delete cardMap[k];
  }
  for (const k of Object.keys(cutMap)) {
    if (k.startsWith('xuanwumen:')) delete cutMap[k];
  }

  for (const it of [...WITNESS_CARDS, ...NARRATOR_CARDS]) {
    const key = `${it.npcId}:${extractSpokenText(it.text).slice(0, 220)}`;
    cardMap[key] = `/audio/voice/${it.id}.mp3`;
  }
  for (const it of [...WITNESS_CUTSCENES, ...NARRATOR_CUTSCENES]) {
    cutMap[it.key] = `/audio/voice/${it.id}.mp3`;
  }

  const tsContent = `/**
 * 由 scripts/prebake_voices.mjs 与 scripts/prebake_case_xuanwumen.mjs 离线预录的影视级语音映射
 * - STATIC_VOICE_MAP：各卷宗固定卡片（初始证词 / 解锁密档 / 改口证词 / 御案物证）
 * - STATIC_CUTSCENE_VOICE_MAP：各卷宗对质过场、开场、背景简述与结局旁白语音
 * - 后续自拟卷宗不在映射表内，默认静默不配音
 */
export const STATIC_VOICE_MAP: Record<string, string> = ${JSON.stringify(cardMap, null, 2)};

export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = ${JSON.stringify(cutMap, null, 2)};
`;
  fs.writeFileSync(mapFile, tsContent);
  console.log(`Updated staticVoiceMap.ts: Cards=${Object.keys(cardMap).length}, Cutscenes=${Object.keys(cutMap).length}`);
}

const existingReport = fs.existsSync(REPORT_PATH) ? JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8')) : { items: {} };
const reportItems = existingReport.items || {};

try {
  for (let i = 0; i < ORDERED_JOBS.length; i++) {
    const job = ORDERED_JOBS[i];
    const mp3Path = path.join(OUT_DIR, `${job.id}.mp3`);
    const voice = ROLE_VOICE[job.npcId] || ROLE_VOICE.narrator;
    const spoken = extractSpokenText(job.text);

    if (!FORCE && fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 2500 && reportItems[job.id]?.model) {
      const prev = reportItems[job.id];
      console.log(`[${i + 1}/54] ${job.id}.mp3 SKIP (prev: ${prev.model}/${prev.voice}, ${prev.dur}s)`);
      continue;
    }

    const t0 = Date.now();
    let res = null;

    if (job.phase === 'witness') {
      // 42 条证人语音必须全走 gemini-3.8-flash-tts
      res = await synthesizeWithModel(job, PRIMARY_MODEL, voice, spoken, false);
    } else {
      // 最后 12 条旁白语音：优先 gemini-3.8-flash-tts，若触顶日限额 429 自动降级 gemini-3.8-flash-lite-tts 兜底
      if (!primaryDailyExhausted) {
        res = await synthesizeWithModel(job, PRIMARY_MODEL, voice, spoken, true);
        if (res.dailyExhausted) {
          primaryDailyExhausted = true;
          console.warn(`  [FALLBACK] ${PRIMARY_MODEL} 触发日限额 429，旁白 ${job.id} 及后续切换 ${FALLBACK_NARRATOR_MODEL} 兜底`);
        }
      }
      if (primaryDailyExhausted) {
        res = await synthesizeWithModel(job, FALLBACK_NARRATOR_MODEL, voice, spoken, false);
      }
    }

    if (!res?.ok) {
      throw new Error(`录制失败 ${job.id}: ${res?.err || 'unknown'}`);
    }

    reportItems[job.id] = {
      id: job.id,
      phase: job.phase,
      kind: job.kind,
      npcId: job.npcId,
      voice: res.voice,
      model: res.model,
      fallbackUsed: res.model !== PRIMARY_MODEL,
      dur: Number(res.dur.toFixed(2)),
      sizeKB: Number((res.size / 1024).toFixed(1)),
      elapsedMs: Date.now() - t0,
      text: spoken,
    };

    const counts = { primary: 0, liteFallback: 0, witnessPrimary: 0, narratorPrimary: 0, narratorLite: 0 };
    for (const r of Object.values(reportItems)) {
      if (r.model === PRIMARY_MODEL) {
        counts.primary += 1;
        if (r.phase === 'witness') counts.witnessPrimary += 1;
        else counts.narratorPrimary += 1;
      } else {
        counts.liteFallback += 1;
        if (r.phase === 'narrator') counts.narratorLite += 1;
      }
    }
    fs.writeFileSync(
      REPORT_PATH,
      JSON.stringify({ updatedAt: new Date().toISOString(), counts, items: reportItems }, null, 2)
    );

    console.log(
      `[${i + 1}/54] ${job.id}.mp3 (${reportItems[job.id].sizeKB}KB, ${reportItems[job.id].dur}s) OK via ${res.model}/${res.voice} in ${Date.now() - t0}ms`
    );
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

mergeIntoStaticVoiceMap();
console.log('ALL 54 C5 VOICES DONE!');
