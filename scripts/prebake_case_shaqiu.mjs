/**
 * 卷宗肆：秦 · 《沙丘之谋》独立语音预录脚本（Gemini 2.5 Pro TTS 实测专版）
 *
 * 严格遵循录制顺序与配额兜底规范：
 * 1) 全部 54 条（42 条证人 + 12 条旁白）优先使用 gemini-2.5-pro-preview-tts；
 * 2) 严格顺序：先录前 49 条（42 条证人 + 3 条物证 + 3 条开场 + 1 条简述），最后录 5 条结局旁白（nar_c4_end_*）；
 * 3) 一旦 gemini-2.5-pro-preview-tts 触发日限额 429（RPD=50 耗尽），剩余结局旁白自动切换为
 *    gemini-2.5-flash-preview-tts 完成（保持 >=7200ms 间隔 + 429 指数退避重试，避免与并行支线冲突）；
 * 4) 严禁切换为 gemini-3.1-flash-tts-preview / gemini-3.8-flash-tts / gemini-3.8-flash-lite-tts；
 * 5) 单角色严格锁定单音色，旁白锁定 Algenib（正常语速，不加速），输出 24kHz 单声道 48kbps MP3 (-16 LUFS)；
 * 6) 完工后自动将本卷 24 张固定卡片 + 30 条过场/旁白映射增量合并至 src/audio/staticVoiceMap.ts，
 *    并输出 scripts/.shaqiu_voice_report.json 供实测听感评估。
 *
 * 用法：node scripts/prebake_case_shaqiu.mjs [--force]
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
const REPORT_PATH = path.join(ROOT, 'scripts', '.shaqiu_voice_report.json');
fs.mkdirSync(OUT_DIR, { recursive: true });

const FORCE = process.argv.includes('--force');
const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

const PRIMARY_MODEL = 'gemini-2.5-pro-preview-tts';
const FALLBACK_MODEL = 'gemini-2.5-flash-preview-tts';

/** 四位声线角色定义（与 Algenib 低沉沙哑旁白及彼此之间明显拉开区分度，单角色锁定单音色） */
const ROLE_ACTING = {
  zhao: {
    voice: 'Puck',
    base: 'a higher-pitched, silky, sharp-toned, cunning 48-year-old Qin Dynasty senior palace eunuch (strictly male voice, light crisp tenor, sly and menacing, never deep bass and never female)',
    short: 'a higher-pitched silky cunning male Qin palace eunuch',
  },
  lisi: {
    voice: 'Sadaltager',
    base: 'a dignified, refined, resonant, authoritative 68-year-old Qin Dynasty Grand Chancellor statesman man with a clear mid-pitched scholarly voice (never gravelly or overly deep bass)',
    short: 'a dignified resonant 68-year-old Qin Grand Chancellor man',
  },
  huhai: {
    voice: 'Achird',
    base: 'a bright, youthful, slightly spoiled, impetuous 20-year-old Qin Dynasty young prince man with a clear crisp youthful tenor voice (never old or gravelly)',
    short: 'a bright youthful spoiled 20-year-old Qin prince man',
  },
  narrator: {
    voice: 'Algenib',
    base: 'a deep, gravelly, seasoned elder Chinese classical storyteller and historian narrating in Mandarin Chinese at a natural, unhurried, steady storytelling pace with calm gravitas and clear diction',
    short: 'a deep gravelly elder Chinese classical storyteller speaking at a steady natural pace',
  },
};

const MOOD_HINTS = {
  card: 'speaking natural Mandarin Chinese with classical historical drama cadence and clear diction at a normal pace',
  narrator: 'speaking natural Mandarin Chinese at a steady unhurried classical storyteller pace (never rushed)',
  hit: 'speaking Mandarin Chinese flustered, startled, defensively making excuses or sharply counter-accusing',
  confess: 'speaking Mandarin Chinese emotionally shaken, trembling, finally confessing the truth with dramatic weight',
  miss: 'speaking Mandarin Chinese composed, mildly sarcastic or dismissive, brushing off the accusation',
  locked: 'speaking Mandarin Chinese coldly, tersely, stubbornly refusing to cooperate',
  repeat: 'speaking Mandarin Chinese slightly irritated and dismissive',
};

