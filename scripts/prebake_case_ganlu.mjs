/**
 * 卷宗陆《甘露之变》专属离线预录语音脚本（主人指定实测模型：gemini-3.8-flash-lite-tts）
 * - 全部 54 条语音（42 条证人 + 12 条旁白）一律锁定 gemini-3.8-flash-lite-tts，严禁切换任何其他模型
 * - 全部语音文件统一使用 c6_ 前缀落盘于 public/audio/voice/c6_*.mp3
 * - 节流间隔 >= 7500ms，遇 HTTP 429 指数退避重试，避免与并行支线发生 RPM 冲突
 * - 优先使用纯中文输入（零英文导演提示干扰），自动裁切首尾静音并做 -16 LUFS 响度统一
 * - 录完自动将卷宗陆映射增量合并写入 src/audio/staticVoiceMap.ts（保留卷宗壹/贰/叁既有条目）
 *
 * 用法：
 *   node scripts/prebake_case_ganlu.mjs              # 录制全部 54 条（跳过已存在）
 *   node scripts/prebake_case_ganlu.mjs --sample     # 仅录 4 条各角色首样供试听核验
 *   node scripts/prebake_case_ganlu.mjs --force      # 强制重录
 *   node scripts/prebake_case_ganlu.mjs --ids=a,b    # 仅重录指定 ID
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
const SAMPLE_ONLY = process.argv.includes('--sample');
const idsArg = process.argv.find((a) => a.startsWith('--ids='));
const ONLY_IDS = idsArg
  ? new Set(idsArg.slice('--ids='.length).split(',').map((s) => s.trim()).filter(Boolean))
  : null;

const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

/** 硬性锁定测试模型，严禁替换 */
const PINNED_MODEL = 'gemini-3.8-flash-lite-tts';
/** 严格保持 >= 7000ms 请求间隔，避免与并行支线冲突 */
const MIN_INTERVAL_MS = 7500;

/**
 * 角色声线配置（单角色锁定单模型单音色，与低沉沙哑 Algenib 旁白及彼此明显拉开区分）
 * - narrator：Algenib（低沉沙哑评书声线，正常语速不加速）
 * - han（韩约 · 40岁左金吾卫大将军）：Achird（清亮干脆、具冲劲的壮年武将中亮音）
 * - qiu（仇士良 · 55岁左神策军护军中尉）：Puck（音调偏高、阴柔锐利的权宦男声）
 * - shu（舒元舆 · 45岁同平章事宰相）：Sadaltager（清朗儒雅、条理分明的文臣男中音）
 */
const ROLE_VOICES = {
  narrator: { voice: 'Algenib', tempo: 1.0 },
  han: { voice: 'Achird', tempo: 1.0 },
  qiu: { voice: 'Puck', tempo: 1.0 },
  shu: { voice: 'Sadaltager', tempo: 1.0 },
};

