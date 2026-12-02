/**
 * 使用 Google Gemini TTS 离线录制双卷宗（《烛影斧声》+《十五贯》）全部固定预录语音：
 * - 48 张固定卡片语音（初始证词 / 解锁密档 / 改口证词 / 御案物证）-> STATIC_VOICE_MAP
 * - 42 条固定对质过场语音（9 命中改口 + 3 招供 + 3 搪塞 + 3 闭口 + 3 重复，每卷 21 条）-> STATIC_CUTSCENE_VOICE_MAP
 * 关键保障：每个角色严格锁定单一模型 + 单一音色（绝不跨模型轮换），杜绝同角色音色漂移。
 * 全部输出 24kHz 单声道 48kbps MP3，自动裁切首尾静音并做 -16 LUFS 响度统一。
 * 用法：node scripts/prebake_voices.mjs [--force] [--roles=narrator,lou,su,zhu]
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
const rolesArg = process.argv.find((a) => a.startsWith('--roles='));
const ONLY_ROLES = rolesArg
  ? new Set(rolesArg.slice('--roles='.length).split(',').map((s) => s.trim()).filter(Boolean))
  : null;
const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (!API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

/** 10 位角色与旁白的专属声线、锁定单模型与导演级古风表演指令（全员锁定 gemini-3.1-flash-tts-preview，单角色严禁混用多模型，且全部角色声线均与低沉沙哑的 Algenib 旁白大幅拉开区分度） */
const ROLE_ACTING = {
  jia: {
    voice: 'Zubenelgenubi',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a crisp, cool, sharp-tongued 35-year-old Northern Song court strategist man speaking natural Mandarin Chinese with a clear mid-high tenor voice (never deep bass or gravelly)',
    short: 'a crisp cool mid-high tenor Chinese court strategist man',
  },
  wang: {
    voice: 'Puck',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a slightly higher-pitched, nervous, obsequious, cautious older male Chinese palace eunuch speaking natural Mandarin Chinese (strictly male voice, never female, never deep bass)',
    short: 'a higher-pitched nervous cautious older male Chinese palace eunuch',
  },
  shen: {
    voice: 'Achird',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a bright, firm, energetic 28-year-old Northern Song imperial guard officer man speaking natural Mandarin Chinese with a clear crisp youthful tenor voice (never deep or raspy)',
    short: 'a bright firm youthful Chinese imperial guard officer man',
  },
  lou: {
    voice: 'Sadachbia',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a sly, glib, raspy, fast-talking, shifty 35-year-old Ming-dynasty street gambler rogue man',
    short: 'a sly raspy Ming-dynasty street gambler rogue man',
  },
  su: {
    voice: 'Leda',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a youthful, delicate, sorrowful, restrained yet resilient 23-year-old Jiangnan young woman',
    short: 'a delicate sorrowful 23-year-old Jiangnan young woman',
  },
  zhu: {
    voice: 'Iapetus',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a clear, brisk, forthright 38-year-old Ming-dynasty county yamen constable man speaking natural Mandarin Chinese with a clean resonant mid-range voice (never deep bass or gravelly)',
    short: 'a clear brisk forthright mid-range Chinese county constable man',
  },
  li: {
    voice: 'Orus',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'an ambitious, boastful, slightly sharp-toned, defensively anxious 42-year-old Ming-dynasty minor court official man',
    short: 'an ambitious sharp-toned Ming-dynasty minor official man',
  },
  cui: {
    voice: 'Puck',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a high-pitched, silky, sharp-toned, cunning 56-year-old Ming-dynasty senior palace eunuch speaking natural Mandarin Chinese (light crisp male tenor voice, higher pitch, strictly male, never deep bass)',
    short: 'a high-pitched silky cunning male Chinese palace eunuch',
  },
  fang: {
    voice: 'Sadaltager',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a clean, smooth, refined, articulate 65-year-old Ming-dynasty scholarly elder statesman man speaking natural Mandarin Chinese with a clear mid-pitched polished academic voice (never gruff, deep bass, or gravelly)',
    short: 'a clean refined mid-pitched scholarly elder Chinese statesman man',
  },
  narrator: {
    voice: 'Algenib',
    model: 'gemini-3.1-flash-tts-preview',
    base: 'a deep, gravelly, seasoned elder Chinese classical storyteller and historian narrating a historical clue with calm gravitas, clear diction, and steady storytelling pauses',
    short: 'a deep gravelly elder Chinese classical storyteller and historian',
  },
};

const MOOD_HINTS = {
  card: 'with natural classical Chinese drama pacing and clear diction',
  narrator: 'with steady unhurried classical storyteller and historian cadence',
  hit: 'flustered, startled, defensively making excuses or sharply counter-accusing',
  confess: 'emotionally broken, trembling or sobbing, finally confessing the truth',
  miss: 'composed, mildly sarcastic or impatient, brushing off the accusation',
  locked: 'cold, terse, stubbornly refusing to cooperate',
  repeat: 'slightly irritated and dismissive',
};