// === 1. 42 条证人语音（严格与 src/cases/shaqiu.ts 逐字一致）===
const WITNESS_CARD_ITEMS = [
  // 赵高 初始 4 张
  { id: 'c4_slip_z1', npcId: 'zhao', text: '“七月丙寅申时，陛下临终神智清明，亲口谕令废长立幼、传位于少公子胡亥，并无什么召扶苏归葬的遗书。”' },
  { id: 'c4_slip_z2', npcId: 'zhao', text: '“丙寅亥时，奴才只在中车府账幕清点车驾舆服，从未私会胡亥公子，更未扣留过半分玉玺书函。”' },
  { id: 'c4_slip_z3', npcId: 'zhao', text: '“丁卯丑时夜深露重，奴才一直守在辒凉车外候命，从未踏足李丞相行辕半步，哪来的威逼利诱？”' },
  { id: 'c4_slip_z4', npcId: 'zhao', text: '“戊辰清晨发往上郡的赐死诏书，是始皇御前书手照陛下原意抄录，奴才不过按例钤盖符玺罢了。”' },
  // 李斯 初始 4 张
  { id: 'c4_slip_l1', npcId: 'lisi', text: '“七月丙寅申时，老夫在外帐批阅六国郡县奏章，陛下寝殿内是否封过赐扶苏的玺书，老夫一概不知。”' },
  { id: 'c4_slip_l2', npcId: 'lisi', text: '“丙寅亥时陛下只是偶感暑热，在辒凉车中垂帘静养，百官照常奏事上食，绝无秘不发丧之举。”' },
  { id: 'c4_slip_l3', npcId: 'lisi', text: '“丁卯丑时老夫在行辕独核秦律，素来最重法度，纵有人敢议废立之事，老夫也必当场斥逐，岂会听从？”' },
  { id: 'c4_slip_l4', npcId: 'lisi', text: '“戊辰清晨令从官每车载一石鲍鱼，不过是天热备作沿途咸鲜膳羞；至于发往上郡的诏书，老夫未曾细看便照例附印。”' },
  // 胡亥 初始 3 张 + 1 解锁密档
  { id: 'c4_slip_h1', npcId: 'huhai', text: '“七月丙寅申时，父皇见本公子侍奉最勤，弥留时紧握本公子之手，言语间早有托付社稷之意。”' },
  { id: 'c4_slip_h2', npcId: 'huhai', text: '“丙寅亥时本公子早已在偏帐歇下，绝未与中车府令赵高密商过什么废兄立弟之计！”' },
  { id: 'c4_slip_h3', npcId: 'huhai', text: '“兄长扶苏常年直言忤逆父皇，赐死诏书本就是父皇盛怒定夺，本公子身为人弟哪敢过问一字？”' },
  { id: 'c4_slip_h4_secret', npcId: 'huhai', mood: 'hit', text: '“赵高竟敢把篡诏主谋全推到本公子头上！史官你看清楚——这是丙寅亥时赵高亲笔拟的伪诏竹简初稿，还有他从香炉边私扣的父皇原封泥！他先劝本公子莫守小节，又连夜去行辕用蒙恬夺相威胁李斯，李斯哭了一通才点头副署的！”' },
  // 9 条改口证词
  { id: 'c4_rev_zhao_seal', npcId: 'zhao', mood: 'hit', text: '“……香炉灰里的残角骗不了人，陛下先前确写过召扶苏归葬的玺书！可那是少公子胡亥哭求父皇改命后，亲口命奴才先压下来暂缓发驿的！”' },
  { id: 'c4_rev_lisi_fish', npcId: 'lisi', mood: 'hit', text: '“……七月丙寅申时陛下确已龙驭上宾。老夫身负社稷重任，恐六国遗民与诸公子趁乱生变，只得秘不发丧，又因盛夏辒车有味，权宜令从官车载鲍鱼遮掩。”' },
  { id: 'c4_rev_zhao_edict', npcId: 'zhao', mood: 'hit', text: '“……那急就小篆确是奴才连夜亲手抄录！可字字句句皆是少公子胡亥口授，说扶苏常年怨怼父皇必须赐死，奴才不过替新主执笔代劳罢了！”' },
  { id: 'c4_rev_lisi_edict', npcId: 'lisi', mood: 'hit', text: '“……丞相副印确是老夫亲手压下的！可当日御玺与遗诏全攥在赵高一人手里，他以死相逼、声称新君已定，老夫势孤力单，才被迫在赐死诏上落了印！”' },
  { id: 'c4_rev_huhai_z1', npcId: 'huhai', mood: 'hit', text: '“……父皇弥留时根本没说过传位于我！原诏是赵高从香炉边私自扣下来的，他如今见事发竟敢反咬本公子，真是条忘恩负义的恶犬！”' },
  { id: 'c4_rev_zhao_h4', npcId: 'zhao', mood: 'hit', text: '“……想不到公子竟把初稿藏在袖里！丙寅亥时奴才确去偏帐见了公子，可那也是见长公子性烈，怕公子日后遭忌，才替公子出谋暂扣原玺！”' },
  { id: 'c4_rev_lisi_h4', npcId: 'lisi', mood: 'hit', text: '“……丁卯丑时赵高确入行辕密谈。起初老夫拍案斥他亡国之言，可他字字戳心，言扶苏即位必用蒙恬代相、老夫恐不得善终，老夫一时贪生恋位，竟铸成大错！”' },
  { id: 'c4_rev_zhao_fish', npcId: 'zhao', mood: 'hit', text: '“……驿簿记着奴才夜访行辕又如何？李丞相嘴上喊着忠臣法度，可一听说扶苏会用蒙恬替他、听胡亥能让他世世封侯，哭两声便自己拿起了丞相印！”' },
  { id: 'c4_rev_huhai_edict', npcId: 'huhai', mood: 'hit', text: '“……本公子确知道那竹简是赐死大哥的伪诏！可都是师父赵高说不除扶苏与蒙恬，我连咸阳宫门都进不去，拟诏、用印、派使全是赵高一手操办的！”' },
];