// === 24 张固定卡片语音（11 初始证词 + 1 解锁密档 + 9 改口证词 + 3 御案物证；与 src/cases/ganlu.ts 逐字一致）===
const CARD_ITEMS = [
  // 韩约 4 初始证词
  { id: 'c6_slip_h1', npcId: 'han', text: '“昨夜寒霜初降，左金吾仗院后石榴树确结晶莹甜露，下官按朝廷旧例当殿奏报祥瑞，绝无半句虚言。”' },
  { id: 'c6_slip_h2', npcId: 'han', text: '“巳时仗院帷幕后不过是按制换防的五十名金吾常备卫士，下官当时偶感风寒才额头冒汗，哪有什么埋伏死士？”' },
  { id: 'c6_slip_h3', npcId: 'han', text: '“午时仇中尉无端大呼有变、率内侍冲回大殿抢夺软舆，殿前搏杀全因神策军先拔刀砍向金吾卫引起！”' },
  { id: 'c6_slip_h4', npcId: 'han', text: '“下官一介禁军武夫，与宰相舒元舆、李训素无私交，早朝奏报甘露前从未与中书省通过半纸密信。”' },
  // 仇士良 3 初始证词 + 1 解锁密档
  { id: 'c6_slip_q1', npcId: 'qiu', text: '“卯时早朝咱家安分侍立殿侧，只听韩约报甘露、百官起哄催驾，咱家奉陛下口谕领众往视，何曾有半点专权违旨？”' },
  { id: 'c6_slip_q2', npcId: 'qiu', text: '“巳时风吹帷幕露出数百甲士，韩约面色如土汗流不止——分明是王涯、舒元舆与李训同谋叛逆，老宰相王涯都已在军中画押认罪！”' },
  { id: 'c6_slip_q3', npcId: 'qiu', text: '“午时乱兵冲上含元殿，咱家是奉陛下急旨扶乘软舆移驾宣政殿避险，再奉诏调神策军五百人出殿平叛，斩的皆是乱党！”' },
  { id: 'c6_slip_q4_secret', npcId: 'qiu', text: '“好啊，连你们也敢拿咱家当筏子！睁眼看看左神策军抄出的李训舒元舆密约草稿——不错，午时咱家未等降旨便破帷架走陛下，陛下扯着软舆高喊莫杀百官咱家也没停刀，王涯那份供状确是动刑审的，可先在禁中藏兵图谋血洗的，分明是他们！”' },
  // 舒元舆 4 初始证词
  { id: 'c6_slip_s1', npcId: 'shu', text: '“卯时韩约奏报石榴树降甘露，老夫随百官出班称贺纯属朝仪常例，事前绝未与韩约、李训串通做局！”' },
  { id: 'c6_slip_s2', npcId: 'shu', text: '“巳时李训验露回奏存疑，陛下命仇士良往视，老夫一直端坐含元殿东廊候旨，从未给左金吾仗院递过半张调兵密札。”' },
  { id: 'c6_slip_s3', npcId: 'shu', text: '“午时仇士良冲回大殿根本未得圣旨，强行劈帷架走陛下奔入宣政殿，紧闭阁门纵神策军屠戮手无寸铁的文官，我等未曾先动一兵！”' },
  { id: 'c6_slip_s4', npcId: 'shu', text: '“司空王涯年逾古稀，事变午时犹在中书省政事堂安坐饮茶，根本不知甘露之谋，所谓王涯谋反供状全系仇士良严刑逼供所造！”' },
  // 9 条改口证词
  { id: 'c6_rev_han_dew', npcId: 'han', text: '“……树枝上的确是前夜涂的蜜浆！可下官一介武夫哪懂什么祥瑞圈套？全都是舒元舆与李训写下密约、逼下官卯时当殿诈报甘露！”' },
  { id: 'c6_rev_han_armor', npcId: 'han', text: '“……花名册都在案上，下官不狡辩了！幕后确藏了三百甲士，可那是奉密计专诛跋扈宦官的！午时挥刀劈裂龙舆帷角、强行挟持天子的，分明是仇士良！”' },
  { id: 'c6_rev_qiu_armor', npcId: 'qiu', text: '“……殿前刀光剑影，咱家哪来得及等中书省拟旨？劈开软舆殿帷带陛下奔宣政殿全为急救圣躬！若非韩约擅自藏兵、舒元舆等文臣殿上推波助澜，何至于此？”' },
  { id: 'c6_rev_shu_dew', npcId: 'shu', text: '“……那枚私印确是老夫所钤！李训与老夫确曾合谋借甘露诱杀诸中尉，可那是因为仇士良把持神策军欺凌君父太甚，朝臣忍无可忍！”' },
  { id: 'c6_rev_shu_han1', npcId: 'shu', text: '“……韩约既已供出涂蜜，老夫亦不隐瞒。前夜确由老夫与李训共拟密札调金吾卫伏甲，早朝率百官称贺也是为了稳住仇士良叫他往仗院去！”' },
  { id: 'c6_rev_han_dew4', npcId: 'han', text: '“……下官前夜确曾秘入中书省见过李训与舒元舆，三方对印画押约好以甘露为号，只没算到天降朔风吹开帷幕，坏了一盘棋！”' },
  { id: 'c6_rev_qiu_confession', npcId: 'qiu', text: '“……茶盏与值守簿都在这儿，咱家认了！捉王涯时那老儿确实还在中书省喝茶，军狱里不用些刑杖他哪肯画押？事急从权，宁可错杀哪敢放过同党！”' },
  { id: 'c6_rev_shu_q4', npcId: 'shu', text: '“……密约草稿既落他手，老夫认一半！李训见事败确曾高呼金吾卫上殿护驾、先动了刀兵，可仇士良劫走陛下后却放纵神策军大杀手无寸铁的百官千余人，连老宰相王涯也不放过！”' },
  { id: 'c6_rev_qiu_q4', npcId: 'qiu', text: '“……咱家一时气极说漏了嘴又如何？陛下在软舆上确喊过莫杀百官，可神策军五百精兵只认北司中尉虎符——今日大明宫里究竟谁说了算，史官心里还没数吗？”' },
  // 3 件御案物证（旁白）
  { id: 'c6_ev_dew', npcId: 'narrator', text: '仗院石榴树蜜浆与密约残笺。勘验左金吾仗院后石榴树枝，所谓甘露实为前夜人工涂抹的麦芽糖蜜浆；树下墙缝另搜出半纸烧焦的密约残笺，明载卯时诈报、仗院伏甲三百，落款清晰盖有韩约与舒元舆二人私印。' },
  { id: 'c6_ev_armor', npcId: 'narrator', text: '仗院私甲名册与劈裂软舆帷角。左金吾仗院被风吹开的帷幕后查获三百名临时募入私甲的花名册与开刃横刀，绝非五十名常备轮值卫士；含元殿后廊另拾得一块被利刃劈裂的御用软舆紫绸帷角，边缘留有天子慌乱抓扯断指血痕，证实午时乃强行破帷挟驾。' },
  { id: 'c6_ev_confession', npcId: 'narrator', text: '左神策军血渍供状与政事堂茶盏。左神策军呈报的王涯谋反供状纸面溅满刑杖血点，字迹扭曲颤抖，末尾系遭人强按血指印；而中书省政事堂同时起获王涯事变时仍在饮用的微温青瓷茶盏，值守簿明载王涯午时前从未离堂半步。' },
];

