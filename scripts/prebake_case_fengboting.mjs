/**
 * 卷宗柒《风波亭狱案》独立离线语音预录脚本（Gemini 2.5 Flash TTS 专项实测）
 * - 严格锁定模型：全部 54 条语音（42 条证人 + 12 条旁白）一律使用 gemini-2.5-flash-preview-tts，严禁切换其他模型
 * - 全部输出文件统一 c7_ 前缀：public/audio/voice/c7_*.mp3（24kHz 单声道 48kbps MP3，-16 LUFS 响度统一）
 * - 节流保护：>= 7200ms 请求间隔 + 429 指数退避重试，防四线并行 RPM 冲突
 * - 发音保护：送审 TTS 文本自动将生僻复姓「万俟卨 / 万俟中丞」转注为「莫奇谢 / 莫奇中丞」（mò qí xiè），
 *   而 staticVoiceMap.ts 的键名 100% 保留正史原文汉字，确保界面与命中键零偏差
 * 用法：node scripts/prebake_case_fengboting.mjs [--force] [--only=id1,id2]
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
fs.mkdirSync(OUT_DIR, { recursive: true });

const FORCE = process.argv.includes('--force');
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const ONLY_IDS = onlyArg
  ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean))
  : null;

const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

/** 硬性锁定单模型：gemini-2.5-flash-preview-tts */
const LOCKED_MODEL = 'gemini-2.5-flash-preview-tts';
const MIN_INTERVAL_MS = 7500;

/** 4 组鲜明区分的独立声线配置（单角色严格锁定单模型单音色，含导演级中文古风表演指令） */
const ROLE_ACTING = {
  narrator: {
    voice: 'Algenib',
    model: LOCKED_MODEL,
    base: 'a deep, gravelly, seasoned elder Chinese classical storyteller and historian narrating in natural standard Mandarin Chinese with calm gravitas, clear diction, and steady unhurried storytelling pace (normal speed, never rushed)',
    short: 'a deep gravelly elder Chinese classical storyteller speaking natural Mandarin at normal pace',
  },
  wangjun: {
    voice: 'Puck',
    model: LOCKED_MODEL,
    base: 'a sharp-tongued, glib, restless, defensive 38-year-old Southern Song dynasty low-ranking military deputy general man speaking vivid natural Mandarin Chinese with a brighter slightly higher-pitched anxious swagger (clearly distinct from deep bass voices)',
    short: 'a restless sharp-tongued defensive 38-year-old Chinese military deputy man',
  },
  moqi: {
    voice: 'Orus',
    model: LOCKED_MODEL,
    base: 'a cold, stern, calculating, arrogant 54-year-old Southern Song dynasty Censor-in-Chief and harsh courtroom inquisitor man speaking crisp authoritative Mandarin Chinese with icy bureaucratic poise and tight restrained menace',
    short: 'a cold stern authoritative 54-year-old Chinese senior inquisitor official man',
  },
  zhou: {
    voice: 'Sadaltager',
    model: LOCKED_MODEL,
    base: 'a refined, articulate, conscientious yet deeply conflicted 42-year-old Southern Song dynasty Chief Justice scholar-official man speaking smooth clear scholarly Mandarin Chinese with heavy restrained sorrow and quiet dignity',
    short: 'a refined restrained sorrowful 42-year-old Chinese scholar-official judge man',
  },
};

const MOOD_HINTS = {
  card: 'in natural classical Chinese historical drama pacing with clear Mandarin articulation',
  narrator: 'with steady unhurried classical Chinese storyteller cadence at normal natural speed',
  hit: 'visibly shaken, startled, defensively making excuses or sharply counter-accusing with heightened emotional tension',
  confess: 'emotionally broken, voice trembling with fear or heavy remorse, finally spilling the hidden truth',
  miss: 'composed, mildly sarcastic or impatient, brushing off the accusation',
  locked: 'cold, terse, stubbornly guarding secrets and refusing to cooperate',
  repeat: 'visibly irritated and dismissive',
};