// 全部 48 张固定卡片（与 src/cases/zhuying.ts & src/cases/shiwuguan.ts 逐字一致）
const CARD_ITEMS = [
  // === 卷宗壹《烛影斧声》（24 条）===
  { id: 'slip_j1', npcId: 'jia', text: '“官家（太祖）亲自召晋王入万岁殿饮酒，屏退左右也是官家的意思，王府绝无逾矩。”' },
  { id: 'slip_j2', npcId: 'jia', text: '“屏风后烛影晃动，是官家酒酣托付社稷，晋王惶恐起身推辞罢了。”' },
  { id: 'slip_j3', npcId: 'jia', text: '“亥时二刻，晋王已空手踏雪出东华门回府，从头到尾没碰过那柄柱斧。”' },
  { id: 'slip_j4', npcId: 'jia', text: '“直到子时王继恩来王府叩门，晋王才知道官家驾崩，此前一直在府中。”' },
  { id: 'slip_w1', npcId: 'wang', text: '“老奴守在风雪回廊里，只听见殿里举杯说话，按宫规不敢偷看一眼。”' },
  { id: 'slip_w2', npcId: 'wang', text: '“窗纸上有人影起身避让，接着听见柱斧戳地两声，官家说了句‘好做’。”' },
  { id: 'slip_w3', npcId: 'wang', text: '“娘娘命老奴去请皇子入宫，雪深路滑走错了岔道，老奴就直接去了晋王府。”' },
  { id: 'slip_s1', npcId: 'shen', text: '“戌时三刻卑职在东华门值守，亲眼看见晋王的仪仗被悄悄遣散了大半，只留几名亲随。”' },
  { id: 'slip_s2', npcId: 'shen', text: '“风雪大，听不清殿里说什么。只见太医急急赶来，却被一道死令拦在廊外——那道令是谁下的，卑职不敢说。”' },
  { id: 'slip_s3', npcId: 'shen', text: '“亥时二刻雪地里脚印凌乱，有个满身酒气的高大身影没往宫门走，反而折回了偏殿。”' },
  { id: 'slip_s4', npcId: 'shen', text: '“子时前东华门换防一切照旧，卑职只是按兵部的常规手令办事。”' },
  { id: 'slip_w4_secret', npcId: 'wang', mood: 'hit', text: '“王府既然把锅甩给老奴，老奴也不瞒了。这是娘娘手谕的残角——娘娘召的是皇子德芳！老奴一出殿门，就被晋王府的亲随拦在雪道上。”' },
  { id: 'rev_jia_axe', npcId: 'jia', mood: 'hit', text: '“……墨迹确是殿下扶起滑落的柱斧时沾上的，可殿下随手就交给了王继恩收着！斧子落进雪里，该问那老太监。”' },
  { id: 'rev_wang_axe', npcId: 'wang', mood: 'hit', text: '“老奴从没碰过那柄斧子！老奴从窗缝里看得清清楚楚——是殿下握着柱斧从屏风后出来的。”' },
  { id: 'rev_jia_gate', npcId: 'jia', mood: 'hit', text: '“门簿没有签押，是因为殿下不胜酒力，亥时二刻在偏殿醒酒，并没有马上出东华门。”' },
  { id: 'rev_jia_shen3', npcId: 'jia', mood: 'hit', text: '“……沈校尉看见的人影确是殿下。殿下怕官家醒来要人，就折回偏殿歇着了。”' },
  { id: 'rev_wang_edict', npcId: 'wang', mood: 'hit', text: '“不是走错路！老奴一出殿门就被晋王府的亲随拦住，硬把老奴‘请’到了晋王跟前。”' },
  { id: 'rev_shen_gate', npcId: 'shen', mood: 'hit', text: '“簿子骗不了人……提前换门钥不是兵部的令，是贾长史派人送来的私令，连拦太医也是同一道令。”' },
  { id: 'rev_jia_shen4', npcId: 'jia', mood: 'hit', text: '“……王继恩不是来王府叩门，是在偏殿阶下找到殿下的。”' },
  { id: 'rev_jia_gate4', npcId: 'jia', mood: 'hit', text: '“门簿上没有殿下出宫的记录……殿下子时确实还在宫中。”' },
  { id: 'rev_shen_wang', npcId: 'wang', mood: 'hit', text: '“老奴……确实看见晋王府的亲随抬手让太医候着，老奴不敢多嘴。”' },
  { id: 'ev_axe', npcId: 'narrator', text: '雪地柱斧印痕。万岁殿檐下的积雪里留有柱斧斧柄的压痕，斧柄上擦出晋王府专用的徽州松烟墨。' },
  { id: 'ev_gate', npcId: 'narrator', text: '东华门更漏簿。宫门值守簿明载：亥时二刻至子时初刻，东华门没有晋王出宫的签押；门钥比惯例早换了半个时辰。' },
  { id: 'ev_edict', npcId: 'narrator', text: '未盖玺印的残诏。御案上一张墨迹未干的残诏，没有盖传国玉玺，写受诏皇子名字的地方恰好被打翻的酒浸透晕开。' },

  // === 卷宗贰《十五贯》（24 条，已统一明代苏州无锡与继父女设定）===
  { id: 'c2_slip_l1', npcId: 'lou', text: '“小人傍晚路过尤家肉铺，听见尤葫芦和苏戌娟吵得不可开交，打那以后可就没再往那条巷子去过。”' },
  { id: 'c2_slip_l2', npcId: 'lou', text: '“亥时起小人一直窝在城隍庙偏殿摇骰子，半步没迈出过庙门，绝不可能去什么尤家肉铺。”' },
  { id: 'c2_slip_l3', npcId: 'lou', text: '“小人输完铜钱就在神龛下抽了支签倒头大睡，手脚干净得很，哪碰过尤家的肉刀和贯钱？”' },
  { id: 'c2_slip_l4', npcId: 'lou', text: '“子时三刻翻本的那几串铜钱，是小人早年藏在床底的私房钱，跟尤家那十五贯八竿子打不着！”' },
  { id: 'c2_slip_u1', npcId: 'su', text: '“继父酒后戏言说那十五贯是卖民女做婢女的身价银，民女当了真，吓得收拾包袱打算连夜逃去姨母家。”' },
  { id: 'c2_slip_u2', npcId: 'su', text: '“亥时出了巷口，半路天黑雨大，恰好遇上卖丝回乡的熊友兰顺路同行，此前民女与他素不相识。”' },
  { id: 'c2_slip_u3', npcId: 'su', text: '“前审老爷动了大刑，民女实在熬不过痛，只好照师爷念的供状画了押，说与熊客商合谋卷钱……”' },
  { id: 'c2_slip_z1', npcId: 'zhu', text: '“次日勘验时，尤家前门好好的连半道撬痕都没有，显然是熟人内贼作案，哪来的外贼？”' },
  { id: 'c2_slip_z2', npcId: 'zhu', text: '“在熊友兰包袱里当场搜出整整十五贯铜钱，分文不差，这不是尤家失窃的赃款还能是什么？”' },
  { id: 'c2_slip_z3', npcId: 'zhu', text: '“灶台那把缺口肉刀本就是尤家切肉用的，验过尸便收进了库房，院里泥地再无旁的脚印证物。”' },
  { id: 'c2_slip_z4', npcId: 'zhu', text: '“过于执老爷断案如神，两犯都已画押认罪，城隍庙那边根本没必要大费周章去查。”' },
  { id: 'c2_slip_u4_secret', npcId: 'su', mood: 'hit', text: '“娄阿鼠血口喷人！民女忍不了了——当夜民女慌忙出门忘了插院门栓，刚拐出巷口就听见墙根下有人咳了两声，那嗓音正是隔壁赌徒娄阿鼠！”' },
  { id: 'c2_rev_lou_lot', npcId: 'lou', mood: 'hit', text: '“……那油腻麻绳和缺口洪武通宝确是尤家的钱！可不是小人偷的——是苏戌娟雨夜出逃撞见小人，硬塞给小人的封口钱！”' },
  { id: 'c2_rev_su_lou', npcId: 'su', mood: 'hit', text: '“民女出门只带两件换洗衣裳，身无分文哪来的贯钱塞给他？原审画押全是被夹棍逼的，真偷钱杀人的必是娄阿鼠！”' },
  { id: 'c2_rev_zhu_coins', npcId: 'zhu', mood: 'hit', text: '“……熊友兰袋里的钱确实穿的是商号新麻绳，还多出三十文。当时抓得急，过于执老爷看总数都是十五贯就没细核。”' },
  { id: 'c2_rev_lou_knife', npcId: 'lou', mood: 'hit', text: '“……小人左脚草鞋底确是磨破了，半夜尿急路过尤家墙根滑了一跤，绝没进过灶房拿刀！”' },
  { id: 'c2_rev_lou_lot2', npcId: 'lou', mood: 'hit', text: '“账簿记着……小人亥时输光了确实出庙透气去了，回来求了支下下签，可手上沾的是烧香的油，不是肉油！”' },
  { id: 'c2_rev_lou_u4', npcId: 'lou', mood: 'hit', text: '“……那声咳嗽确是小人！小人听见尤家父女吵架，本想借俩酒钱，见门虚掩着也没敢进去！”' },
  { id: 'c2_rev_zhu_knife', npcId: 'zhu', mood: 'hit', text: '“……院墙泥地确有小码草鞋印和一枚香灰铜钱。可过于执老爷说既已搜出十五贯，莫节外生枝，便叫卑职别写入勘验单。”' },
  { id: 'c2_rev_zhu_lot', npcId: 'zhu', mood: 'hit', text: '“城隍庙的血油下下签和赌坊账簿铁证如山……卑职奉命压案难辞其咎，可那亥时离庙、子时拿油绳贯钱翻本的娄阿鼠才是真凶！”' },
  { id: 'c2_rev_zhu_u4', npcId: 'zhu', mood: 'hit', text: '“若苏戌娟出门忘了插门栓，前门自然不会有撬痕……先前断定必是内贼，确是过于执老爷太武断了。”' },
  { id: 'c2_ev_coins', npcId: 'narrator', text: '两串贯绳钱袋。熊友兰包袱里的十五贯穿的是客栈洁净新麻绳，附卖丝商号铅印封签，实数十五千零三十文；而尤家失窃的十五贯穿的是肉铺油腻旧麻绳，内有一枚缺口洪武通宝。' },
  { id: 'c2_ev_knife', npcId: 'narrator', text: '缺口屠刀与泥鞋印。尤家院墙泥地留有数只左脚缺底的小码草鞋印，泥缝里嵌着一枚沾满城隍庙香灰与暗红血点的铜钱，鞋码短小，绝非高大客商熊友兰所留。' },
  { id: 'c2_ev_lot', npcId: 'narrator', text: '城隍庙签筒与赌坊账簿。城隍庙神龛签筒里搜出一支沾着猪肉油渍与血点的下下签；城南赌坊账簿明载：娄阿鼠亥时已输光典当，子时三刻却突然拿出带油腻旧麻绳的贯钱翻本，其中正夹着缺口洪武通宝。' },

  // === 卷宗叁《红丸案》（24 条，明泰昌元年乾清宫）===
  { id: 'c3_slip_l1', npcId: 'li', text: '“八月十四下官只在鸿胪寺当值，从未踏足御药房半步，陛下此前服过什么汤药下官一概不知。”' },
  { id: 'c3_slip_l2', npcId: 'li', text: '“八月廿九午时，下官所献红丸乃祖传温和培元仙丹，盛于自家青瓷盒中，陛下服后顿时胸暖思食。”' },
  { id: 'c3_slip_l3', npcId: 'li', text: '“八月廿九酉时，是御医复诊称脉象平稳、陛下亲自催宣，下官才恭敬奉上第二枚红丸，绝非擅自强进！”' },
  { id: 'c3_slip_l4', npcId: 'li', text: '“九月初一五更圣驾骤崩实属天命难违，方阁老起初拟赏银币，不过是感念下官一片救驾苦心罢了。”' },
  { id: 'c3_slip_c1', npcId: 'cui', text: '“八月十四咱家只是照太医院合议的平和温补常方煎药，绝没有擅加什么寒凉虎狼之剂！”' },
  { id: 'c3_slip_c2', npcId: 'cui', text: '“八月廿九午时献红丸是外臣李可灼自己讨巧，咱家连他药盒长什么模样都没瞧见过。”' },
  { id: 'c3_slip_c3', npcId: 'cui', text: '“八月廿九酉时咱家在御药房清点陈药，既没去过偏殿丹房，也没催过任何人进第二枚红丸。”' },
  { id: 'c3_slip_f1', npcId: 'fang', text: '“内廷汤药归御药房专管，八月十四之事老夫身在外朝内阁，直到陛下驾崩后才听说用过泻药。”' },
  { id: 'c3_slip_f2', npcId: 'fang', text: '“八月廿九午时李可灼献丸，老夫虽在阁中候旨，也曾传话请陛下详察药性，切莫轻信外臣丹方。”' },
  { id: 'c3_slip_f3', npcId: 'fang', text: '“八月廿九酉时老夫早已随百官退出宫门候命，根本不知李可灼又擅自进献了第二枚红丸。”' },
  { id: 'c3_slip_f4', npcId: 'fang', text: '“九月初一圣躬骤崩，老夫痛心疾首，当即票拟罚李可灼俸禄一年以儆效尤，何曾说过要赏他银币？”' },
  { id: 'c3_slip_c4_secret', npcId: 'cui', mood: 'hit', text: '“好个李可灼，竟把脏水全泼给咱家！这是八月廿九酉时内殿传出的手谕便笺——催着再进第二丸的不是咱家一人，且内阁早在八月十六就收到过太医院弹劾大黄伤身的密禀，方阁老压着没报！”' },
  { id: 'c3_rev_cui_rx', npcId: 'cui', mood: 'hit', text: '“……八月十四确是咱家添了几钱大黄，本意是替陛下清热通腑！可那之后陛下还能临朝，真正要了陛下性命的，是李可灼八月廿九进的那两枚红丸！”' },
  { id: 'c3_rev_li_pill', npcId: 'li', mood: 'hit', text: '“……丹丸确含几味温阳朱砂猛药，并非寻常补方！可那鎏金药盒是崔文升从御药房旧库拿出来替下官换装的，他早知这药的底细！”' },
  { id: 'c3_rev_cui_li2', npcId: 'cui', mood: 'hit', text: '“……外臣粗瓷盒哪能呈到御前？咱家不过按宫规替他换了个御药房旧鎏金盒，药方可是他自己配的！”' },
  { id: 'c3_rev_li_pill3', npcId: 'li', mood: 'hit', text: '“……酉时太医确曾摇头劝阻不可再服！可崔文升从内殿出来连声催促，说陛下服了首丸觉暖、务必再进一枚巩固，下官哪敢违逆内廷？”' },
  { id: 'c3_rev_fang_edict', npcId: 'fang', mood: 'hit', text: '“……改稿墨迹确是老夫手书。当日朝局动荡，老夫原想拟赏银币以示君臣一体、安定人心，见杨御史极力反对，便立时改作了罚俸。”' },
  { id: 'c3_rev_fang_c4', npcId: 'fang', mood: 'hit', text: '“……八月十六太医院确曾递过密禀，言崔文升擅用大黄。可崔氏系后宫旧人，老夫恐掀动宫闱大狱，便把密禀压在了值房。”' },
  { id: 'c3_rev_cui_c4', npcId: 'cui', mood: 'hit', text: '“……酉时咱家确去过偏殿丹房，可咱家也是捧着内殿手谕去传话的，哪敢自己拿主意让陛下吞第二丸！”' },
  { id: 'c3_rev_fang_f3_c4', npcId: 'fang', mood: 'hit', text: '“……酉时确有内侍报称李可灼奉召再进次丸。老夫念及首丸进后陛下颇觉舒畅，便未曾入殿强行拦阻，酿成大祸。”' },
  { id: 'c3_rev_li_edict', npcId: 'li', mood: 'hit', text: '“……哪是什么感念忠心！方阁老急着给下官拟赏五十两，是想先替红丸定个‘忠爱无罪’的调子，好连带着把内阁失察一并遮过去！”' },
  { id: 'c3_ev_rx', npcId: 'narrator', text: '御药房脉案残页。八月十四日脉案明载：明光宗本属脾胃虚寒，掌御药房太监崔文升未经太医院合议，擅投寒凉峻泻的大黄之剂，致帝一昼夜泄泻三四十次、元气大溃。' },
  { id: 'c3_ev_pill', npcId: 'narrator', text: '鎏金红丸残盒与药渣。盒底残留未净的朱砂、铅粉与燥热催阳药末，绝非温和补药；盒侧压印御药房旧库暗戳，且太医院记录酉时曾当面劝阻不可再服第二丸。' },
  { id: 'c3_ev_edict', npcId: 'narrator', text: '内阁票拟银币改稿。九月初一内阁票拟原稿清晰留有朱笔涂改痕迹：首辅方从哲原拟赏李可灼白银五十两、彩币二表里，遭御史杨涟当庭怒斥后方匆匆涂改为罚俸一年。' },
];