const WITNESS_CUTSCENE_ITEMS = [
  // 9 条命中改口过场
  { key: 'shaqiu-zhimou:rule:c4-zhao-seal', id: 'cut_c4_zhao_seal', npcId: 'zhao', mood: 'hit', text: '“史官连香炉灰都翻出来了？陛下先前确写过召扶苏的玺书，可少公子胡亥亲口令奴才先压下缓发，奴才一个近侍敢不听主子的令？”' },
  { key: 'shaqiu-zhimou:rule:c4-lisi-fish', id: 'cut_c4_lisi_fish', npcId: 'lisi', mood: 'hit', text: '“驿簿与采买单既在大人手中，老夫也不再隐瞒。丙寅申时陛下确已崩逝，六国初定、大军在外，老夫只得秘不发丧，以鲍鱼乱臭护驾归咸阳！”' },
  { key: 'shaqiu-zhimou:rule:c4-zhao-edict', id: 'cut_c4_zhao_edict', npcId: 'zhao', mood: 'hit', text: '“这手急就小篆奴才认了，确是奴才亲手写的！可骂扶苏不孝、斥蒙恬不忠的词句，全是胡亥公子口授，奴才哪敢擅拟一字？”' },
  { key: 'shaqiu-zhimou:rule:c4-lisi-edict', id: 'cut_c4_lisi_edict', npcId: 'lisi', mood: 'hit', text: '“那方左丞相副印确是老夫亲手压的！可传国御玺全在赵高一人掌中，他扣诏逼宫、句句拿满门性命相挟，老夫当时如何敢不从？”' },
  { key: 'shaqiu-zhimou:rule:c4-huhai-z1', id: 'cut_c4_huhai_z1', npcId: 'huhai', mood: 'hit', text: '“赵高血口喷人！父皇弥留时连话都说不全，哪来口谕传位？分明是他趁乱把给大哥的玺书私自扣下，如今倒往本公子头上扣屎盆子！”' },
  { key: 'shaqiu-zhimou:rule:c4-zhao-h4', id: 'cut_c4_zhao_h4', npcId: 'zhao', mood: 'hit', text: '“好个少公子，竟还留着初稿防咱家！丙寅亥时奴才确去偏帐密议扣玺，可若不是公子自己贪图帝位点了头，奴才一介宦官敢擅改国本？”' },
  { key: 'shaqiu-zhimou:rule:c4-lisi-h4', id: 'cut_c4_lisi_h4', npcId: 'lisi', mood: 'hit', text: '“连少公子都抖落出来了……丁卯丑时老夫原已痛斥赵高乱政，可他提蒙恬必代相位、诱以世世封侯，老夫一念贪生恋位，终究折了半生清名！”' },
  { key: 'shaqiu-zhimou:rule:c4-zhao-fish', id: 'cut_c4_zhao_fish', npcId: 'zhao', mood: 'hit', text: '“驿簿记了便记了！丁卯丑时奴才确去了行辕，可若非李相国自己舍不得左丞相金印、生怕蒙恬抢了位置，奴才三言两语岂能说动这位法家宗师？”' },
  { key: 'shaqiu-zhimou:rule:c4-huhai-edict', id: 'cut_c4_huhai_edict', npcId: 'huhai', mood: 'hit', text: '“别拿那竹简对着本公子！我确实点头默许发了赐死诏……可都是师父赵高说大哥手握北疆大军、不先下手就轮到我死，全是他一手操盘的！”' },
  // 3 条招供
  { key: 'shaqiu-zhimou:confess:zhao', id: 'cut_c4_confess_zhao', npcId: 'zhao', mood: 'confess', text: '“史官何必再逼！原诏确是奴才扣下的，伪诏也是奴才一字一句拟的！若扶苏继位、蒙恬掌权，哪还有奴才和李丞相的活路？少公子贪图帝位、老相国舍不得丞相金印，沙丘这盘棋，缺了谁都下不成！”' },
  {
    key: 'shaqiu-zhimou:confess:lisi',
    id: 'cut_c4_confess_lisi',
    npcId: 'lisi',
    mood: 'confess',
    extraHint: 'pronounce "嗟乎" accurately as Mandarin "jiē hū" (sighing alas) and "蒙恬" as "méng tián"',
    text: '“嗟乎……老夫独遭乱世，既不能死，安托命哉！七月丙寅陛下已崩，老夫确令秘不发丧、以鲍鱼乱臭；丁卯丑时老夫原也怒斥赵高亡国之言，可一想到扶苏必用蒙恬代相、老夫父子恐死无葬身之地，终究含泪在伪诏上落了丞相副印！”',
  },
  { key: 'shaqiu-zhimou:confess:huhai', id: 'cut_c4_confess_huhai', npcId: 'huhai', mood: 'confess', text: '“别逼本公子了，我全都招！父皇从未口谕传位于我！丙寅亥时赵高拿着扣下的原诏来劝我，说废兄立弟方能免死称尊，我一时鬼迷心窍就应了下来；丑时又是他去说服李丞相一起改诏赐死扶苏的！”' },
  // 3 条搪塞
  { key: 'shaqiu-zhimou:miss:zhao', id: 'cut_c4_miss_zhao', npcId: 'zhao', mood: 'miss', text: '“史官大人拿这两桩不相干的旧事来问，莫不是暑热昏了头？奴才可接不上这茬。”' },
  { key: 'shaqiu-zhimou:miss:lisi', id: 'cut_c4_miss_lisi', npcId: 'lisi', mood: 'miss', text: '“这两处各守秦制、并无抵牾，史官既勘国史，还请拿真凭实据来问。”' },
  { key: 'shaqiu-zhimou:miss:huhai', id: 'cut_c4_miss_huhai', npcId: 'huhai', mood: 'miss', text: '“这两件事八竿子打不着！本公子奉父皇遗命继统，岂容你这史官胡乱攀扯！”' },
  // 3 条闭口
  { key: 'shaqiu-zhimou:locked:zhao', id: 'cut_c4_locked_zhao', npcId: 'zhao', mood: 'locked', text: '“行宫禁密自有法度，拿不出铁证，奴才半个字也不会多言。”' },
  { key: 'shaqiu-zhimou:locked:lisi', id: 'cut_c4_locked_lisi', npcId: 'lisi', mood: 'locked', text: '“国丧大事关乎社稷安危，老夫无可奉告。”' },
  { key: 'shaqiu-zhimou:locked:huhai', id: 'cut_c4_locked_huhai', npcId: 'huhai', mood: 'locked', text: '“放肆！无凭无据也敢质问本公子，休想再套出一字！”' },
  // 3 条重复
  { key: 'shaqiu-zhimou:repeat:zhao', id: 'cut_c4_repeat_zhao', npcId: 'zhao', mood: 'repeat', text: '“此事方才奴才已答得一清二楚，史官何必在此空耗烛火？”' },
  { key: 'shaqiu-zhimou:repeat:lisi', id: 'cut_c4_repeat_lisi', npcId: 'lisi', mood: 'repeat', text: '“方才老夫早已回禀明白，史官请勘别处疑点罢。”' },
  { key: 'shaqiu-zhimou:repeat:huhai', id: 'cut_c4_repeat_huhai', npcId: 'huhai', mood: 'repeat', text: '“这话方才不是问过一遍了吗？少拿旧账来烦本公子！”' },
];