/** 仅在送往 TTS 合成时把生僻复姓「万俟卨」规范转注为同音字并去掉前导省略号，避免念错音或触发 OTHER 空音 */
function toTtsPronunciation(spoken) {
  return spoken
    .replace(/^…+\s*/g, '')
    .replace(/…+/g, '，')
    .replace(/[《》‘’“”]/g, '')
    .replace(/万俟卨/g, '莫奇谢')
    .replace(/万俟中丞/g, '莫奇中丞')
    .replace(/万俟/g, '莫奇')
    .replace(/隗顺/g, '奎顺')
    .replace(/严鞫/g, '严鞠')
    .replace(/鞫/g, '鞠')
    .trim();
}

/** 24 张固定卡片语音（11 初始公开证词 + 1 解锁密档 + 9 改口证词 + 3 御案物证旁白） */
const CARD_ITEMS = [
  // 王俊 4 初始证词
  { id: 'c7_slip_w1', npcId: 'wangjun', text: '“八月在鄂州军营，末将亲眼瞧见张宪拆读岳云密书，二人商议据襄阳起兵逼朝廷还兵权，末将大义灭亲才亲笔写了首告状！”' },
  { id: 'c7_slip_w2', npcId: 'wangjun', text: '“末将告发逆谋纯出一片忠君之心，张枢密与秦相爷素来公忠体国，岂会暗中指使末将构陷同袍？”' },
  { id: 'c7_slip_w3', npcId: 'wangjun', text: '“十一月大理寺提审，末将亲耳听见张宪供认确曾烧毁岳云密书，画了押的铁案哪能有假？”' },
  { id: 'c7_slip_w4', npcId: 'wangjun', text: '“除夕前夜末将早已回营候赏，岳飞父子伏法是大理寺按大宋刑律明正典刑，与末将何干！”' },
  // 万俟卨 4 初始证词
  { id: 'c7_slip_m1', npcId: 'moqi', text: '“王俊所递《首告状》字字凿实，本官调阅卷宗时已核对无讹，绝非旁人代笔授意。”' },
  { id: 'c7_slip_m2', npcId: 'moqi', text: '“十月何铸与薛仁辅办案迁延畏难，朝廷才命本官接掌大理寺勘问，先前原卷并无任何无罪驳议。”' },
  { id: 'c7_slip_m3', npcId: 'moqi', text: '“本官勘问岳飞、张宪一向循律用讯，其逗留淮西、密书谋反皆有铁证供状，何来屈打成招一说？”' },
  { id: 'c7_slip_m4', npcId: 'moqi', text: '“腊月廿九乃是大理寺照例报请行刑，秦相爷与圣上唯法是从，从未递过什么私札小纸进风波亭！”' },
  // 周三畏 3 初始公开证词 + 1 解锁密档
  { id: 'c7_slip_z1', npcId: 'zhou', text: '“八月张枢密将首告卷宗移送大理寺时，下官只见状纸齐全，并未细查军驿日期与笔迹来历。”' },
  { id: 'c7_slip_z2', npcId: 'zhou', text: '“十月下官虽同列大理寺堂上，只知朝廷改派万俟中丞主审，未曾见过何铸与薛仁辅写过无罪驳议。”' },
  { id: 'c7_slip_z3', npcId: 'zhou', text: '“十一月风波亭提审笔录皆由主审官签发，下官身为大理卿只管用印归档，狱中刑讯之事一概未闻。”' },
  { id: 'c7_slip_z4_secret', npcId: 'zhou', mood: 'hit', text: '“万俟卨竟把用印行刑的罪名全推给下官！下官忍够了——这是腊月廿九夜下官冒死抄下的相府东厢小纸与御批原话：‘岳飞特赐死’，旁附秦桧亲批‘事体莫须有，今夜务绝后患’，且十月何铸验背无罪的签条也是万俟卨当面命下官烧毁的！”' },
  // 9 条改口证词
  { id: 'c7_rev_wang_draft', npcId: 'wangjun', mood: 'hit', text: '“……底稿确是张枢密幕僚改好了叫末将誊抄的，八月岳云在淮西确实没回鄂州！可末将一个副将算什么？万俟中丞早看出勘合日期对不上，照样硬把案子立成了谋反！”' },
  { id: 'c7_rev_moqi_torture', npcId: 'moqi', mood: 'hit', text: '“……张宪确是受拷拒不画押，所谓岳云密书也只按‘已焚’入卷，淮西旧札更是不便细究！可本官只管勘问，最后在大理寺成狱卷宗上盖印归档的，是大理卿周三畏！”' },
  { id: 'c7_rev_moqi_draft', npcId: 'moqi', mood: 'hit', text: '“……王俊既已招出幕府改稿，本官也不瞒你。枢密院移文既下，相府又定调‘事体莫须有’，本官奉命治狱只能顺着首告口径深文周纳！”' },
  { id: 'c7_rev_moqi_m2', npcId: 'moqi', mood: 'hit', text: '“……十月何铸确曾验看岳飞背刺‘尽忠报国’，同大理卿薛仁辅一道上禀称查无反状！是秦相爷震怒斥其纵容武将，逐出二人、压毁驳议，才改命本官接审！”' },
  { id: 'c7_rev_moqi_slip', npcId: 'moqi', mood: 'hit', text: '“……腊月廿九夜相府东厢确有密札入狱，封口朱泥更是御前内帑之印，韩世忠诘问时相爷也只回‘莫须有’！可接札开亭、验印监刑的是大理卿周三畏！”' },
  { id: 'c7_rev_wang_torture', npcId: 'wangjun', mood: 'hit', text: '“……末将撒了谎！十一月张宪被打得血肉模糊、胫骨都折了，当堂破口大骂从没认罪，也没按手印！那份供状是万俟中丞叫书吏照着草稿硬凑上去的！”' },
  { id: 'c7_rev_zhou_z2', npcId: 'zhou', mood: 'hit', text: '“……下官有罪！十月下官就在堂上亲眼看见岳少保裂裳露背、何铸老泪纵横写下无罪驳议，是万俟卨挟相府之威逼下官当面烧毁原签！”' },
  { id: 'c7_rev_zhou_z3', npcId: 'zhou', mood: 'hit', text: '“……血供夹页正是下官暗中留下的底证。风波亭刑讯惨烈、张宪未曾画押，下官心里明镜一般，却畏惧满门祸起，终究违心盖下了大理寺官印……”' },
  { id: 'c7_rev_wang_w2', npcId: 'wangjun', mood: 'hit', text: '“……相爷连‘莫须有’都敢当面回韩枢密、除夕还递催死小纸，大人还看不明白吗？末将不过收了千两赏银当把脏刀，真正急着杀岳飞给金人交差的，是相府、御前和万俟卨！”' },
  // 3 条物证旁白
  { id: 'c7_ev_draft', npcId: 'narrator', text: '《首告状》朱改底稿与军驿勘合。残存的《首告状》底稿留有枢密使张俊幕僚涂改朱笔，末尾附赏银千两许诺；鄂州军驿勘合更明载：状称张宪密会岳云当日，岳云正随军驻防淮西，两地相隔千里根本未曾谋面。' },
  { id: 'c7_ev_torture', npcId: 'narrator', text: '大理寺狱籍残卷与淮西御札。大理寺狱籍夹页记明：张宪受审两月始终不屈、从未画押，岳飞被强扣逗留淮西实因当年连奉高宗手诏缓进；且原审官何铸、薛仁辅查无反状的驳议签条被万俟卨撕毁压底。' },
  { id: 'c7_ev_slip', npcId: 'narrator', text: '东厢小纸密札与韩世忠诘录。起居注草录载韩世忠当面质问秦桧，桧仅答其事体莫须有；另有除夕前夜自相府东厢送入风波亭的密札残封，封口竟压着半枚宫中内帑御笔朱泥印痕。' },
];