// === 30 条过场与旁白语音（9 命中 + 3 招供 + 9 常规回应 + 3 开场 + 1 剧情简介 + 5 结局）===
const CUTSCENE_ITEMS = [
  // 9 条命中改口过场
  { key: 'ganlu-zhibian:rule:c6-han-dew', id: 'c6_cut_han_dew', npcId: 'han', text: '“史官连焦纸都翻出来了……石榴枝上确是前夜抹的蜜浆！可这局是舒相公与李训连夜定下、拿密约压着下官当殿诈报的！”' },
  { key: 'ganlu-zhibian:rule:c6-han-armor', id: 'c6_cut_han_armor', npcId: 'han', text: '“三百甲士名册既在大人手中，下官认了！可伏兵只为除阉竖清君侧——真敢拿刀劈破御用软舆帷角、公然劫持圣驾的，是仇士良！”' },
  { key: 'ganlu-zhibian:rule:c6-qiu-armor', id: 'c6_cut_qiu_armor', npcId: 'qiu', text: '“好一块紫绸帷角！当时金吾卫杀上含元殿，咱家岂能干等圣旨？破帷带走陛下是危急保驾，闹出大乱全怪韩约私藏甲士、舒元舆殿前呼应！”' },
  { key: 'ganlu-zhibian:rule:c6-shu-dew', id: 'c6_cut_shu_dew', npcId: 'shu', text: '“私印既难抵赖，老夫认了！借甘露诱诛诸中尉确有老夫一份——可若非仇士良拥兵北司、令天子动辄受制家奴，宰相何苦行此险策？”' },
  { key: 'ganlu-zhibian:rule:c6-shu-han1', id: 'c6_cut_shu_han1', npcId: 'shu', text: '“韩约这懦夫倒吐得快……前夜那道调甲密札确有老夫手笔，卯时随班称贺也只为麻痹仇士良，诱他步入仗院！”' },
  { key: 'ganlu-zhibian:rule:c6-han-dew4', id: 'c6_cut_han_dew4', npcId: 'han', text: '“印泥未干，下官无话可抵。前夜确是李训、舒元舆与下官三人密议画押，谁料想一阵寒风掀翻幕布，全盘皆输！”' },
  { key: 'ganlu-zhibian:rule:c6-qiu-confession', id: 'c6_cut_qiu_confession', npcId: 'qiu', text: '“政事堂的凉茶倒叫史官捡着了！不错，神策军拖他走时那老相还在喝茶，供状确是动刑审出来的——满朝文官勾连一体，不严刑哪来的铁案？”' },
  { key: 'ganlu-zhibian:rule:c6-shu-q4', id: 'c6_cut_shu_q4', npcId: 'shu', text: '“密约草稿原是真物，李训事急也确唤了金吾卫上殿！可金吾卫只杀内侍，他仇士良挟走陛下后却纵兵屠尽南衙百官、酷刑屈打王涯，这笔血债休想抹平！”' },
  { key: 'ganlu-zhibian:rule:c6-qiu-q4', id: 'c6_cut_qiu_q4', npcId: 'qiu', text: '“史官拿咱家的话来堵咱家的嘴？不错，陛下扯着软舆喊停咱家也没收刀！神策军只认中尉虎符，这大明宫的规矩，今夜起由北司来定！”' },
  // 3 条招供
  { key: 'ganlu-zhibian:confess:han', id: 'c6_cut_confess_han', npcId: 'han', text: '“下官招了！石榴树上哪有什么甘露，是前夜抹的蜜浆！李训与舒元舆亲手盖了密约，命下官在仗院幕后埋伏三百甲士诱杀仇士良——偏偏天不佑我，一阵朔风吹翻帷幕，下官一时胆寒流汗坏了大事！”' },
  { key: 'ganlu-zhibian:confess:qiu', id: 'c6_cut_confess_qiu', npcId: 'qiu', text: '“史官非要撕破脸皮，咱家也不装了！午时咱家确实不等圣旨便劈开殿帷挟走陛下，神策军五百人杀红了眼连天子喊停都拦不住！王涯老迈糊涂原不知情，可不让他画押认下谋反，天下人岂不都要问咱家为何屠尽公卿？”' },
  { key: 'ganlu-zhibian:confess:shu', id: 'c6_cut_confess_shu', npcId: 'shu', text: '“罢了，事已至此何必再讳！甘露设局老夫确与李训、韩约同谋并亲盖密约，只为替陛下剪除跋扈阉竖！可我们谋的只是仇士良一伙，绝非弑君；真正劫持天子、严刑屈打不知情的王涯老相、血洗满朝文武的，正是仇士良！”' },
  // 9 条常规回应（miss / locked / repeat）
  { key: 'ganlu-zhibian:miss:han', id: 'c6_cut_miss_han', npcId: 'han', text: '“史官大人莫要牵强附会，这两桩事风马牛不相及，下官值守仗院一向循规蹈矩。”' },
  { key: 'ganlu-zhibian:miss:qiu', id: 'c6_cut_miss_qiu', npcId: 'qiu', text: '“哈哈，史官大人怕是熬夜看花眼了，这两件东西搭不上半点干系，别拿来糊弄咱家。”' },
  { key: 'ganlu-zhibian:miss:shu', id: 'c6_cut_miss_shu', npcId: 'shu', text: '“这两处并无抵牾，起居舍人还是把心思花在查清北司劫驾屠戮的铁证上吧。”' },
  { key: 'ganlu-zhibian:locked:han', id: 'c6_cut_locked_han', npcId: 'han', text: '“无凭无据的猜忌，下官无可奉告！”' },
  { key: 'ganlu-zhibian:locked:qiu', id: 'c6_cut_locked_qiu', npcId: 'qiu', text: '“大明宫外五百神策军还握着刀呢，史官拿不出铁证，咱家半个字也不会多说。”' },
  { key: 'ganlu-zhibian:locked:shu', id: 'c6_cut_locked_shu', npcId: 'shu', text: '“事关朝廷体统，无实据前老夫恕难奉告。”' },
  { key: 'ganlu-zhibian:repeat:han', id: 'c6_cut_repeat_han', npcId: 'han', text: '“此事方才下官已经交代得一清二楚，大人何必反复盘问？”' },
  { key: 'ganlu-zhibian:repeat:qiu', id: 'c6_cut_repeat_qiu', npcId: 'qiu', text: '“方才咱家已经把话说透了，史官莫要在此白白烧干烛火。”' },
  { key: 'ganlu-zhibian:repeat:shu', id: 'c6_cut_repeat_shu', npcId: 'shu', text: '“说过的话老夫不再赘言，起居舍人请查别的破绽吧。”' },
  // 3 条开场动画旁白
  { key: 'ganlu-zhibian:opening:0', id: 'c6_nar_open_0', npcId: 'narrator', text: '唐大和九年冬，朔风卷雪锁住大明宫。含元殿早朝，左金吾卫大将军韩约忽报左金吾仗院石榴树夜降甘露。' },
  { key: 'ganlu-zhibian:opening:1', id: 'c6_nar_open_1', npcId: 'narrator', text: '左神策中尉仇士良奉旨往验，一阵冷风骤然掀开帷幕，幕后明晃晃全是执兵甲士，韩约面如土色，汗流浃背。' },
  { key: 'ganlu-zhibian:opening:2', id: 'c6_nar_open_2', npcId: 'narrator', text: '仇士良破帷劫持天子奔入宣政殿，纵神策军血洗朝堂。满地朱紫印绶背后，究竟谁在谋逆，谁在弑君？' },
  // 1 条剧情背景简述旁白
  { key: 'ganlu-zhibian:briefing', id: 'c6_nar_briefing', npcId: 'narrator', text: '唐大和九年十一月廿一日，大明宫含元殿早朝，左金吾卫大将军韩约忽报石榴树夜降甘露，诱左神策中尉仇士良往视。不料朔风吹开仗院帷幕露出伏兵，韩约色变汗流露馅，仇士良急劫唐文宗入宣政殿，调神策军血洗百官千余人。今夜你将以起居舍人史馆直笔之身，当堂对勘三方口供，决定这一日如何载入《大和实录》。' },
  // 5 条结局旁白
  { key: 'ganlu-zhibian:ending:truth', id: 'c6_nar_end_truth', npcId: 'narrator', text: '甘露真卷，直笔破北司谎言。你在《大和实录》密稿中一字不讳：录明李训、舒元舆与韩约涂蜜伏甲诛宦而因风露馅，更直书仇士良破帷挟持唐文宗、无视天子高呼莫杀百官而血洗朝堂，并以政事堂未凉茶盏洗雪老宰相王涯屈招之冤。虽官本不敢刊行，你却将这份铁卷密藏史馆石室，留待青史昭雪。' },
  { key: 'ganlu-zhibian:ending:curved', id: 'c6_nar_end_curved', npcId: 'narrator', text: '护驾平叛，北司口径成正史。你明明已握有蜜浆残笺、劈裂的龙舆紫绸帷角与政事堂未凉茶盏，落笔时却仍屈服于宫门外神策军的铁蹄，照仇士良的口径写下宰相谋逆、中尉护驾平叛。次日朱印落下，北司欢欣称善，唐文宗独坐宣政殿望雪垂泪。纸上最合权势心意的那份实录，往往沾着最深的冤血。' },
  { key: 'ganlu-zhibian:ending:scapegoat', id: 'c6_nar_end_scapegoat', npcId: 'narrator', text: '斩尾止血，满朝噤若寒蝉。你的卷宗将一场惊动天下的君臣诛宦之变，尽数定性为左金吾卫大将军韩约一人擅藏私甲、妄造祥瑞生变。独柳树下韩约伏诛，舒元舆的密约被悄然抽毁，仇士良破帷劫驾与酷刑屈打王涯的血债也被轻轻抹去。最先被推上断头台的，永远是那个流了汗的执刀人。' },
  { key: 'ganlu-zhibian:ending:sealed', id: 'c6_nar_end_sealed', npcId: 'narrator', text: '烛尽阁冷，甘露血案锁尘灰。十支烛火燃尽，你未能撬开三方口供的决定性闭环，只得将含元殿风波大半记为存疑待考。卷宗捆上麻绳锁入史馆冷柜，次日独柳树下白刃起落，老宰相与千余朝臣的冤情一并沉入了长安寒冬。' },
  { key: 'ganlu-zhibian:ending:partial', id: 'c6_nar_end_partial', npcId: 'narrator', text: '揭开半幕，血案犹留暗影。你戳破了部分谎言，让甘露设局或神策军酷刑的真相露出一角，却仍让关键一环从指缝间滑脱。这份半真半假的勘录既未能洗雪全部冤屈，也未能彻底钉死劫驾专权之罪，只在朝野私语间留下几分叹息。' },
];