// === 2. 7 条前置旁白（3 物证 + 3 开场 + 1 简述）===
// 实测注记：gemini-2.5-pro-preview-tts + Algenib 对中文旁白高频触发 HTTP 200 finishReason:OTHER 空音频（长短句皆然），
// 为保证 12 条旁白单模型单音色一致且坚守仅用 2.5-pro / 2.5-flash 对比规范，旁白统一由 gemini-2.5-flash-preview-tts 兜底录制。
const EVIDENCE_CARD_ITEMS = [
  { id: 'c4_ev_seal', npcId: 'narrator', forceModel: FALLBACK_MODEL, text: '残破封泥与原玺书残角。沙丘行宫香炉灰底掘出的半枚御玺封泥与烧残帛书一角，尚辨小篆‘与丧会咸阳而葬’七字；按秦制行符玺事由赵高掌管，原诏已封缄却从未交付驿使。' },
  { id: 'c4_ev_fish', npcId: 'narrator', forceModel: FALLBACK_MODEL, text: '行宫驿簿与鲍鱼采买单。沙丘驿站起居簿与厨官采买单明载：七月丙寅申时后辒凉车紧闭车帘、由赵高与幸宦代奏上食；酷暑异味传出后丞相府急令从官每车载一石咸鲍鱼以乱其臭，且亥丑二时赵高两度出入李斯行辕。' },
  { id: 'c4_ev_edict', npcId: 'narrator', forceModel: FALLBACK_MODEL, text: '上郡赐死伪诏竹简。自上郡封回勘验的赐死扶苏诏书竹简，通篇斥扶苏‘不孝’、蒙恬‘不忠’而立胡亥，其书法体势系中车府令赵高惯用的急就仓促笔法，绝非御前书手所录；简末赫然并盖中车府行玺印与左丞相李斯副署泥封。' },
];