/** 30 条固定过场与旁白语音（9 命中 + 3 招供 + 9 常规回应 + 3 开场旁白 + 1 剧情简述旁白 + 5 结局旁白） */
const CUTSCENE_ITEMS = [
  // 9 命中过场
  { key: 'fengboting:rule:c7-wang-draft', id: 'c7_cut_wang_draft', npcId: 'wangjun', mood: 'hit', text: '“这底稿怎么落到御史手里……没错，是张枢密幕僚写好叫末将抄的！可万俟中丞调了军驿勘合明知日期对不上，不照样把岳家军按谋反押进了大牢？”' },
  { key: 'fengboting:rule:c7-moqi-torture', id: 'c7_cut_moqi_torture', npcId: 'moqi', mood: 'hit', text: '“军国大狱岂能全靠一张画押？张宪顽抗不招、密书称已焚毁不错，可成狱结案的官印是周三畏亲手盖的——御史要问违制，该先问大理卿！”' },
  { key: 'fengboting:rule:c7-moqi-draft', id: 'c7_cut_moqi_draft', npcId: 'moqi', mood: 'hit', text: '“好个软骨头王俊！枢密院移文既送进御史台，相府又言‘事体莫须有’，本官身为主审，难道敢驳回枢密使与宰相的案子不成？”' },
  { key: 'fengboting:rule:c7-moqi-m2-torture', id: 'c7_cut_moqi_m2', npcId: 'moqi', mood: 'hit', text: '“那半截驳议签条居然没烧干净……不错，何铸与薛仁辅当年确实替岳飞喊冤，可秦相爷拍案斥他们党附武将，当场换了本官上堂！”' },
  { key: 'fengboting:rule:c7-moqi-slip', id: 'c7_cut_moqi_slip', npcId: 'moqi', mood: 'hit', text: '“韩世忠那份诘录和东厢残封你都翻出来了！不错，除夕前夜确有小纸带御印入亭，可接札点验行刑的是周三畏，凭什么全记在本官头上！”' },
  { key: 'fengboting:rule:c7-wang-torture', id: 'c7_cut_wang_torture', npcId: 'wangjun', mood: 'hit', text: '“那血页上明明写着‘终不伏’……末将哪敢瞒大人，张宪被打断腿骨都没低过头，供状全是万俟中丞让书吏硬填的！”' },
  { key: 'fengboting:rule:c7-zhou-z2-secret', id: 'c7_cut_zhou_z2', npcId: 'zhou', mood: 'hit', text: '“既已交出抄本，下官也不必自欺了……十月何铸验背无罪、薛仁辅力保忠良，下官全都亲眼目睹，只恨当时怯懦，竟奉万俟卨之命毁了驳议！”' },
  { key: 'fengboting:rule:c7-zhou-z3-torture', id: 'c7_cut_zhou_z3', npcId: 'zhou', mood: 'hit', text: '“那页狱籍残档正是下官暗中夹进旧卷的。张宪从未画押，淮西旧诏也都在卷里，可秦相爷权势熏天，下官一时怯懦才违心落了印。”' },
  { key: 'fengboting:rule:c7-wang-w2-slip', id: 'c7_cut_wang_w2', npcId: 'wangjun', mood: 'hit', text: '“大人您瞧瞧那‘莫须有’和催死小纸！末将承认收了张枢密千两赏银当脏刀——可没相府和御前点头，万俟卨敢在除夕夜赐死岳少保吗？”' },
  // 3 招供过场
  { key: 'fengboting:confess:wangjun', id: 'c7_cut_confess_wangjun', npcId: 'wangjun', mood: 'confess', text: '“大人饶命，末将招了！那份《首告状》是张枢密幕僚写好底稿、许了末将千两赏银和节度使空衔才叫末将抄的！岳云八月压根没回鄂州，张宪被打断腿骨也没画押，全是万俟中丞按相府意思硬凑出来的死案！”' },
  { key: 'fengboting:confess:moqi', id: 'c7_cut_confess_moqi', npcId: 'moqi', mood: 'confess', text: '“……事已至此，本官无话可说！十月何铸与薛仁辅确已查明岳飞背刺精忠、并无反状，是秦相爷震怒撤换二人改派本官！张宪受刑两月不屈，所谓岳云密书亦无片纸实据，本官不过遵相府‘莫须有’之意罗织成狱，腊月廿九更奉东厢小纸与御批催死！”' },
  { key: 'fengboting:confess:zhou', id: 'c7_cut_confess_zhou', npcId: 'zhou', mood: 'confess', text: '“下官愧对大宋律法与岳少保！十月下官亲眼见何铸验看岳飞背上四字痛哭言其无辜，却被万俟卨逼着焚毁驳议；十一月张宪胫骨折断仍不画押，下官迫于相府威势违心用印；腊月廿九东厢小纸夹带御笔朱印入狱催死，下官已决意挂冠而去，只求御史直书此冤！”' },
  // 9 常规回应（miss / locked / repeat）
  { key: 'fengboting:miss:wangjun', id: 'c7_cut_miss_wangjun', npcId: 'wangjun', mood: 'miss', text: '“御史大人莫拿这两桩不相干的事吓唬末将，军营与公堂各归各处，实在扯不到一块儿！”' },
  { key: 'fengboting:miss:moqi', id: 'c7_cut_miss_moqi', npcId: 'moqi', mood: 'miss', text: '“这两份案卷毫无抵牾，御史大人莫非是拿错了档册，还请循律细勘。”' },
  { key: 'fengboting:miss:zhou', id: 'c7_cut_miss_zhou', npcId: 'zhou', mood: 'miss', text: '“大人明鉴，这两处并无矛盾，下官实在不知该从何答起。”' },
  { key: 'fengboting:locked:wangjun', id: 'c7_cut_locked_wangjun', npcId: 'wangjun', mood: 'locked', text: '“没凭没据的事，末将半个字也不认！”' },
  { key: 'fengboting:locked:moqi', id: 'c7_cut_locked_moqi', npcId: 'moqi', mood: 'locked', text: '“此乃军国大狱，御史拿不出实据，本官无可奉告！”' },
  { key: 'fengboting:locked:zhou', id: 'c7_cut_locked_zhou', npcId: 'zhou', mood: 'locked', text: '“大理寺狱案自有规制，下官恕难多言。”' },
  { key: 'fengboting:repeat:wangjun', id: 'c7_cut_repeat_wangjun', npcId: 'wangjun', mood: 'repeat', text: '“这话方才末将早就答过了，大人何必反复拿旧账问末将？”' },
  { key: 'fengboting:repeat:moqi', id: 'c7_cut_repeat_moqi', npcId: 'moqi', mood: 'repeat', text: '“此事方才本官已言明在先，御史莫要在此空耗烛火。”' },
  { key: 'fengboting:repeat:zhou', id: 'c7_cut_repeat_zhou', npcId: 'zhou', mood: 'repeat', text: '“方才下官已回禀清楚，大人请再查别处疑点吧。”' },
  // 3 开场旁白
  { key: 'fengboting:opening:0', id: 'c7_nar_open_0', npcId: 'narrator', text: '绍兴十一年岁末，冷雨冻雪锁住临安城。宋金和议将定，大理寺深处的风波亭却灯火彻夜。' },
  { key: 'fengboting:opening:1', id: 'c7_nar_open_1', npcId: 'narrator', text: '鄂州副将一纸首告状，将抗金名将岳飞、岳云与张宪悉数投入死牢，严刑两月仍无一字画押。' },
  { key: 'fengboting:opening:2', id: 'c7_nar_open_2', npcId: 'narrator', text: '腊月廿九除夕前夜，相府东厢递出催命小纸。‘莫须有’三字背后，是军将挟怨构陷，还是君相合谋定局？' },
  // 1 剧情背景简述旁白
  { key: 'fengboting:briefing', id: 'c7_nar_briefing', npcId: 'narrator', text: '绍兴十一年冬，宋金和议将成，抗金名将岳飞突遭解职下狱。鄂州副将王俊一纸首告状掀翻岳家军，大理寺风波亭内严刑两月仍无铁证，除夕前夜却传出神秘御前密札催命。今夜你将以御史台密遣复勘御史之身，当堂核验三方口供，决定这桩千古奇冤如何载入史册。' },
  // 5 结局旁白
  { key: 'fengboting:ending:truth', id: 'c7_nar_end_truth', npcId: 'narrator', text: '铁案真卷，浩气照青史。你在复勘密卷中一字不讳。卷中载明：张俊幕府代拟首告状、重金收买王俊；秦桧排挤原审官何铸与薛仁辅，改派万俟卨凑供成狱；除夕前夜更有东厢小纸与御笔朱批落定此案。虽知此卷呈上必遭权相封杀，你仍同周三畏与狱卒隗顺暗留副本于秘阁。二十年后孝宗即位，正是这卷铁证为岳武穆彻底昭雪！' },
  { key: 'fengboting:ending:curved', id: 'c7_nar_end_curved', npcId: 'narrator', text: '莫须有字，体面写进实录。你明明已握有张俊幕府改稿、血供夹页与东厢密札抄本，落笔时却仍顾忌君相颜面与和议大局，顺着万俟卨的口径写下狱成伏法、悉合旧制。次日除夕爆竹齐鸣，临安歌舞升平，秦桧笑着收下你的复勘卷宗。纸上最顺耳的那份定谳，替世间埋葬了一代忠魂。' },
  { key: 'fengboting:ending:scapegoat', id: 'c7_nar_end_scapegoat', npcId: 'narrator', text: '诛一小校，相府依旧高枕。你的卷宗将整桩风波亭冤狱归咎于前军副统制王俊一人挟怨构陷、蒙蔽公堂。王俊被削职问斩以平军心，而暗改底稿的张俊、严刑逼供的万俟卨与递出东厢小纸的权相尽数脱身。临安城外雪落无声，所有人都知道一把小刀掀不翻岳家军，却再没人敢抬头望向那座东厢。' },
  { key: 'fengboting:ending:sealed', id: 'c7_nar_end_sealed', npcId: 'narrator', text: '烛尽亭寒，孤卷锁入旧柜。十支烛火燃尽，你未能撬开三人口供闭环，只得将大半疑点批作存疑待考。卷宗系上麻绳封入御史台旧柜，风波亭的铁门在寒雨中缓缓合拢。那一夜之后，再无官史敢轻易重提莫须有三字的来历。' },
  { key: 'fengboting:ending:partial', id: 'c7_nar_end_partial', npcId: 'narrator', text: '裂开一缝，迷雾犹锁风波亭。你戳破了部分伪供，让首告造假或严刑逼供的真相露出一角，却仍让最顶层那一环从指缝间滑脱。卷宗呈入朝堂激起一阵波澜，终究未能阻住除夕寒夜的赐死诏书。' },
];