// 全部 42 条固定对质过场语音（按规则/招供/搪塞/闭口/重复固定预录，零运行延迟，不随 AI 文本波动）
const CUTSCENE_ITEMS = [
  // === 卷宗壹：9 命中 + 3 招供 + 9 常规回应 ===
  { key: 'zhuying-fusheng:rule:c-jia-axe', id: 'cut_c1_jia_axe', npcId: 'jia', mood: 'hit', text: '“好细心的史官。墨是殿下扶斧时沾的，可殿下转手就交给了王继恩——斧子落雪，必是那内侍慌了手脚！”' },
  { key: 'zhuying-fusheng:rule:c-wang-axe', id: 'cut_c1_wang_axe', npcId: 'wang', mood: 'hit', text: '“血口喷人！老奴连斧柄都没摸过——是殿下自己握着柱斧出的屏风，老奴在窗缝里看得清清楚楚！”' },
  { key: 'zhuying-fusheng:rule:c-jia-gate', id: 'cut_c1_jia_gate', npcId: 'jia', mood: 'hit', text: '“拿一本门簿就想问罪？殿下那夜喝多了，在偏殿醒酒，自然没出东华门。”' },
  { key: 'zhuying-fusheng:rule:c-jia-shen3', id: 'cut_c1_jia_shen3', npcId: 'jia', mood: 'hit', text: '“那人影确是殿下。殿下担心官家夜里唤人，便折回偏殿歇下了。”' },
  { key: 'zhuying-fusheng:rule:c-wang-edict', id: 'cut_c1_wang_edict', npcId: 'wang', mood: 'hit', text: '“大人明鉴！哪是雪深迷路——贾长史的人早堵在宫道口，老奴不往晋王那儿去，当夜就得横尸雪里！”' },
  { key: 'zhuying-fusheng:rule:c-shen-gate', id: 'cut_c1_shen_gate', npcId: 'shen', mood: 'hit', text: '“大人饶命！门簿上写得明白——提前换钥、拦下太医，都是贾长史的人亥时前送来的私令！”' },
  { key: 'zhuying-fusheng:rule:c-jia-shen4', id: 'cut_c1_jia_shen4', npcId: 'jia', mood: 'hit', text: '“是我记错了——王继恩那夜是在偏殿外找到殿下的，不是去王府叩门。”' },
  { key: 'zhuying-fusheng:rule:c-jia-gate4', id: 'cut_c1_jia_gate4', npcId: 'jia', mood: 'hit', text: '“子时……殿下确实还在宫里。”' },
  { key: 'zhuying-fusheng:rule:c-shen-wang', id: 'cut_c1_shen_wang', npcId: 'wang', mood: 'hit', text: '“太医确实来过，是晋王府的亲随不让进，老奴一个奴婢哪敢拦？”' },
  { key: 'zhuying-fusheng:confess:jia', id: 'cut_c1_confess_jia', npcId: 'jia', mood: 'confess', text: '“……殿下那夜确实没出宫。玉斧是殿下亲手接过去的，东华门的钥匙，也是我奉命先换的。大人，今上已登大宝，这实录你真要照实写？”' },
  { key: 'zhuying-fusheng:confess:wang', id: 'cut_c1_confess_wang', npcId: 'wang', mood: 'confess', text: '“娘娘确实命老奴去请皇子德芳……是晋王府的人拦住了老奴，老奴不敢不从啊！”' },
  { key: 'zhuying-fusheng:confess:shen', id: 'cut_c1_confess_shen', npcId: 'shen', mood: 'confess', text: '“卑职招了！拦太医、换门钥的手令，盖的是晋王府的私印，送令的是贾长史的人！”' },
  { key: 'zhuying-fusheng:miss:jia', id: 'cut_c1_miss_jia', npcId: 'jia', mood: 'miss', text: '“这两件事风马牛不相及，史官大人莫不是把卷宗拿串了行？”' },
  { key: 'zhuying-fusheng:miss:wang', id: 'cut_c1_miss_wang', npcId: 'wang', mood: 'miss', text: '“大人息怒，这两件事实在扯不到一处，老奴真不知从何答起。”' },
  { key: 'zhuying-fusheng:miss:shen', id: 'cut_c1_miss_shen', npcId: 'shen', mood: 'miss', text: '“这两处并不冲突，卑职值守公干一向清白，大人再细勘罢。”' },
  { key: 'zhuying-fusheng:locked:jia', id: 'cut_c1_locked_jia', npcId: 'jia', mood: 'locked', text: '“没有实据，下官恕难奉告。”' },
  { key: 'zhuying-fusheng:locked:wang', id: 'cut_c1_locked_wang', npcId: 'wang', mood: 'locked', text: '“老奴什么也不敢多说，求大人莫再逼问。”' },
  { key: 'zhuying-fusheng:locked:shen', id: 'cut_c1_locked_shen', npcId: 'shen', mood: 'locked', text: '“军规在身，卑职无可奉告。”' },
  { key: 'zhuying-fusheng:repeat:jia', id: 'cut_c1_repeat_jia', npcId: 'jia', mood: 'repeat', text: '“此事方才已说得一清二楚，史官大人何必冷饭重炒？”' },
  { key: 'zhuying-fusheng:repeat:wang', id: 'cut_c1_repeat_wang', npcId: 'wang', mood: 'repeat', text: '“方才老奴已经回过大人了，莫要在此空耗烛火呀。”' },
  { key: 'zhuying-fusheng:repeat:shen', id: 'cut_c1_repeat_shen', npcId: 'shen', mood: 'repeat', text: '“说过的话卑职不再赘言，大人请换个由头问吧。”' },

  // === 卷宗贰《十五贯》：9 命中 + 3 招供 + 9 常规回应 ===
  { key: 'shiwuguan:rule:c2-lou-lot', id: 'cut_c2_lou_lot', npcId: 'lou', mood: 'hit', text: '“老爷好眼力！这油绳铜钱确是尤家的，可小人哪敢杀人？是苏姑娘逃命撞见我，硬塞给我堵嘴的！”' },
  { key: 'shiwuguan:rule:c2-su-lou', id: 'cut_c2_su_lou', npcId: 'su', mood: 'hit', text: '“老爷青天！民女逃走时身无分文，哪来的十五贯塞给那无赖？前番画押全是被打怕了，真贼就是娄阿鼠！”' },
  { key: 'shiwuguan:rule:c2-zhu-coins', id: 'cut_c2_zhu_coins', npcId: 'zhu', mood: 'hit', text: '“卑职当时只点数目恰好十五贯……没曾想熊客商这串穿的是商号新绳，还多出三十文。”' },
  { key: 'shiwuguan:rule:c2-lou-knife', id: 'cut_c2_lou_knife', npcId: 'lou', mood: 'hit', text: '“草鞋破底的人满大街都是！就算小人半夜尿急踩过尤家墙根泥地，也绝没碰过那把肉刀！”' },
  { key: 'shiwuguan:rule:c2-lou-lot2', id: 'cut_c2_lou_lot2', npcId: 'lou', mood: 'hit', text: '“好吧，亥时输光小人确实出庙吹了会儿风……回来求签手抖蹭了点香油，老爷可别冤枉好人！”' },
  { key: 'shiwuguan:rule:c2-lou-u4', id: 'cut_c2_lou_u4', npcId: 'lou', mood: 'hit', text: '“哎哟，那丫头耳朵倒尖！小人当时确在墙根下咳了一声，瞧见门没插栓也只是想讨杯残酒啊！”' },
  { key: 'shiwuguan:rule:c2-zhu-knife', id: 'cut_c2_zhu_knife', npcId: 'zhu', mood: 'hit', text: '“卑职勘验时确见过那小码泥鞋印……是过于执老爷说既已人赃并获，多写反倒惹麻烦。”' },
  { key: 'shiwuguan:rule:c2-zhu-lot', id: 'cut_c2_zhu_lot', npcId: 'zhu', mood: 'hit', text: '“大人明鉴！这血油下下签与赌坊账簿都指向娄阿鼠，卑职压案有罪，可真正杀尤葫芦的是这无赖！”' },
  { key: 'shiwuguan:rule:c2-zhu-u4', id: 'cut_c2_zhu_u4', npcId: 'zhu', mood: 'hit', text: '“出门忘了插栓……那门锁没撬痕确也说得通，先前断定必是内贼，是衙门草率了。”' },
  { key: 'shiwuguan:confess:lou', id: 'cut_c2_confess_lou', npcId: 'lou', mood: 'confess', text: '“老爷饶命！小人招了——亥时输光了红眼，见尤家前门虚掩便摸进去偷钱，被尤葫芦撞破才抓起灶台肉刀……那油腻旧麻绳和缺口洪武通宝，都是小人从尤家抢出来的！”' },
  { key: 'shiwuguan:confess:su', id: 'cut_c2_confess_su', npcId: 'su', mood: 'confess', text: '“青天大老爷明鉴！民女与熊客商素昧平生，实是怕被继父卖作婢女才连夜奔姨母家，出门急忘了插栓，真凶绝不是民女二人啊！”' },
  { key: 'shiwuguan:confess:zhu', id: 'cut_c2_confess_zhu', npcId: 'zhu', mood: 'confess', text: '“卑职甘愿领罪！熊友兰那十五贯穿的是商号新绳，灶房泥地确有小码缺底草鞋印……是过于执老爷嫌翻案丢乌纱，勒令卑职把草鞋印和城隍庙的查访全压下来！”' },
  { key: 'shiwuguan:miss:lou', id: 'cut_c2_miss_lou', npcId: 'lou', mood: 'miss', text: '“哎哟老爷，这两桩事驴唇不对马嘴，可别平白冤枉小人哪！”' },
  { key: 'shiwuguan:miss:su', id: 'cut_c2_miss_su', npcId: 'su', mood: 'miss', text: '“大人，这两件事并无矛盾，民女实在不知如何辩解。”' },
  { key: 'shiwuguan:miss:zhu', id: 'cut_c2_miss_zhu', npcId: 'zhu', mood: 'miss', text: '“推官大人，这两处证物搭不上界，旧卷并无疏漏。”' },
  { key: 'shiwuguan:locked:lou', id: 'cut_c2_locked_lou', npcId: 'lou', mood: 'locked', text: '“没凭没据的，小人一个字也不认！”' },
  { key: 'shiwuguan:locked:su', id: 'cut_c2_locked_su', npcId: 'su', mood: 'locked', text: '“民女熬不住大刑了，求老爷莫再问了……”' },
  { key: 'shiwuguan:locked:zhu', id: 'cut_c2_locked_zhu', npcId: 'zhu', mood: 'locked', text: '“此案早经原县定谳，卑职不便多言。”' },
  { key: 'shiwuguan:repeat:lou', id: 'cut_c2_repeat_lou', npcId: 'lou', mood: 'repeat', text: '“这话方才小人不是都答过了嘛，老爷莫要反复拿话套小人！”' },
  { key: 'shiwuguan:repeat:su', id: 'cut_c2_repeat_su', npcId: 'su', mood: 'repeat', text: '“民女方才已经如实禀报过大人了，实无虚言。”' },
  { key: 'shiwuguan:repeat:zhu', id: 'cut_c2_repeat_zhu', npcId: 'zhu', mood: 'repeat', text: '“此事方才已经回禀清楚，大人请查别的疑点吧。”' },

  // === 卷宗叁《红丸案》：9 命中 + 3 招供 + 9 常规回应 ===
  { key: 'hongwan:rule:c3-cui-rx', id: 'cut_c3_cui_rx', npcId: 'cui', mood: 'hit', text: '“御史好尖的眼！八月十四确是咱家添了几钱大黄清热，可那之后陛下还能召见大臣——真要了圣躬性命的，是李可灼那两枚来路不明的红丸！”' },
  { key: 'hongwan:rule:c3-li-pill', id: 'cut_c3_li_pill', npcId: 'li', mood: 'hit', text: '“药渣骗不了人……红丸确是含朱砂的猛药！可那鎏金药盒是崔公公亲手从御药房旧库换的，他明知药性霸道却一言不发，如今倒来咬下官！”' },
  { key: 'hongwan:rule:c3-cui-li2', id: 'cut_c3_cui_li2', npcId: 'cui', mood: 'hit', text: '“外臣拿个粗瓷盒进乾清宫像什么体统？咱家不过顺手换了个御药房旧盒，至于里头是什么猛药，该问献丸的人！”' },
  { key: 'hongwan:rule:c3-li-pill3', id: 'cut_c3_li_pill3', npcId: 'li', mood: 'hit', text: '“御史明鉴！太医酉时确实拦过下官——可崔文升出来连声催促说内殿等着第二丸，下官一个从六品小官哪敢抗旨不从！”' },
  { key: 'hongwan:rule:c3-fang-edict', id: 'cut_c3_fang_edict', npcId: 'fang', mood: 'hit', text: '“改稿既在御史手中，老夫也不讳言。大行皇帝骤崩、中外惶然，老夫原拟赏银不过想稳住朝局，见杨给事中力争，立时便改了罚俸。”' },
  { key: 'hongwan:rule:c3-fang-c4', id: 'cut_c3_fang_c4', npcId: 'fang', mood: 'hit', text: '“那太监竟留着内殿便笺……八月十六太医院确曾密禀大黄伤身，老夫怕牵扯郑贵妃旧部激起党争，一时姑息压了下来！”' },
  { key: 'hongwan:rule:c3-cui-c4', id: 'cut_c3_cui_c4', npcId: 'cui', mood: 'hit', text: '“便笺上的朱印御史也看见了！咱家酉时确去偏殿传了话，可那是内殿催要的，咱家一个奴婢哪敢抗命？”' },
  { key: 'hongwan:rule:c3-fang-f3-c4', id: 'cut_c3_fang_f3_c4', npcId: 'fang', mood: 'hit', text: '“老夫当日仍在直庐候命，听闻再进次丸只道首丸既效、不便拂逆圣意，终究是老夫失职姑息了……”' },
  { key: 'hongwan:rule:c3-li-edict', id: 'cut_c3_li_edict', npcId: 'li', mood: 'hit', text: '“大人想想！陛下刚驾崩，谁会赏一个献药的小官？方阁老拟那五十两赏银，分明是想先定个‘无罪’调子，替自己和宫里脱干系！”' },
  { key: 'hongwan:confess:li', id: 'cut_c3_confess_li', npcId: 'li', mood: 'confess', text: '“下官招了！红丸不过是江湖燥热丹药，药盒也是崔公公从御药房旧库换的。酉时太医明言不可再服，可崔文升传话催逼，方阁老又不置可否，下官猪油蒙心才献了第二丸！”' },
  { key: 'hongwan:confess:cui', id: 'cut_c3_confess_cui', npcId: 'cui', mood: 'confess', text: '“咱家认了！八月十四那贴大黄确实未经太医院合议，是咱家擅自配给御前煎服的；酉时换了御药房药盒催李可灼进第二丸，也是顺着宫里主子的眼色行事！”' },
  { key: 'hongwan:confess:fang', id: 'cut_c3_confess_fang', npcId: 'fang', mood: 'confess', text: '“老夫糊涂啊……八月十六老夫便知崔文升擅用大黄却隐忍未劾；酉时亦未拦阻李可灼再进次丸；圣躬骤崩后拟票赏他银币，正是怕闹大牵连宫闱与内阁失察，想用封赏堵住天下悠悠众口！”' },
  { key: 'hongwan:miss:li', id: 'cut_c3_miss_li', npcId: 'li', mood: 'miss', text: '“御史大人明察，这两件事各归各处，下官献丸一番忠心，实在扯不上干系。”' },
  { key: 'hongwan:miss:cui', id: 'cut_c3_miss_cui', npcId: 'cui', mood: 'miss', text: '“御史莫不是拿错了档册？这两桩事风马牛不相及，咱家可接不上这茬。”' },
  { key: 'hongwan:miss:fang', id: 'cut_c3_miss_fang', npcId: 'fang', mood: 'miss', text: '“御史多虑了，这两处并无抵牾，内阁行事一向循礼守制，还请再详勘。”' },
  { key: 'hongwan:locked:li', id: 'cut_c3_locked_li', npcId: 'li', mood: 'locked', text: '“无凭无据的指控，下官恕难从命！”' },
  { key: 'hongwan:locked:cui', id: 'cut_c3_locked_cui', npcId: 'cui', mood: 'locked', text: '“宫禁重地自有规矩，御史拿不出实据，咱家半个字也不会说。”' },
  { key: 'hongwan:locked:fang', id: 'cut_c3_locked_fang', npcId: 'fang', mood: 'locked', text: '“此事关乎国体，老夫无可奉告。”' },
  { key: 'hongwan:repeat:li', id: 'cut_c3_repeat_li', npcId: 'li', mood: 'repeat', text: '“此事方才下官已回禀过御史，何必再三逼问？”' },
  { key: 'hongwan:repeat:cui', id: 'cut_c3_repeat_cui', npcId: 'cui', mood: 'repeat', text: '“方才咱家已经说透了，御史莫要在此白费烛火。”' },
  { key: 'hongwan:repeat:fang', id: 'cut_c3_repeat_fang', npcId: 'fang', mood: 'repeat', text: '“老夫方才已答得清清楚楚，御史请查别处疑点罢。”' },

  // === 三卷宗开场动画旁白（9 条，仅念每幕正文，绝不念点击继续提示）===
  { key: 'zhuying-fusheng:opening:0', id: 'nar_c1_open_0', npcId: 'narrator', text: '北宋开宝九年，十月十九夜，大雪封宫。' },
  { key: 'zhuying-fusheng:opening:1', id: 'nar_c1_open_1', npcId: 'narrator', text: '万岁殿内烛影摇晃，殿外有人听见柱斧戳雪之声。次日凌晨，太祖驾崩。' },
  { key: 'zhuying-fusheng:opening:2', id: 'nar_c1_open_2', npcId: 'narrator', text: '三份当夜证言彼此矛盾。史馆的灯，今夜由你来点。' },
  { key: 'shiwuguan:opening:0', id: 'nar_c2_open_0', npcId: 'narrator', text: '明代无锡，春雨连夜。肉铺掌柜尤葫芦携十五贯钱归家，酒后戏言已将继女苏戌娟卖作婢女，苏戌娟当夜惊逃。' },
  { key: 'shiwuguan:opening:1', id: 'nar_c2_open_1', npcId: 'narrator', text: '次日清晨，尤葫芦倒毙灶旁，十五贯不翼而飞。追捕者竟在同路客商熊友兰包袱里，搜出整整十五贯铜钱。' },
  { key: 'shiwuguan:opening:2', id: 'nar_c2_open_2', npcId: 'narrator', text: '原审知县过于执草率定谳，明日午时便要问斩。今夜由你重开旧卷，十支烛火内，辨明真凶与冤魂。' },
  { key: 'hongwan:opening:0', id: 'nar_c3_open_0', npcId: 'narrator', text: '万历四十八年秋，新君明光宗登基未满一月，深秋寒雨锁住乾清宫。' },
  { key: 'hongwan:opening:1', id: 'nar_c3_open_1', npcId: 'narrator', text: '先有御药房寒药峻泻，再有鸿胪寺丞献上两枚神秘红丸。' },
  { key: 'hongwan:opening:2', id: 'nar_c3_open_2', npcId: 'narrator', text: '九月初一五更，圣躬骤崩。一盒红丸背后，是庸医误国，还是深宫杀机？' },

  // === 三卷宗开篇剧情背景简述旁白（3 条，仅讲述背景简述，不介绍角色）===
  { key: 'zhuying-fusheng:briefing', id: 'nar_c1_briefing', npcId: 'narrator', text: '开宝九年十月十九夜，宋太祖与弟晋王万岁殿屏退左右饮酒，次日凌晨骤崩。正史只留一句留白，诸家笔记却各执一词。今夜你将以实录院执笔史官之身，查清四个关键疑点，决定《太祖实录》如何落笔。' },
  { key: 'shiwuguan:briefing', id: 'nar_c2_briefing', npcId: 'narrator', text: '明代无锡细雨夜，肉铺掌柜尤葫芦倒毙灶旁，十五贯铜钱不翼而飞。原审知县草率定谳，明日午时便要问斩。今夜你将以苏州府复勘推官之身，在行刑前最后一夜勘破三方口供矛盾，重定《十五贯》生死卷宗。' },
  { key: 'hongwan:briefing', id: 'nar_c3_briefing', npcId: 'narrator', text: '泰昌元年秋，新君明光宗登基仅二十九日，先服寒凉泻药、再吞两枚神秘红丸，九月初一五更骤崩于乾清宫，朝野震动。今夜你将以都察院奉旨核案御史之身，当堂核验三方口供，决定这一夜如何载入《明光宗实录》。' },

  // === 三卷宗结局简述旁白（15 条，仅讲述结局简述，绝不念史料对照）===
  { key: 'zhuying-fusheng:ending:truth', id: 'nar_c1_end_truth', npcId: 'narrator', text: '烛影实录，秘阁存真。你把当夜四件事一一写明：晋王未曾出宫、亲手握过柱斧，皇后原召皇子德芳，宫门与太医都被王府私令拦下。官修实录不敢用，你便把这份对勘记录封进秘阁复本。正史最终只留下帝崩于万岁殿一句，可你留下的底稿，让后世知道那道缝隙里藏着什么。' },
  { key: 'zhuying-fusheng:ending:curved', id: 'nar_c1_end_curved', npcId: 'narrator', text: '你盖印的，便是正史。真相你已查到大半，落笔时却写下了最体面的版本：兄终弟及，雪夜托孤，晋王推辞至诚。朱印落下，贾琰拱手称谢。三日后王继恩升了官，沈校尉调离京城。史书记下的，从来只是有人愿意留下的那一句。' },
  { key: 'zhuying-fusheng:ending:scapegoat', id: 'nar_c1_end_scapegoat', npcId: 'narrator', text: '内侍擅旨，一人担罪。你采信了贾琰的改口，把柱斧落雪、传召失误全算在王继恩头上。案卷合上，皇家体面得以保全。王继恩被押走前回头冷笑，那夜换东华门钥匙的手令，岂是老奴一个太监签得动的？' },
  { key: 'zhuying-fusheng:ending:sealed', id: 'nar_c1_end_sealed', npcId: 'narrator', text: '三缄其口，烛影成谜。烛火燃尽，你能写下的只有遥见烛影、闻柱斧戳雪声。多数疑点只能记为存疑，卷宗就此封存。' },
  { key: 'zhuying-fusheng:ending:partial', id: 'nar_c1_end_partial', npcId: 'narrator', text: '孤证难圆，勉强成卷。你查实了一部分真相，另一部分仍只能沿用各方说法。卷宗落印归档，朝野间对那夜的议论却没有停。' },
  { key: 'shiwuguan:ending:truth', id: 'nar_c2_end_truth', npcId: 'narrator', text: '一纸新卷，刀下留人。天明前你落印改判：熊友兰袋中贯钱确为卖丝本钱，苏戌娟系听信继父戏言惊逃、忘插门栓，真正潜入行凶的赌徒娄阿鼠当堂收押，过于执与朱捕头压案失职一并参奏。雨停云开，晨光照进苏州府大堂，错斩崔宁的悲剧，今夜被你亲手改写。' },
  { key: 'shiwuguan:ending:curved', id: 'nar_c2_end_curved', npcId: 'narrator', text: '你盖印的，成了冤案铁卷。你明明已经查出贯绳不对、泥地另有脚印，落笔时却顾忌同僚颜面与上司考评，仍照过于执的原审旧卷盖下朱印。次日午时冷雨飘摇，法场鼓响，两条无辜性命落入尘埃。几年后真凶落网，满城方知当年那纸铁案竟沾着冤血。' },
  { key: 'shiwuguan:ending:scapegoat', id: 'nar_c2_end_scapegoat', npcId: 'narrator', text: '贼喊捉贼，独留冤魂。你信了娄阿鼠反咬的那句封口钱，放了客商熊友兰，却定苏戌娟弑父卷款、赠钱灭口。卷宗合上，赌徒竟全身而退。入夜细雨里，娄阿鼠掂着沉甸甸的油绳钱袋拐进暗巷冷笑，这十五贯花得可安心了。' },
  { key: 'shiwuguan:ending:sealed', id: 'nar_c2_end_sealed', npcId: 'narrator', text: '烛尽案封，生死难料。十支烛火燃尽，你未能撬开三张嘴，只得将卷宗批作疑点未明、发回原县复核。' },
  { key: 'shiwuguan:ending:partial', id: 'nar_c2_end_partial', npcId: 'narrator', text: '救得性命，真凶漏网。你查明了一部分破绽，力争暂缓午时行刑、改判疑罪流放，总算保住了二人性命，却未能锁死真凶。' },
  { key: 'hongwan:ending:truth', id: 'nar_c3_end_truth', npcId: 'narrator', text: '红丸真卷，直笔照青史。你在《明光宗实录》中一字不讳：录明崔文升擅投大黄伤帝元气、私换药盒催进燥热红丸，亦直书首辅方从哲压案不报与拟赏遮丑之过。次日早朝，杨涟执卷痛陈，天启新君震怒，逐崔文升、戍李可灼，为大明留下一卷不容篡改的铁证。' },
  { key: 'hongwan:ending:curved', id: 'nar_c3_end_curved', npcId: 'narrator', text: '忠爱误诊，体面写进《要典》。你明明已握有脉案残页、药渣暗戳与票拟改稿，落笔时却仍顺着内阁与宫闱的口径写下臣子忠爱误诊、实属天命。纸上最体面的那份实录，往往离真相最远；历史从未消失，只是被更顺耳的词句替人藏了起来。' },
  { key: 'hongwan:ending:scapegoat', id: 'nar_c3_end_scapegoat', npcId: 'narrator', text: '斩尾保头，深宫依旧寂然。你的卷宗将一切罪责尽数推到从六品小官李可灼一人头上。午门外李可灼被发配边陲，而擅投大黄的崔文升与压案拟赏的阁老却全身而退。最容易被牺牲的永远是阶品最低的替罪羊，真相被锁死在乾清宫的深秋寒雾里。' },
  { key: 'hongwan:ending:sealed', id: 'nar_c3_end_sealed', npcId: 'narrator', text: '蜡尽卷合，红丸终成千古谜。十支烛火燃尽，你手头仍缺决定性闭环，只得将大半疑点写为存疑待考。卷宗捆上麻绳收入御史台旧柜，自此红丸案成为党争口实，百年之后仍众说纷纭。' },
  { key: 'hongwan:ending:partial', id: 'nar_c3_end_partial', npcId: 'narrator', text: '撕开一角，余毒犹在深宫。你戳破了部分谎言，让寒药与红丸的真相露出一角，却仍让关键一环从指缝间溜走。朝堂震动了一阵，终究未能彻查到底。' },
];