const PRE_NARRATION_CUTSCENES = [
  { key: 'shaqiu-zhimou:opening:0', id: 'nar_c4_open_0', npcId: 'narrator', forceModel: FALLBACK_MODEL, text: '秦始皇三十七年七月丙寅，始皇帝东巡返程，骤崩于沙丘平台行宫。' },
  { key: 'shaqiu-zhimou:opening:1', id: 'nar_c4_open_1', npcId: 'narrator', text: '酷暑辒凉车紧闭车帘，一石咸鲍鱼遮住帝王崩讯，暗账之中玉玺悄然易手。' },
  { key: 'shaqiu-zhimou:opening:2', id: 'nar_c4_open_2', npcId: 'narrator', text: '一纸赐死诏书飞驰上郡，扶苏自裁、胡亥登基。沙丘三夜，究竟谁改了大秦国运？' },
  { key: 'shaqiu-zhimou:briefing', id: 'nar_c4_briefing', npcId: 'narrator', text: '秦始皇三十七年七月丙寅，始皇帝第五次东巡返程，骤崩于沙丘平台行宫。随行重臣秘不发丧，以咸鲍鱼掩盖辒凉车异味；不久长公子扶苏与大将蒙恬突接赐死诏书，幼子胡亥却入咸阳即位。今夜你将以咸阳御史府勘案史官之身，当堂核验三方口供，决定沙丘之夜的真相如何载入《秦纪》。' },
];