const ALL_JOBS = [
  ...CARD_ITEMS.map((x) => ({ ...x, kind: 'card' })),
  ...CUTSCENE_ITEMS.map((x) => ({ ...x, kind: 'cutscene' })),
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-c7-tts-'));
let lastReqTs = 0;

async function fetchPcmChunk(voice, reqPrompt) {
  const waitMs = Math.max(0, lastReqTs + MIN_INTERVAL_MS - Date.now());
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  lastReqTs = Date.now();

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${LOCKED_MODEL}:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: reqPrompt }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
        },
      }),
    }
  );
  if (!resp.ok) {
    const txt = (await resp.text()).slice(0, 220);
    return { err: `HTTP ${resp.status}: ${txt}`, status: resp.status };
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

function splitLongSentences(spoken) {
  const rawParts = spoken.match(/[^。；！？]+[。；！？]?/g) || [spoken];
  const out = [];
  for (const p of rawParts) {
    const s = p.trim();
    if (!s) continue;
    if (out.length > 0 && out[out.length - 1].length < 18) {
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

  const afChain = 'silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=9';

  if (wavPaths.length === 1) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wavPaths[0], '-af', afChain, '-ar', '24000', '-ac', '1', '-b:a', '48k', mp3Path]);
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

async function synthesizeOne(job) {
  const mp3Path = path.join(OUT_DIR, `${job.id}.mp3`);
  const selected = !ONLY_IDS || ONLY_IDS.has(job.id);
  if ((!selected || !FORCE) && fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 2500) {
    const dur = parseFloat(
      execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path]).toString().trim()
    ) || 0;
    return { skipped: true, size: fs.statSync(mp3Path).size, dur };
  }

  const role = ROLE_ACTING[job.npcId] || ROLE_ACTING.narrator;
  const moodKey = job.npcId === 'narrator' ? 'narrator' : job.mood || 'card';
  const moodHint = MOOD_HINTS[moodKey] || MOOD_HINTS.card;
  const spokenRaw = extractSpokenText(job.text);
  const spokenTts = toTtsPronunciation(spokenRaw);
  const fullPrompt = `Speak as ${role.base}, ${moodHint}: ${spokenTts}`;
  const shortPrompt = `Speak as ${role.short}: ${spokenTts}`;
  const maxPerChar = job.npcId === 'narrator' ? 0.65 : 0.52;
  const minAllowedDur = Math.max(1.2, spokenRaw.length * 0.13);
  const maxAllowedDur = Math.max(14, spokenRaw.length * maxPerChar);

  let lastErr = '';
  let rateLimitHits = 0;
  for (let attempt = 1; attempt <= 4; ) {
    try {
      const cleanTts = spokenTts.replace(/[：:]/g, '，').replace(/、/g, '，').replace(/，+/g, '，');
      let chunks = null;
      if (attempt <= 3) {
        const reqPrompt =
          attempt === 1
            ? `Speak in Mandarin Chinese as ${role.short}: ${cleanTts}`
            : attempt === 2
              ? `# TRANSCRIPT\nSpeaker 1: ${cleanTts}`
              : `Read the following Chinese transcript verbatim:\n${cleanTts}`;
        const r = await fetchPcmChunk(role.voice, reqPrompt);
        if (r?.err) {
          lastErr = `${LOCKED_MODEL} ${r.err}`;
          if (r.status === 429) {
            rateLimitHits += 1;
            const isDaily = /PerDay|daily|RPD/i.test(r.err);
            console.warn(`  [429#${rateLimitHits}] ${job.id} (${isDaily ? 'RPD?' : 'RPM'}): ${r.err.slice(0, 180)}`);
            if (isDaily || rateLimitHits >= 5) {
              throw new Error(`RATE_LIMIT_EXHAUSTED ${job.id}: ${r.err}`);
            }
            const backoff = Math.min(90000, 25000 + rateLimitHits * 15000);
            await new Promise((res) => setTimeout(res, backoff));
            continue;
          }
          console.warn(`  [WARN] ${job.id} attempt ${attempt}: ${r.err.slice(0, 160)}`);
          await new Promise((res) => setTimeout(res, 3000 * attempt));
          attempt += 1;
          continue;
        }
        chunks = [r];
      } else {
        const parts = splitLongSentences(cleanTts);
        const collected = [];
        let partFailed = false;
        let hit429 = false;
        for (const seg of parts) {
          const r = await fetchPcmChunk(role.voice, `# TRANSCRIPT\nSpeaker 1: ${seg}`);
          if (r?.err) {
            lastErr = `${LOCKED_MODEL} split(${seg.slice(0, 8)}): ${r.err}`;
            partFailed = true;
            if (r.status === 429) {
              hit429 = true;
              rateLimitHits += 1;
              if (/PerDay|daily|RPD/i.test(r.err) || rateLimitHits >= 5) {
                throw new Error(`RATE_LIMIT_EXHAUSTED ${job.id}: ${r.err}`);
              }
              await new Promise((res) => setTimeout(res, Math.min(90000, 25000 + rateLimitHits * 15000)));
            }
            break;
          }
          collected.push(r);
        }
        if (partFailed) {
          if (!hit429) attempt += 1;
          continue;
        }
        chunks = collected;
      }

      encodeRawBuffersToMp3(chunks, `${job.id}_a${attempt}`, mp3Path);
      const size = fs.statSync(mp3Path).size;
      const dur =
        parseFloat(
          execFileSync('ffprobe', [
            '-v', 'error', '-show_entries', 'format=duration',
            '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path,
          ])
            .toString()
            .trim()
        ) || 0;
      if (size < 2500 || dur < minAllowedDur || dur > maxAllowedDur) {
        try { fs.unlinkSync(mp3Path); } catch {}
        lastErr = `${LOCKED_MODEL} abnormal duration ${dur.toFixed(1)}s (allowed ${minAllowedDur.toFixed(1)}-${maxAllowedDur.toFixed(1)}s)`;
        attempt += 1;
        continue;
      }
      return { skipped: false, size, dur, model: LOCKED_MODEL, voice: role.voice };
    } catch (e) {
      if (String(e?.message || e).includes('RATE_LIMIT_EXHAUSTED')) throw e;
      lastErr = e?.message || String(e);
      await new Promise((r) => setTimeout(r, 3000 * attempt));
      attempt += 1;
    }
  }
  return { failed: true, err: `录制失败 ${job.id}: ${lastErr}`, size: 0, dur: 0 };
}