const ALL_JOBS = [
  ...CARD_ITEMS.map((x) => ({ ...x, kind: 'card' })),
  ...CUTSCENE_ITEMS.map((x) => ({ ...x, kind: 'cutscene' })),
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-gemini-tts-'));

/** 按模型独立节流，确保不触发限流且单角色永不切换模型 */
const MODEL_MIN_INTERVAL = {
  'gemini-3.8-flash-lite-tts': 2200,
  'gemini-3.8-flash-tts': 4000,
  'gemini-3.1-flash-tts-preview': 6600,
  'gemini-2.5-pro-preview-tts': 6800,
  'gemini-2.5-flash-preview-tts': 3800,
};
const modelQueues = new Map();
function scheduleOnModel(model, fn) {
  const prev = modelQueues.get(model) || Promise.resolve(0);
  const next = prev.then(async (lastTs) => {
    const gap = MODEL_MIN_INTERVAL[model] || 2000;
    const waitMs = Math.max(0, lastTs + gap - Date.now());
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    const ts = Date.now();
    await fn();
    return ts;
  });
  modelQueues.set(model, next.catch(() => Date.now()));
  return next;
}

async function fetchPcmChunk(model, voice, reqPrompt) {
  let result = null;
  await scheduleOnModel(model, async () => {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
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
      const txt = (await resp.text()).slice(0, 180);
      result = { err: `HTTP ${resp.status}: ${txt}`, status: resp.status };
      return;
    }
    const json = await resp.json();
    const cand = json?.candidates?.[0];
    const part = cand?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
    if (!part?.data) {
      result = { err: `empty audio (${cand?.finishReason || 'unknown'})`, finishReason: cand?.finishReason };
      return;
    }
    result = {
      raw: Buffer.from(part.data, 'base64'),
      mime: part.mimeType || 'audio/L16;codec=pcm;rate=24000',
    };
  });
  return result;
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
    // 通过魔数判断 RIFF WAV 与裸 24kHz s16le PCM，兼容 audio/l16 小写 mime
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

async function synthesizeOne(job) {
  const mp3Path = path.join(OUT_DIR, `${job.id}.mp3`);
  const roleSelected = !ONLY_ROLES || ONLY_ROLES.has(job.npcId);
  if ((!roleSelected || !FORCE) && fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 3000) {
    return { skipped: true, size: fs.statSync(mp3Path).size };
  }
  const role = ROLE_ACTING[job.npcId] || ROLE_ACTING.narrator;
  const model = role.model;
  const moodKey = job.npcId === 'narrator' ? 'narrator' : job.mood || 'card';
  const moodHint = MOOD_HINTS[moodKey] || MOOD_HINTS.card;
  const spoken = extractSpokenText(job.text);
  const fullPrompt = role.pureText ? spoken : `Speak as ${role.base}, ${moodHint}: ${spoken}`;
  const shortPrompt = role.pureText ? spoken : `Speak as ${role.short}: ${spoken}`;
  const maxPerChar = job.npcId === 'narrator' ? 0.62 : 0.48;
  const maxAllowedDur = Math.max(12, spoken.length * maxPerChar);

  let lastErr = '';
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      let chunks = null;
      if (attempt <= 3) {
        const reqPrompt = attempt <= 2 ? fullPrompt : shortPrompt;
        const r = await fetchPcmChunk(model, role.voice, reqPrompt);
        if (r?.err) {
          lastErr = `${model} ${r.err}`;
          if (r.status === 429) await new Promise((res) => setTimeout(res, 18000));
          else await new Promise((res) => setTimeout(res, 2000 * attempt));
          continue;
        }
        chunks = [r];
      } else {
        // 第 4–6 次自动按句拆分并在同一锁定模型+同一音色下逐句录制后拼接，绝不切换模型导致音色漂移
        const parts = splitLongSentences(spoken);
        const collected = [];
        let partFailed = false;
        for (const seg of parts) {
          const segPrompt = role.pureText
            ? seg
            : attempt <= 5
              ? `Speak as ${role.short}: ${seg}`
              : `Speak in Chinese: ${seg}`;
          const r = await fetchPcmChunk(model, role.voice, segPrompt);
          if (r?.err) {
            lastErr = `${model} split(${seg.slice(0, 8)}): ${r.err}`;
            partFailed = true;
            if (r.status === 429) await new Promise((res) => setTimeout(res, 18000));
            break;
          }
          collected.push(r);
        }
        if (partFailed) continue;
        chunks = collected;
      }

      encodeRawBuffersToMp3(chunks, `${job.id}_a${attempt}`, mp3Path, role.tempo || 1.0);
      const size = fs.statSync(mp3Path).size;
      const dur = parseFloat(
        execFileSync('ffprobe', [
          '-v', 'error', '-show_entries', 'format=duration',
          '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path,
        ]).toString().trim()
      ) || 0;
      if (size < 2500 || dur < 0.8 || dur > maxAllowedDur) {
        try { fs.unlinkSync(mp3Path); } catch {}
        lastErr = `${model} abnormal duration ${dur.toFixed(1)}s (max ${maxAllowedDur.toFixed(1)}s)`;
        continue;
      }
      return { skipped: false, size, dur, model, voice: role.voice };
    } catch (e) {
      lastErr = e?.message || String(e);
      await new Promise((r) => setTimeout(r, 2500 * attempt));
    }
  }
  throw new Error(`录制失败 ${job.id}: ${lastErr}`);
}