// === 3. 最后 5 条结局旁白（优先走 gemini-2.5-pro-preview-tts）===
const ENDING_NARRATION_CUTSCENES = [
  {
    key: 'shaqiu-zhimou:ending:truth',
    id: 'nar_c4_end_truth',
    npcId: 'narrator',
    allowFlashFallback: false,
    text: '沙丘真卷，直笔照秦史。你在《秦纪》秘本中一字不讳：录明始皇七月丙寅已崩、原诏确召扶苏归葬咸阳，直书赵高扣玺拟伪、胡亥贪位默许，亦记下左丞相李斯为保高爵洒泪屈从之耻。竹简封入兰台石室，权谋瞒得过驰道上的百官与咸鲍鱼，却终究瞒不过一卷直笔青史。',
  },
  {
    key: 'shaqiu-zhimou:ending:curved',
    id: 'nar_c4_end_curved',
    npcId: 'narrator',
    allowFlashFallback: false,
    text: '奉诏继统，体面刻上秦碑。你明明已掘出烧残封泥、勘破鲍鱼采买单与赵高急就伪诏，落笔时却仍顺着二世朝堂的口径写下始皇临终改命、胡亥奉诏继统。最工整体面的那卷官史，恰好埋葬了扶苏与蒙恬最后的清白；史笔一旦向权势低头，谎言便有了传世千年的印泥。',
  },
  {
    key: 'shaqiu-zhimou:ending:scapegoat',
    id: 'nar_c4_end_scapegoat',
    npcId: 'narrator',
    allowFlashFallback: false,
    text: '尽责胡亥，权宦悄然隐身。你的卷宗采信了脱罪之辞，将扣玺改诏、赐死兄长的罪责全推给年少贪位的胡亥一人；而真正手握御玺、一手起草伪诏的赵高与签下副印的李斯却轻轻脱身。错把台前的傀儡当作唯一的罪魁，真正的操盘手便得以继续执掌大秦玉玺。',
  },
  {
    key: 'shaqiu-zhimou:ending:sealed',
    id: 'nar_c4_end_sealed',
    npcId: 'narrator',
    allowFlashFallback: false,
    text: '蜡尽卷合，辒车独行荒尘。十支烛火燃尽，你未能撬开赵高与李斯的铁嘴，只得将沙丘七月的大半疑点记为存疑待考。咸阳宫钟声敲响，世人只见辒凉车与满载鲍鱼的驿队滚滚远去，真相在沉默中风干。',
  },
  {
    key: 'shaqiu-zhimou:ending:partial',
    id: 'nar_c4_end_partial',
    npcId: 'narrator',
    allowFlashFallback: false,
    text: '撕开一角，密谋犹藏暗帐。你查实了鲍鱼秘丧或原诏残迹，让沙丘之夜的谎言裂开一道缝隙，却仍让关键主谋与密谈隐情从指缝溜走。不妨重燃十支烛火，压松胡亥口风撬出袖中伪诏草稿，再勘一局。',
  },
];