function mergeIntoStaticVoiceMap() {
  const mapFile = path.join(ROOT, 'src', 'audio', 'staticVoiceMap.ts');
  const raw = fs.readFileSync(mapFile, 'utf8');
  const cardMatch = raw.match(/export const STATIC_VOICE_MAP: Record<string, string> = (\{[\s\S]*?\n\});/);
  const cutMatch = raw.match(/export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = (\{[\s\S]*?\n\});/);
  if (!cardMatch || !cutMatch) {
    throw new Error('无法解析现有 src/audio/staticVoiceMap.ts 结构');
  }
  const existingCards = JSON.parse(cardMatch[1]);
  const existingCuts = JSON.parse(cutMatch[1]);

  // 清理旧的 c7_ 条目后重新写入，保持前三卷宗原封不动
  for (const [k, v] of Object.entries(existingCards)) {
    if (String(v).startsWith('/audio/voice/c7_')) delete existingCards[k];
  }
  for (const [k, v] of Object.entries(existingCuts)) {
    if (k.startsWith('fengboting:') || String(v).startsWith('/audio/voice/c7_')) delete existingCuts[k];
  }

  for (const it of CARD_ITEMS) {
    const key = `${it.npcId}:${extractSpokenText(it.text).slice(0, 220)}`;
    existingCards[key] = `/audio/voice/${it.id}.mp3`;
  }
  for (const it of CUTSCENE_ITEMS) {
    existingCuts[it.key] = `/audio/voice/${it.id}.mp3`;
  }

  const tsContent = `/**
 * 由 scripts/prebake_voices.mjs 与 scripts/prebake_case_fengboting.mjs 通过 Google Gemini TTS 单角色锁定单模型离线预录的影视级语音映射
 * - STATIC_VOICE_MAP：各卷宗固定卡片（初始证词 / 解锁密档 / 改口证词 / 御案物证）
 * - STATIC_CUTSCENE_VOICE_MAP：各卷宗固定对质过场与开场/简述/结局旁白语音
 * - 后续自拟卷宗不在映射表内，默认静默不配音
 */
export const STATIC_VOICE_MAP: Record<string, string> = ${JSON.stringify(existingCards, null, 2)};

export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = ${JSON.stringify(existingCuts, null, 2)};
`;
  fs.writeFileSync(mapFile, tsContent);
  console.log(
    `Updated staticVoiceMap.ts -> Cards=${Object.keys(existingCards).length}, Cutscenes=${Object.keys(existingCuts).length}`
  );
}