let completed = 0;
let newlyBaked = 0;
let totalBytes = 0;

// 按模型分组并发（Flash 与 Pro 各自按队列串行节流，互补等待且永不冲突）
const jobsByModel = new Map();
for (const job of ALL_JOBS) {
  const m = (ROLE_ACTING[job.npcId] || ROLE_ACTING.narrator).model;
  if (!jobsByModel.has(m)) jobsByModel.set(m, []);
  jobsByModel.get(m).push(job);
}

try {
  await Promise.all(
    Array.from(jobsByModel.values()).map(async (group) => {
      for (const job of group) {
        const t0 = Date.now();
        const res = await synthesizeOne(job);
        completed += 1;
        totalBytes += res.size;
        if (!res.skipped) newlyBaked += 1;
        console.log(
          `[${completed}/${ALL_JOBS.length}] ${job.id}.mp3 (${(res.size / 1024).toFixed(1)}KB, ${(res.dur || 0).toFixed(1)}s) ${
            res.skipped ? 'SKIP' : `OK via ${res.model}/${res.voice} in ${Date.now() - t0}ms`
          }`
        );
      }
    })
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const cardMap = {};
for (const it of CARD_ITEMS) {
  const key = `${it.npcId}:${extractSpokenText(it.text).slice(0, 220)}`;
  cardMap[key] = `/audio/voice/${it.id}.mp3`;
}

const cutsceneMap = {};
for (const it of CUTSCENE_ITEMS) {
  cutsceneMap[it.key] = `/audio/voice/${it.id}.mp3`;
}

const tsContent = `/**
 * 由 scripts/prebake_voices.mjs 通过 Google Gemini TTS 单角色锁定单模型离线预录的影视级语音映射
 * - STATIC_VOICE_MAP：双卷宗 48 张固定卡片（初始证词 / 解锁密档 / 改口证词 / 御案物证）
 * - STATIC_CUTSCENE_VOICE_MAP：双卷宗 42 条固定对质过场语音（命中改口 / 招供 / 搪塞 / 闭口 / 重复）
 * - 后续自拟卷宗不在映射表内，默认静默不配音
 */
export const STATIC_VOICE_MAP: Record<string, string> = ${JSON.stringify(cardMap, null, 2)};

export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = ${JSON.stringify(cutsceneMap, null, 2)};
`;

fs.writeFileSync(path.join(ROOT, 'src', 'audio', 'staticVoiceMap.ts'), tsContent);
console.log(
  `DONE! Cards=${Object.keys(cardMap).length}, Cutscenes=${Object.keys(cutsceneMap).length}, NewlyBaked=${newlyBaked}, Total=${(
    totalBytes /
    1024 /
    1024
  ).toFixed(2)} MB`
);