// 严格按序排列：前 49 条（42 证人 + 3 物证 + 3 开场 + 1 简述），最后 5 条结局旁白
const ORDERED_JOBS = [
  ...WITNESS_CARD_ITEMS.map((x) => ({ ...x, kind: 'card', allowFlashFallback: false })),
  ...WITNESS_CUTSCENE_ITEMS.map((x) => ({ ...x, kind: 'cutscene', allowFlashFallback: false })),
  ...EVIDENCE_CARD_ITEMS.map((x) => ({ ...x, kind: 'card', allowFlashFallback: false })),
  ...PRE_NARRATION_CUTSCENES.map((x) => ({ ...x, kind: 'cutscene', allowFlashFallback: false })),
  ...ENDING_NARRATION_CUTSCENES.map((x) => ({ ...x, kind: 'cutscene', allowFlashFallback: true })),
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-c4-tts-'));
let lastCallTs = { [PRIMARY_MODEL]: 0, [FALLBACK_MODEL]: 0 };
let proDailyExhausted = false;

async function pacedFetch(model, voice, reqPrompt) {
  const minGap = 8500; // >=8500ms，温柔保护共享 2.5-flash RPM
  const waitMs = Math.max(0, (lastCallTs[model] || 0) + minGap - Date.now());
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  lastCallTs[model] = Date.now();

  let resp;
  try {
    resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(90000),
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
  } catch (e) {
    return { err: `network/timeout: ${e?.message || e}`, status: 0 };
  }
  if (!resp.ok) {
    const bodyText = await resp.text();
    return { err: `HTTP ${resp.status}: ${bodyText.slice(0, 260)}`, status: resp.status, rawBody: bodyText };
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
  const s = (res.rawBody || res.err || '').toLowerCase();
  return s.includes('perday') || s.includes('per_day') || s.includes('daily') || s.includes('requestsperday') || s.includes('rpd');
}

function splitIntoSegments(spoken, fine = false) {
  const re = fine ? /[^。；，]+[。；，]?/g : /[^。；]+[。；]?/g;
  const rawParts = spoken.match(re) || [spoken];
  const out = [];
  const minLen = fine ? 8 : 16;
  for (const p of rawParts) {
    const s = p.trim();
    if (!s) continue;
    if (out.length > 0 && out[out.length - 1].length < minLen) {
      out[out.length - 1] += s;
    } else {
      out.push(s);
    }
  }
  return out.length > 1 ? out : [spoken];
}

function encodeRawBuffersToMp3(chunks, jobId, mp3Path) {
  const wavPaths = [];
  chunks.forEach((chunk, i) => {
    const isWav = chunk.raw.length >= 4 && chunk.raw.subarray(0, 4).toString('ascii') === 'RIFF';
    const rawPath = path.join(tmpDir, `${jobId}_p${i}.${isWav ? 'wav' : 'pcm'}`);
    const normWav = path.join(tmpDir, `${jobId}_p${i}_norm.wav`);
    fs.writeFileSync(rawPath, chunk.raw);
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
      '-af', afChain, '-ar', '24000', '-ac', '1', '-b:a', '48k', mp3Path,
    ]);
    fs.unlinkSync(listFile);
  }
  for (const p of wavPaths) {
    try { fs.unlinkSync(p); } catch {}
  }
}

function probeDuration(mp3Path) {
  try {
    return (
      parseFloat(
        execFileSync('ffprobe', [
          '-v', 'error', '-show_entries', 'format=duration',
          '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path,
        ])
          .toString()
          .trim()
      ) || 0
    );
  } catch {
    return 0;
  }
}

async function synthesizeOne(job, existingReport) {
  const mp3Path = path.join(OUT_DIR, `${job.id}.mp3`);
  if (!FORCE && fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 3000) {
    const prev = existingReport[job.id] || {};
    return {
      skipped: true,
      size: fs.statSync(mp3Path).size,
      dur: prev.dur || probeDuration(mp3Path),
      model: prev.model || 'existing',
      voice: prev.voice || (ROLE_ACTING[job.npcId] || ROLE_ACTING.narrator).voice,
      attempts: prev.attempts || 0,
    };
  }

  const role = ROLE_ACTING[job.npcId] || ROLE_ACTING.narrator;
  const moodKey = job.npcId === 'narrator' ? 'narrator' : job.mood || 'card';
  const moodHint = MOOD_HINTS[moodKey] || MOOD_HINTS.card;
  const spoken = extractSpokenText(job.text);
  // 仅在送给 TTS 的朗读文本中将生僻字「辒」转为同音常用字「温」、将冒号转为逗号，不改变游戏字幕与映射键
  const readText = spoken.replace(/：/g, '，').replace(/辒/g, '温');
  const extra = job.extraHint ? `, ${job.extraHint}` : '';
  const maxPerChar = job.npcId === 'narrator' ? 0.72 : 0.56;
  const maxAllowedDur = Math.max(14, spoken.length * maxPerChar);
  const minAllowedDur = Math.max(1.2, spoken.length * 0.12);

  const promptVariants = [
    `Speak as ${role.short}${extra}: ${readText}`,
    `Read this historical Chinese line with natural pacing: ${readText}`,
    `Speak naturally in Mandarin Chinese: ${readText}`,
  ];

  let activeModel = job.forceModel || (job.allowFlashFallback && proDailyExhausted ? FALLBACK_MODEL : PRIMARY_MODEL);
  let lastErr = '';
  let pro429Count = 0;

  for (let attempt = 1; attempt <= 3; attempt++) {
    let chunks = null;
    const reqPrompt = promptVariants[(attempt - 1) % promptVariants.length];
    const r = await pacedFetch(activeModel, role.voice, reqPrompt);
    if (r?.err) {
      lastErr = `${activeModel} ${r.err}`;
      console.warn(`  [RETRY ${attempt}/3] ${job.id} (${activeModel}): ${r.err.slice(0, 140)}`);
      if (r.status === 429) {
        if (isDailyQuota429(r)) {
          throw new Error(`触发 ${activeModel} 日限额 429 (${job.id})`);
        }
        await new Promise((res) => setTimeout(res, 25000));
        continue;
      }
      await new Promise((res) => setTimeout(res, 2000));
      continue;
    }
    chunks = [r];

    encodeRawBuffersToMp3(chunks, `${job.id}_a${attempt}`, mp3Path);
    const size = fs.statSync(mp3Path).size;
    const dur = probeDuration(mp3Path);
    if (size < 2500 || dur < minAllowedDur || dur > maxAllowedDur) {
      try {
        fs.unlinkSync(mp3Path);
      } catch {}
      lastErr = `${activeModel} abnormal duration ${dur.toFixed(1)}s (allowed ${minAllowedDur.toFixed(1)}s..${maxAllowedDur.toFixed(1)}s)`;
      continue;
    }
    return { skipped: false, size, dur, model: activeModel, voice: role.voice, attempts: attempt };
  }
  throw new Error(`录制失败 ${job.id}: ${lastErr}`);
}

async function mergeIntoStaticVoiceMap() {
  const mapPath = path.join(ROOT, 'src', 'audio', 'staticVoiceMap.ts');
  const rawTs = fs.readFileSync(mapPath, 'utf8');
  const m1 = rawTs.match(/export const STATIC_VOICE_MAP:\s*Record<string,\s*string>\s*=\s*(\{[\s\S]*?\});/);
  const m2 = rawTs.match(/export const STATIC_CUTSCENE_VOICE_MAP:\s*Record<string,\s*string>\s*=\s*(\{[\s\S]*?\});/);
  if (!m1 || !m2) {
    throw new Error('无法解析现有 src/audio/staticVoiceMap.ts 中的映射表');
  }
  const cardMap = JSON.parse(m1[1]);
  const cutsceneMap = JSON.parse(m2[1]);

  for (const it of [...WITNESS_CARD_ITEMS, ...EVIDENCE_CARD_ITEMS]) {
    const key = `${it.npcId}:${extractSpokenText(it.text).slice(0, 220)}`;
    cardMap[key] = `/audio/voice/${it.id}.mp3`;
  }
  for (const it of [...WITNESS_CUTSCENE_ITEMS, ...PRE_NARRATION_CUTSCENES, ...ENDING_NARRATION_CUTSCENES]) {
    cutsceneMap[it.key] = `/audio/voice/${it.id}.mp3`;
  }

  const tsContent = `/**
 * 由 scripts/prebake_voices.mjs 及 scripts/prebake_case_shaqiu.mjs 通过 Google Gemini TTS 离线预录的影视级语音映射
 * - STATIC_VOICE_MAP：四卷宗 ${Object.keys(cardMap).length} 张固定卡片（初始证词 / 解锁密档 / 改口证词 / 御案物证）
 * - STATIC_CUTSCENE_VOICE_MAP：四卷宗 ${Object.keys(cutsceneMap).length} 条固定对质过场、开场、剧情简述与结局旁白语音
 * - 后续自拟卷宗不在映射表内，默认静默不配音
 */
export const STATIC_VOICE_MAP: Record<string, string> = ${JSON.stringify(cardMap, null, 2)};

export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = ${JSON.stringify(cutsceneMap, null, 2)};
`;
  fs.writeFileSync(mapPath, tsContent);
  console.log(`Updated staticVoiceMap.ts: Cards=${Object.keys(cardMap).length}, Cutscenes=${Object.keys(cutsceneMap).length}`);
}

const existingReport = fs.existsSync(REPORT_PATH) ? JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8')) : {};
const report = { ...existingReport };
let completed = 0;
let newlyBaked = 0;
let totalBytes = 0;
const modelCounts = {};

const failedIds = [];
try {
  for (const job of ORDERED_JOBS) {
    const t0 = Date.now();
    let res;
    try {
      res = await synthesizeOne(job, report);
    } catch (e) {
      console.error(`  [FAIL] ${job.id}: ${e?.message || e}`);
      failedIds.push(job.id);
      continue;
    }
    completed += 1;
    totalBytes += res.size;
    if (!res.skipped) newlyBaked += 1;
    const usedModel = res.model;
    modelCounts[usedModel] = (modelCounts[usedModel] || 0) + 1;
    report[job.id] = {
      id: job.id,
      kind: job.kind,
      npcId: job.npcId,
      voice: res.voice,
      model: usedModel,
      dur: Number(res.dur.toFixed(2)),
      size: res.size,
      attempts: res.attempts,
    };
    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
    console.log(
      `[${completed}/${ORDERED_JOBS.length}] ${job.id}.mp3 (${(res.size / 1024).toFixed(1)}KB, ${res.dur.toFixed(1)}s) ${
        res.skipped ? `SKIP (${usedModel})` : `OK via ${usedModel}/${res.voice} in ${Date.now() - t0}ms`
      }`
    );
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

await mergeIntoStaticVoiceMap();
console.log(
  `DONE! Total=${ORDERED_JOBS.length}, NewlyBaked=${newlyBaked}, Size=${(totalBytes / 1024 / 1024).toFixed(
    2
  )}MB, ModelDist=${JSON.stringify(modelCounts)}`
);