let completed = 0;
let newlyBaked = 0;
let totalBytes = 0;
const failedJobs = [];

try {
  for (const job of ALL_JOBS) {
    const t0 = Date.now();
    const res = await synthesizeOne(job);
    completed += 1;
    if (res.failed) {
      failedJobs.push({ id: job.id, err: res.err });
      console.error(`[${completed}/${ALL_JOBS.length}] FAIL ${job.id}: ${res.err}`);
      continue;
    }
    totalBytes += res.size;
    if (!res.skipped) newlyBaked += 1;
    console.log(
      `[${completed}/${ALL_JOBS.length}] ${job.id}.mp3 (${(res.size / 1024).toFixed(1)}KB, ${(res.dur || 0).toFixed(1)}s) ${
        res.skipped ? 'SKIP' : `OK via ${res.model}/${res.voice} in ${Date.now() - t0}ms`
      }`
    );
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (failedJobs.length > 0) {
  console.error(`FAILED ${failedJobs.length} clips:`, failedJobs);
  process.exit(1);
}

mergeIntoStaticVoiceMap();
console.log(
  `DONE CASE 7 VOICE! TotalClips=${ALL_JOBS.length}, NewlyBaked=${newlyBaked}, TotalSize=${(totalBytes / 1024 / 1024).toFixed(2)} MB`
);