const ALL_JOBS = [
  ...CARD_ITEMS.map((x) => ({ ...x, kind: 'card' })),
  ...CUTSCENE_ITEMS.map((x) => ({ ...x, kind: 'cutscene' })),
];

const SAMPLE_IDS = new Set(['c6_nar_open_0', 'c6_slip_h1', 'c6_slip_q1', 'c6_slip_s1']);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-c6-lite-tts-'));
let lastReqTs = 0;

async function fetchPcmChunk(voice, pureChineseText) {
  const waitMs = Math.max(0, lastReqTs + MIN_INTERVAL_MS - Date.now());
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  lastReqTs = Date.now();

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${PINNED_MODEL}:generateContent?key=${API_KEY}`,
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
    const txt = (await resp.text()).slice(0, 200);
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

function encodeRawBuffersToMp3(chunks, jobId, mp3Path, tempo = 1.0) {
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

  const tempoFilter = tempo && Math.abs(tempo - 1.0) > 0.01 ? `atempo=${tempo.toFixed(2)},` : '';
  const afChain = `silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,${tempoFilter}loudnorm=I=-16:TP=-1.5:LRA=9`;

  if (wavPaths.length === 1) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wavPaths[0], '-af', afChain, '-ar', '24000', '-ac', '1', '-b:a', '48k', mp3Path]);
  } else {
    const listFile = path.join(tmpDir, `${jobId}_concat.txt`);
    fs.writeFileSync(listFile, wavPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-af', afChain, '-ar', '24000', '-ac', '1', '-b:a', '48k', mp3Path]);
    fs.unlinkSync(listFile);
  }
  for (const p of wavPaths) {
    try { fs.unlinkSync(p); } catch {}
  }
}

async function synthesizeOne(job) {
  const mp3Path = path.join(OUT_DIR, `${job.id}.mp3`);
  if (!FORCE && fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 2500) {
    const dur = parseFloat(
      execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path]).toString().trim()
    ) || 0;
    return { skipped: true, size: fs.statSync(mp3Path).size, dur };
  }
  const role = ROLE_VOICES[job.npcId] || ROLE_VOICES.narrator;
  const spoken = extractSpokenText(job.text);
  const maxPerChar = job.npcId === 'narrator' ? 0.65 : 0.55;
  const maxAllowedDur = Math.max(14, spoken.length * maxPerChar);

  let lastErr = '';
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      let chunks = null;
      if (attempt <= 3) {
        const r = await fetchPcmChunk(role.voice, spoken);
        if (r?.err) {
          lastErr = `${PINNED_MODEL} ${r.err}`;
          if (r.status === 429) {
            const backoff = Math.min(25000 * attempt, 120000);
            console.warn(`  [429] ${job.id} backoff ${(backoff / 1000).toFixed(0)}s`);
            await new Promise((res) => setTimeout(res, backoff));
          } else {
            await new Promise((res) => setTimeout(res, 4000 * attempt));
          }
          continue;
        }
        chunks = [r];
      } else {
        // 第 4-6 次按句拆分后在同一锁定模型+同一音色下逐句录完拼接
        const parts = splitLongSentences(spoken);
        const collected = [];
        let partFailed = false;
        for (const seg of parts) {
          const r = await fetchPcmChunk(role.voice, seg);
          if (r?.err) {
            lastErr = `${PINNED_MODEL} split(${seg.slice(0, 8)}): ${r.err}`;
            partFailed = true;
            if (r.status === 429) await new Promise((res) => setTimeout(res, 30000));
            break;
          }
          collected.push(r);
        }
        if (partFailed) continue;
        chunks = collected;
      }

      encodeRawBuffersToMp3(chunks, `${job.id}_a${attempt}`, mp3Path, role.tempo);
      const size = fs.statSync(mp3Path).size;
      const dur = parseFloat(
        execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path]).toString().trim()
      ) || 0;
      if (size < 2000 || dur < 0.8 || dur > maxAllowedDur) {
        try { fs.unlinkSync(mp3Path); } catch {}
        lastErr = `${PINNED_MODEL} abnormal duration ${dur.toFixed(1)}s (max ${maxAllowedDur.toFixed(1)}s, size=${size})`;
        continue;
      }
      return { skipped: false, size, dur, model: PINNED_MODEL, voice: role.voice };
    } catch (e) {
      lastErr = e?.message || String(e);
      await new Promise((r) => setTimeout(r, 4000 * attempt));
    }
  }
  throw new Error(`录制失败 ${job.id}: ${lastErr}`);
}

function mergeStaticVoiceMap() {
  const mapPath = path.join(ROOT, 'src', 'audio', 'staticVoiceMap.ts');
  const raw = fs.readFileSync(mapPath, 'utf8');
  const m1 = raw.match(/export const STATIC_VOICE_MAP: Record<string, string> = (\{[\s\S]*?\});/);
  const m2 = raw.match(/export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = (\{[\s\S]*?\});/);
  if (!m1 || !m2) throw new Error('无法解析现有 staticVoiceMap.ts');
  const cardMap = JSON.parse(m1[1]);
  const cutsceneMap = JSON.parse(m2[1]);

  // 清除旧的 c6_ 条目后再写入最新映射，确保幂等
  for (const k of Object.keys(cardMap)) {
    if (String(cardMap[k]).includes('/c6_')) delete cardMap[k];
  }
  for (const k of Object.keys(cutsceneMap)) {
    if (k.startsWith('ganlu-zhibian:')) delete cutsceneMap[k];
  }

  for (const it of CARD_ITEMS) {
    const key = `${it.npcId}:${extractSpokenText(it.text).slice(0, 220)}`;
    cardMap[key] = `/audio/voice/${it.id}.mp3`;
  }
  for (const it of CUTSCENE_ITEMS) {
    cutsceneMap[it.key] = `/audio/voice/${it.id}.mp3`;
  }

  const tsContent = `/**
 * 由 scripts/prebake_voices.mjs 与 scripts/prebake_case_ganlu.mjs 离线预录的影视级语音映射
 * - STATIC_VOICE_MAP：固定卡片（初始证词 / 解锁密档 / 改口证词 / 御案物证）
 * - STATIC_CUTSCENE_VOICE_MAP：固定对质过场 / 开场动画 / 剧情简介 / 结局旁白语音
 * - 卷宗陆《甘露之变》（54 条 c6_*）全量由 gemini-3.8-flash-lite-tts 单模型锁定录制
 * - 后续自拟卷宗不在映射表内，默认静默不配音
 */
export const STATIC_VOICE_MAP: Record<string, string> = ${JSON.stringify(cardMap, null, 2)};

export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = ${JSON.stringify(cutsceneMap, null, 2)};
`;
  fs.writeFileSync(mapPath, tsContent);
  console.log(`Merged staticVoiceMap.ts -> Cards=${Object.keys(cardMap).length}, Cutscenes=${Object.keys(cutsceneMap).length}`);
}

const targetJobs = ALL_JOBS.filter((j) => {
  if (ONLY_IDS) return ONLY_IDS.has(j.id);
  if (SAMPLE_ONLY) return SAMPLE_IDS.has(j.id);
  return true;
});

let completed = 0;
let newlyBaked = 0;
let totalBytes = 0;

try {
  for (const job of targetJobs) {
    const t0 = Date.now();
    const res = await synthesizeOne(job);
    completed += 1;
    totalBytes += res.size;
    if (!res.skipped) newlyBaked += 1;
    console.log(
      `[${completed}/${targetJobs.length}] ${job.id}.mp3 (${(res.size / 1024).toFixed(1)}KB, ${(res.dur || 0).toFixed(1)}s) ${
        res.skipped ? 'SKIP' : `OK via ${res.model}/${res.voice} in ${Date.now() - t0}ms`
      }`
    );
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (!SAMPLE_ONLY && !ONLY_IDS) {
  mergeStaticVoiceMap();
}
console.log(`DONE! Target=${targetJobs.length}, NewlyBaked=${newlyBaked}, Total=${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
