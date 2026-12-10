/**
 * 卷宗陆：《甘露之变》
 * 时代背景：唐 · 大和九年十一月廿一日（公元 835 年冬，长安大明宫含元殿 · 左金吾仗院 · 宣政殿）
 * 权威史料依据：《旧唐书·文宗纪》《新唐书·李训传/舒元舆传/仇士良传》《资治通鉴》卷二百四十五。
 * 人物与史实严格统一：唐文宗李昂、左金吾卫大将军韩约、左神策军护军中尉仇士良、同平章事舒元舆，
 * 关联人物唐文宗李昂、宰相李训，案卷详载老宰相王涯蒙冤屈招始末。
 */
import type { CaseDefinition } from '../engine/types';

export const GANLU_CASE: CaseDefinition = {
  id: 'ganlu-zhibian',
  orderLabel: '卷宗陆',
  title: '甘露之变',
  eraLine: '唐 · 大和九年十一月廿一日 · 大明宫含元殿',
  playerRole: '起居舍人 · 史馆直笔',
  mission:
    '含元殿石榴伪露引大明宫血变，勘破朝堂口供写《大和实录》。',
  briefingSummary:
    '唐大和九年十一月廿一日，大明宫含元殿早朝，左金吾卫大将军韩约忽报石榴树夜降甘露，左神策中尉仇士良奉旨往验。不料朔风吹开仗院帷幕露出执兵甲士，韩约色变汗流；旋即天子移驾宣政殿，神策军出殿大杀百官千余人。今夜你将以起居舍人史馆直笔之身，当堂对勘三方口供，决定这一日如何载入《大和实录》。',
  starterPair: ['c6_slip_h1', 'c6_ev_dew'],
  starterHint: '先试试：选「韩约 · 卯时」和物证「仗院石榴树蜜浆与密约残笺」，再按“对质”。',
  verdictLead:
    '十支烛火将尽，宫门外尚有神策军巡夜马蹄声。请你逐条决定《大和实录》如何落笔——你可以铁笔直书诛宦谋败与劫驾冤狱，也可以顺着中尉口径写下体面的“平叛纪事”。',
  eraSetting: '唐大和九年（835年）长安大明宫含元殿',
  interrogatorRole: '起居舍人兼史馆直笔',
  caseBookTitle: '大和实录 · 甘露勘案',
  backdropKey: 'c6_cover',
  openingShots: [
    {
      artKey: 'c6_open_1',
      caption: '唐大和九年冬，朔风卷雪锁住大明宫。含元殿早朝，左金吾卫大将军韩约忽报左金吾仗院石榴树夜降甘露。',
    },
    {
      artKey: 'c6_open_2',
      caption: '左神策中尉仇士良奉旨往验，一阵冷风骤然掀开帷幕——幕后明晃晃全是执兵甲士，韩约面如土色，汗流浃背。',
    },
    {
      artKey: 'c6_open_3',
      caption: '旋即殿帷骤裂、天子疾入宣政殿，神策军出殿血洗朝堂。满地朱紫印绶背后，究竟谁在谋逆，谁在护驾？',
    },
  ],
  bgmTheme: 'tang-palace',
  weatherTheme: 'blizzard',
  difficultyTier: 4,
  category: 'yiding',
  eraYear: 835,
  historicalIntro:
    '唐文宗大和九年（835年）十一月廿一日，久受宦官掣肘的唐文宗李昂，密委宰相李训、舒元舆、凤翔节度使郑注与左金吾卫大将军韩约谋诛宦官。早朝含元殿，韩约谎报左金吾仗院石榴树降甘露，诱使左神策中尉仇士良等率众往视。行至仗院，韩约神色大变、汗流不能止，俄而风吹幕帘露出数百名埋伏甲士，仇士良惊走回殿，破帷挟持文宗入宣政殿，紧闭阁门调神策军五百人屠戮宰相与朝臣千余人。事前毫不知情的老宰相王涯在中书省饮茶被擒，严刑下被迫写下谋反伪供，自此皇权尽落宦官之手，史称“甘露之变”。',
  historicalRecords: [
    {
      id: 'zizhi-tongjian-245',
      bookTitle: '《资治通鉴》卷二百四十五',
      authorEra: '北宋 · 司马光',
      stanceLabel: '编年实录',
      excerpt:
        '约不报平安，奏称左金吾厅事后石榴夜有甘露……士良等至左仗，视之，约色变流汗不能止。俄而风吹幕起，见执兵者甚众，士良等惊走。',
      modernNote:
        '详实还原韩约诈报甘露、色变汗流、风吹幕起露伏兵，以及仇士良挟帝入宣政殿并纵神策军大杀公卿的完整经过。',
    },
    {
      id: 'jiutangshu-wenzong',
      bookTitle: '《旧唐书·文宗本纪》',
      authorEra: '后晋 · 刘昫等（官修）',
      stanceLabel: '正史纪实 · 哀叹王涯冤狱',
      excerpt:
        '神策军出殿大杀朝臣，擒宰相王涯、舒元舆、贾餗。涯年逾七十，实不知谋，拷掠不胜苦，自诬服与李训谋反，天下冤之。',
      modernNote:
        '明确点出老宰相王涯事前并不知情，乃在左神策军酷刑拷掠下屈打成招，印证“谋反供状”系权宦罗织的冤案。',
    },
    {
      id: 'xintangshu-qiushiliang',
      bookTitle: '《新唐书·仇士良传》',
      authorEra: '北宋 · 欧阳修、宋祁',
      stanceLabel: '直斥权宦劫驾专权',
      excerpt:
        '士良等破殿后帷，挟帝乘软舆疾驱入宣政殿，闭阁门，召神策兵五百斩决，公卿死者千余。自是天下事皆决于北司，天子垂拱而已。',
      modernNote:
        '直书仇士良破帷劫持天子、闭门纵兵屠戮百官之暴行，甘露之变后唐朝皇权彻底旁落北司宦官。',
    },
    {
      id: 'jiutangshu-wangya',
      bookTitle: '《旧唐书 · 王涯传》',
      authorEra: '后晋 · 刘昫等（官修）',
      stanceLabel: '冤狱本传 · 政事堂蒙难',
      excerpt:
        '涯与同列方会食中书，闻变不知所出……既为神策兵所执，士良拷掠极惨，涯不胜酷毒，遂自诬服与李训谋立郑注。',
      modernNote:
        '详载老宰相王涯事发时正在政事堂会食、毫不知情，却遭仇士良酷刑逼出诬服供状，成为全案最惨烈之冤证。',
    },
  ],
  glossary: [
    { term: '左金吾仗院', meaning: '唐代掌京城与宫禁仪仗巡警的左金吾卫官署，紧邻大明宫含元殿。' },
    { term: '神策军护军中尉', meaning: '中晚唐由宦官执掌的禁军最高统帅（分左、右两军），手握京师重兵，仇士良时任左神策中尉。' },
    { term: '含元殿与宣政殿', meaning: '唐长安大明宫外朝正殿为含元殿，中朝正殿为宣政殿，二者由御道与阁门相连。' },
    { term: '甘露祥瑞', meaning: '古人视树叶降甜露为太平祥瑞，依例须百官称贺、君臣同观。' },
    { term: '同平章事', meaning: '唐代宰相正称，舒元舆与老臣王涯事变时均任同平章事，在中书省政事堂议政。' },
    { term: '软舆', meaning: '宫中以竹木丝绸制成的轻便御轿，供皇帝在殿宇回廊间代步。' },
    { term: '北司与南衙', meaning: '唐代称宦官内廷机构为“北司”，称宰相与百官外朝衙署为“南衙”。' },
  ],
  candles: 10,
  timeSlots: [
    { label: '卯时', clock: '含元殿早朝', caption: '殿报甘露', artKey: 'c6_slot_0' },
    { label: '巳时', clock: '左金吾仗院', caption: '风起仗院', artKey: 'c6_slot_1' },
    { label: '午时', clock: '宣政殿阁门', caption: '移驾宣政', artKey: 'c6_slot_2' },
    { label: '未时', clock: '左神策军狱', caption: '神策大狱', artKey: 'c6_slot_3' },
  ],
  relatedFigures: [
    {
      id: 'rel_wenzong',
      name: '唐文宗',
      title: '大唐天子李昂',
      relationTag: '大唐天子',
      portraitKey: 'c6_rel_wenzong',
      bio: '锐意中兴却久受北司宦官掣肘。大和九年冬日早朝生变，午时被急移宣政殿，朝堂骤陷血雨腥风。',
    },
    {
      id: 'rel_lixun',
      name: '李训',
      title: '同平章事 · 新任宰相',
      relationTag: '事变遁亡',
      portraitKey: 'c6_rel_lixun',
      bio: '深得文宗信重的铁腕新相，早朝曾受命查验甘露。殿前生变后逃出大明宫，遁往终南山途中被斩。',
    },
    {
      id: 'rel_wangya',
      name: '王涯',
      title: '尚书左仆射 · 同平章事',
      relationTag: '饮茶蒙冤',
      portraitKey: 'c6_rel_wangya',
      bio: '年逾七十的老宰相，事发时正在政事堂会食饮茶，事前于甘露密谋一无所知，却遭神策军捕入军狱、酷刑逼画谋逆供状。',
    },
  ],
  npcs: [
    {
      id: 'han',
      name: '韩约',
      title: '左金吾卫大将军',
      shortDesc: '含元殿上奏报甘露的武将，风吹幕起时面如土色、汗流浃背。',
      historical: true,
      portraitKey: 'c6_npc_han',
      initialCrack: 15,
      initialGuard: 55,
      secretMotive: '深知自己按李训与舒元舆密谋涂蜜诱敌、暗藏三百私甲，事败后惧怕满门抄斩，企图把伏兵说成常例换防、把主谋全推给宰相。',
      confessText:
        '“下官招了！石榴树上哪有什么甘露，是前夜抹的蜜浆！李训与舒元舆亲手盖了密约，命下官在仗院幕后埋伏三百甲士诱杀仇士良——偏偏天不佑我，一阵朔风吹翻帷幕，下官一时胆寒流汗坏了大事！”',
      confessFactsSummary:
        '彻底崩溃招供：承认石榴树甘露系前夜涂蜜伪造，自己按李训与舒元舆签署的密约在左金吾仗院埋伏三百私甲诱杀仇士良，不料风吹帷幕露馅、惊慌流汗导致全盘功败垂成。',
      confessFacts: ['c6_f1_truth'],
    },
    {
      id: 'qiu',
      name: '仇士良',
      title: '左神策军护军中尉',
      shortDesc: '掌北司重兵的大权宦，老辣阴鸷，一口咬定自己奉旨护驾平叛。',
      historical: true,
      portraitKey: 'c6_npc_qiu',
      initialCrack: 20,
      initialGuard: 60,
      secretMotive: '明知唐文宗暗许诛宦、老宰相王涯根本无辜，却借机破帷劫持天子、纵兵血洗南衙千余人并严刑逼王涯画押，将“君臣诛宦”反手定性为“宰相谋逆”。',
      secretSlipId: 'c6_slip_q4_secret',
      secretUnlockSummary: '怒亮左神策军密录反咬',
      secretUnlockText:
        '“好啊，连你们也敢拿咱家当筏子！睁眼看看左神策军抄出的李训舒元舆密约草稿——不错，午时咱家未等降旨便破帷架走陛下，陛下扯着软舆高喊莫杀百官咱家也没停刀，王涯那份供状确是动刑审的，可先在禁中藏兵图谋血洗的，分明是他们！”',
      secretUnlockFacts: [],
      confessText:
        '“史官非要撕破脸皮，咱家也不装了！午时咱家确实不等圣旨便劈开殿帷挟走陛下，神策军五百人杀红了眼连天子喊停都拦不住！王涯老迈糊涂原不知情，可不让他画押认下谋反，天下人岂不都要问咱家为何屠尽公卿？”',
      confessFactsSummary:
        '撕下忠臣假面全盘认下：午时未得圣旨便强行破帷挟持唐文宗入宣政殿，无视天子高呼莫杀百官纵神策军血洗朝堂，并明知王涯无辜仍严刑逼其画押伪供以坐实“宰相谋反”。',
      confessFacts: ['c6_f2_truth'],
    },
    {
      id: 'shu',
      name: '舒元舆',
      title: '同平章事 · 当朝宰相',
      shortDesc: '与李训同列政事堂的新相，言辞锋利，一口咬定自己毫不知情。',
      historical: true,
      portraitKey: 'c6_npc_shu',
      initialCrack: 15,
      initialGuard: 55,
      secretMotive: '既深度参与李训密谋并亲盖私印、配合早朝唱双簧，又亲眼目睹仇士良破帷劫驾与酷刑屈打王涯；试图否认共谋以保宗族，并把整场血祸尽推给仇士良。',
      confessText:
        '“罢了，事已至此何必再讳！甘露设局老夫确与李训、韩约同谋并亲盖密约，只为替陛下剪除跋扈阉竖！可我们谋的只是仇士良一伙，绝非弑君；真正劫持天子、严刑屈打不知情的王涯老相、血洗满朝文武的，正是仇士良！”',
      confessFactsSummary:
        '卸下伪装坦承实情：承认自己系甘露之谋核心共谋并亲签密约配合李训、韩约诱杀宦官，但坚称志在除阉非谋逆，同时指证仇士良破帷劫驾并酷刑逼迫不知情的王涯画押。',
      confessFacts: ['c6_f3_truth'],
    },
  ],
  slips: [
    // 韩约 4 张
    {
      id: 'c6_slip_h1',
      npcId: 'han',
      timeIndex: 0,
      summary: '石榴树确降真甘露，照例奏报',
      originalText: '“昨夜寒霜初降，左金吾仗院后石榴树确结晶莹甜露，下官按朝廷旧例当殿奏报祥瑞，绝无半句虚言。”',
      location: '含元殿正朝',
      present: ['唐文宗', '韩约', '百官'],
    },
    {
      id: 'c6_slip_h2',
      npcId: 'han',
      timeIndex: 1,
      summary: '幕后仅系五十名常备轮值卫士',
      originalText: '“巳时仗院帷幕后不过是按制换防的五十名金吾常备卫士，下官当时偶感风寒才额头冒汗，哪有什么埋伏死士？”',
      location: '左金吾仗院门外',
      present: ['韩约', '仇士良', '鱼志弘'],
    },
    {
      id: 'c6_slip_h3',
      npcId: 'han',
      timeIndex: 2,
      summary: '神策军先拔刀砍杀才酿殿前血案',
      originalText: '“午时仇中尉无端大呼有变、率内侍冲回大殿抢夺软舆，殿前搏杀全因神策军先拔刀砍向金吾卫引起！”',
      location: '含元殿丹墀',
      present: ['韩约', '李训', '仇士良'],
    },
    {
      id: 'c6_slip_h4',
      npcId: 'han',
      timeIndex: 3,
      summary: '与舒元舆素无私交从未通密信',
      originalText: '“下官一介禁军武夫，与宰相舒元舆、李训素无私交，早朝奏报甘露前从未与中书省通过半纸密信。”',
      location: '右银台门外',
      present: ['韩约'],
    },
    // 仇士良 4 张（第 4 张为锁档密录）
    {
      id: 'c6_slip_q1',
      npcId: 'qiu',
      timeIndex: 0,
      summary: '卯时安分侍立，从未专权违旨',
      originalText: '“卯时早朝咱家安分侍立殿侧，只听韩约报甘露、百官起哄催驾，咱家奉陛下口谕领众往视，何曾有半点专权违旨？”',
      location: '含元殿紫宸廊',
      present: ['唐文宗', '仇士良', '鱼志弘'],
    },
    {
      id: 'c6_slip_q2',
      npcId: 'qiu',
      timeIndex: 1,
      summary: '风起见伏兵，王涯已画押认逆',
      originalText: '“巳时风吹帷幕露出数百甲士，韩约面色如土汗流不止——分明是王涯、舒元舆与李训同谋叛逆，老宰相王涯都已在军中画押认罪！”',
      location: '左金吾仗院外',
      present: ['仇士良', '韩约', '诸中尉'],
    },
    {
      id: 'c6_slip_q3',
      npcId: 'qiu',
      timeIndex: 2,
      summary: '奉急旨护驾宣政殿并调兵平叛',
      originalText: '“午时乱兵冲上含元殿，咱家是奉陛下急旨扶乘软舆移驾宣政殿避险，再奉诏调神策军五百人出殿平叛，斩的皆是乱党！”',
      location: '宣政殿东上阁门',
      present: ['唐文宗', '仇士良', '神策军'],
    },
    {
      id: 'c6_slip_q4_secret',
      npcId: 'qiu',
      timeIndex: 3,
      summary: '怀中似乎藏着东西',
      originalText: '（仇士良此刻神色阴冷、口风极紧，不肯亮出怀中之物）',
      location: '左神策军大狱',
      present: ['仇士良', '王涯', '军吏'],
      locked: true,
      unlockHint: '他此刻仗势欺人、口风正紧，绝不肯亮出怀中之物。若有人当面把祸水引到他头上，他或许会气极拿出底牌反咬。',
    },
    // 舒元舆 4 张
    {
      id: 'c6_slip_s1',
      npcId: 'shu',
      timeIndex: 0,
      summary: '早朝称贺属常仪，不知甘露做局',
      originalText: '“卯时韩约奏报石榴树降甘露，老夫随百官出班称贺纯属朝仪常例，事前绝未与韩约、李训串通做局！”',
      location: '含元殿百官班列',
      present: ['舒元舆', '李训', '百官'],
    },
    {
      id: 'c6_slip_s2',
      npcId: 'shu',
      timeIndex: 1,
      summary: '巳时静候殿廊，未递调兵密札',
      originalText: '“巳时李训验露回奏存疑，陛下命仇士良往视，老夫一直端坐含元殿东廊候旨，从未给左金吾仗院递过半张调兵密札。”',
      location: '含元殿东廊',
      present: ['舒元舆', '众宰相'],
    },
    {
      id: 'c6_slip_s3',
      npcId: 'shu',
      timeIndex: 2,
      summary: '仇士良强劫天子屠杀无辜文官',
      originalText: '“午时仇士良冲回大殿根本未得圣旨，强行劈帷架走陛下奔入宣政殿，紧闭阁门纵神策军屠戮手无寸铁的文官，我等未曾先动一兵！”',
      location: '含元殿阶前',
      present: ['舒元舆', '仇士良', '文武百官'],
    },
    {
      id: 'c6_slip_s4',
      npcId: 'shu',
      timeIndex: 3,
      summary: '王涯政事堂饮茶，伪供系屈打成招',
      originalText: '“司空王涯年逾古稀，事变午时犹在中书省政事堂安坐饮茶，根本不知甘露之谋，所谓王涯谋反供状全系仇士良严刑逼供所造！”',
      location: '中书省政事堂',
      present: ['王涯', '舒元舆', '中书省吏'],
    },
  ],
  evidences: [
    {
      id: 'c6_ev_dew',
      title: '仗院石榴树蜜浆与密约残笺',
      shortLabel: '涂蜜造假甘露、韩约舒元舆私印',
      artKey: 'c6_ev_dew',
      detail:
        '勘验左金吾仗院后石榴树枝，所谓甘露实为前夜人工涂抹的麦芽糖蜜浆；树下墙缝另搜出半纸烧焦的密约残笺，明载卯时诈报、仗院伏甲三百，落款清晰盖有韩约与舒元舆二人私印。',
    },
    {
      id: 'c6_ev_armor',
      title: '仗院私甲名册与劈裂软舆帷角',
      shortLabel: '三百私甲名册、龙舆破帷血痕',
      artKey: 'c6_ev_armor',
      detail:
        '左金吾仗院被风吹开的帷幕后查获三百名临时募入私甲的花名册与开刃横刀，绝非五十名常备轮值卫士；含元殿后廊另拾得一块被利刃劈裂的御用软舆紫绸帷角，边缘留有天子慌乱抓扯断指血痕，证实午时乃强行破帷挟驾。',
    },
    {
      id: 'c6_ev_confession',
      title: '左神策军血渍供状与政事堂茶盏',
      shortLabel: '王涯刑杖血字伪供、中书省未凉残茶',
      artKey: 'c6_ev_confession',
      detail:
        '左神策军呈报的王涯谋反供状纸面溅满刑杖血点，字迹扭曲颤抖，末尾系遭人强按血指印；而中书省政事堂同时起获王涯事变时仍在饮用的微温青瓷茶盏，值守簿明载王涯午时前从未离堂半步。',
    },
  ],
  contradictions: [
    // 1. 韩约（石榴树确降真甘露）× 蜜浆与密约残笺 -> 韩约改口并甩锅舒元舆
    {
      id: 'c6-han-dew',
      pair: ['c6_slip_h1', 'c6_ev_dew'],
      speakerNpcId: 'han',
      revisedSlipId: 'c6_slip_h1',
      action: 'COUNTER_ACCUSE',
      accuseNpcId: 'shu',
      newSummary: '甘露系涂蜜伪造，乃舒元舆与李训逼令',
      newText:
        '“……树枝上的确是前夜涂的蜜浆！可下官一介武夫哪懂什么祥瑞圈套？全都是舒元舆与李训写下密约、逼下官卯时当殿诈报甘露！”',
      coreFacts:
        '被迫承认石榴树上的甘露是前夜涂抹的麦芽糖蜜浆伪造，随即反咬主谋是舒元舆与李训连夜签密约逼迫自己早朝诈报祥瑞。',
      fallbackDialogue:
        '史官连焦纸都翻出来了……石榴枝上确是前夜抹的蜜浆！可这局是舒相公与李训连夜定下、拿密约压着下官当殿诈报的！',
      crackDelta: 30,
      unlockFacts: ['c6_f1_truth'],
      note: '韩约被迫承认甘露系人工涂蜜伪造，当场反咬舒元舆与李训逼令诈报。',
    },
    // 2. 韩约（幕后仅五十名常备卫士）× 私甲名册与劈裂软舆帷角 -> 韩约改口并反咬仇士良（压低仇士良口风 <= 40 触发密录！）
    {
      id: 'c6-han-armor',
      pair: ['c6_slip_h2', 'c6_ev_armor'],
      speakerNpcId: 'han',
      revisedSlipId: 'c6_slip_h2',
      action: 'COUNTER_ACCUSE',
      accuseNpcId: 'qiu',
      newSummary: '确伏三百私甲，但真敢劫驾的是仇士良',
      newText:
        '“……花名册都在案上，下官不狡辩了！幕后确藏了三百甲士，可那是奉密计专诛跋扈宦官的！午时挥刀劈裂龙舆帷角、强行挟持天子的，分明是仇士良！”',
      coreFacts:
        '面对三百私甲名册被迫承认仗院幕后确有伏兵，辩称伏兵只为清君侧诛除宦官，随即当面反咬仇士良午时挥刃劈裂软舆帷角强行劫持天子。',
      fallbackDialogue:
        '三百甲士名册既在大人手中，下官认了！可伏兵只为除阉竖清君侧——真敢拿刀劈破御用软舆帷角、公然劫持圣驾的，是仇士良！',
      crackDelta: 30,
      unlockFacts: ['c6_f1_truth'],
      note: '韩约承认仗院幕后藏有三百私甲，当面反咬仇士良破帷劫驾——仇士良口风骤松！',
    },
    // 3. 仇士良（奉急旨护驾宣政殿）× 劈裂软舆帷角 -> 路线 B（仇士良第 1 条假改口）：口风未破时推作急行护驾勾裂帷角
    {
      id: 'c6-qiu-armor',
      pair: ['c6_slip_q3', 'c6_ev_armor'],
      speakerNpcId: 'qiu',
      revisedSlipId: 'c6_slip_q3',
      action: 'COUNTER_ACCUSE',
      accuseNpcId: 'shu',
      newSummary: '情急破帷带走天子，全因韩约藏兵生变',
      newText:
        '“……殿前刀光剑影，咱家哪来得及等中书省拟旨？劈开软舆殿帷带陛下奔宣政殿全为急救圣躬！若非韩约擅自藏兵、舒元舆等文臣殿上推波助澜，何至于此？”',
      coreFacts:
        '面对带血痕的劈裂软舆帷角，被迫承认午时未得圣旨便强行破帷挟走唐文宗，强辩系情急护驾，并把祸端归咎于韩约擅藏私兵与舒元舆殿上配合。',
      fallbackDialogue:
        '好一块紫绸帷角！当时金吾卫杀上含元殿，咱家岂能干等圣旨？破帷带走陛下是危急保驾，闹出大乱全怪韩约私藏甲士、舒元舆殿前呼应！',
      crackDelta: 30,
      unlockFacts: ['c6_f2_truth', 'c6_f3_scapegoat'],
      note: '仇士良承认午时未得圣旨即强行破帷挟驾，同时抛出“全系韩约擅藏甲士生变”的替罪说辞。',
      bluff: {
        breakGuardMax: 45,
        breakCrackMin: 45,
        newSummary: '辩称殿前惊变系护驾急行勾裂帷角',
        newText:
          '“殿前乱兵冲撞，仪仗急移宣政殿，软舆帷角偶被兵刃勾裂有何稀奇？那点血痕亦是护驾内侍擦伤，休要拿来污蔑咱家劫驾！”',
        coreFacts: '口风犹紧，绝不承认未等降旨便强行劈帷挟持天子，强行辩称紫绸帷角是急行护驾时偶被勾裂、血痕只是内侍擦伤。',
        fallbackDialogue:
          '殿前乱兵冲撞，仪仗急移宣政殿，软舆帷角偶被兵刃勾裂有何稀奇？那点血痕亦是护驾内侍擦伤，休要拿来污蔑咱家劫驾！',
        crackDelta: 15,
        guardDrop: 10,
        note: '仇士良改口将软舆破帷推作护驾急行勾裂，语声阴冷从容——其辞颇多掩饰。',
      },
    },
    // 4. 舒元舆（不知甘露做局）× 蜜浆与密约残笺 -> 路线 B（舒元舆 1 条假改口）：口风未破时推称私印遭人窃钤；击穿后反咬仇士良解锁密录
    {
      id: 'c6-shu-dew',
      pair: ['c6_slip_s1', 'c6_ev_dew'],
      speakerNpcId: 'shu',
      revisedSlipId: 'c6_slip_s1',
      action: 'COUNTER_ACCUSE',
      accuseNpcId: 'qiu',
      newSummary: '曾盖私印共谋除阉，皆因仇士良专权',
      newText:
        '“……那枚私印确是老夫所钤！李训与老夫确曾合谋借甘露诱杀诸中尉，可那是因为仇士良把持神策军欺凌君父太甚，朝臣忍无可忍！”',
      coreFacts:
        '面对带私印的焦黑密约被迫承认参与甘露之谋，辩称合谋只为替天子剪除专权宦官，随即当面痛斥仇士良把持北司禁军欺凌君父。',
      fallbackDialogue:
        '私印既难抵赖，老夫认了！借甘露诱诛诸中尉确有老夫一份——可若非仇士良拥兵北司、令天子动辄受制家奴，宰相何苦行此险策？',
      crackDelta: 30,
      unlockFacts: ['c6_f3_truth'],
      note: '舒元舆承认在甘露密约上亲钤私印，反斥仇士良拥兵专权——仇士良口风大松！',
      bluff: {
        breakGuardMax: 45,
        breakCrackMin: 40,
        newSummary: '辩称私印遭人窃钤，早朝称贺实不知情',
        newText:
          '“中书省公私印信常交书吏掌管，半纸焦笺上这枚印记怕是奸人暗中窃钤嫁祸！老夫卯时随班称贺，岂容凭一纸残灰定罪？”',
        coreFacts: '口风仍紧，拒不承认参与甘露之谋，强行辩称中书省印信常由书吏经手、焦纸私印系奸人窃钤嫁祸。',
        fallbackDialogue:
          '中书省公私印信常交书吏掌管，半纸焦笺上这枚印记怕是奸人暗中窃钤嫁祸！老夫卯时随班称贺，岂容凭一纸残灰定罪？',
        crackDelta: 15,
        guardDrop: 10,
        note: '舒元舆改口推称私印遭书吏窃钤，仪度依旧从容——所言恐有避重就轻之处。',
      },
    },
    // 5. 连锁：舒元舆（巳时未递调兵密札）× 韩约改口证词（舒元舆与李训逼令）-> 舒元舆改口承认拟过密札
    {
      id: 'c6-shu-han1',
      pair: ['c6_slip_s2', 'c6_slip_h1'],
      requiresRules: ['c6-han-dew'],
      speakerNpcId: 'shu',
      revisedSlipId: 'c6_slip_s2',
      action: 'REVISE_ALIBI',
      newSummary: '前夜拟过调兵密札，早朝配合唱双簧',
      newText:
        '“……韩约既已供出涂蜜，老夫亦不隐瞒。前夜确由老夫与李训共拟密札调金吾卫伏甲，早朝率百官称贺也是为了稳住仇士良叫他往仗院去！”',
      coreFacts:
        '见韩约已供出实情，被迫改口承认前夜与李训共同草拟密札调度金吾卫伏兵，早朝称贺正是配合唱双簧诱使仇士良落网。',
      fallbackDialogue:
        '韩约这懦夫倒吐得快……前夜那道调甲密札确有老夫手笔，卯时随班称贺也只为麻痹仇士良，诱他步入仗院！',
      crackDelta: 25,
      unlockFacts: ['c6_f3_truth'],
      note: '连锁证词坐实：舒元舆承认草拟调兵密札并在含元殿配合李训、韩约演戏诱敌。',
    },
    // 6. 三阶连环：须先拆穿韩约卯时涂蜜假甘露（c6-han-dew），方可深挖其前夜密会定计
    {
      id: 'c6-han-dew4',
      pair: ['c6_slip_h4', 'c6_ev_dew'],
      requiresRules: ['c6-han-dew'],
      speakerNpcId: 'han',
      revisedSlipId: 'c6_slip_h4',
      action: 'REVISE_ALIBI',
      newSummary: '前夜密会李训舒元舆，画押领命伏兵',
      newText:
        '“……下官前夜确曾秘入中书省见过李训与舒元舆，三方对印画押约好以甘露为号，只没算到天降朔风吹开帷幕，坏了一盘棋！”',
      coreFacts:
        '承认此前撒谎称素无私交，实则前夜已密会李训与舒元舆并共同对印画押领命伏兵，只因朔风掀幕导致功亏一篑。',
      fallbackDialogue:
        '印泥未干，下官无话可抵。前夜确是李训、舒元舆与下官三人密议画押，谁料想一阵寒风掀翻幕布，全盘皆输！',
      crackDelta: 25,
      unlockFacts: ['c6_f1_truth'],
      note: '韩约承认前夜与李训、舒元舆三人密会画押，彻底坐实“甘露之变”三方合谋链。',
    },
    // 7. 仇士良（王涯已画押认逆）× 血渍供状与政事堂茶盏 -> 路线 B（仇士良第 2 条假改口）：口风未破时推称残茶系吏员续水、王涯惊惧自招
    {
      id: 'c6-qiu-confession',
      pair: ['c6_slip_q2', 'c6_ev_confession'],
      speakerNpcId: 'qiu',
      revisedSlipId: 'c6_slip_q2',
      action: 'REVISE_ALIBI',
      newSummary: '王涯确在政事堂饮茶，系动刑逼出供状',
      newText:
        '“……茶盏与值守簿都在这儿，咱家认了！捉王涯时那老儿确实还在中书省喝茶，军狱里不用些刑杖他哪肯画押？事急从权，宁可错杀哪敢放过同党！”',
      coreFacts:
        '面对血渍供状与中书省未凉残茶被迫承认王涯事变时一直在政事堂饮茶，所谓谋反供状是在左神策军狱严刑拷打逼迫画押而成，仍强词夺理称宁枉勿纵。',
      fallbackDialogue:
        '政事堂的凉茶倒叫史官捡着了！不错，神策军拖他走时那老相还在喝茶，供状确是动刑审出来的——满朝文官勾连一体，不严刑哪来的铁案？',
      crackDelta: 30,
      unlockFacts: ['c6_f4_truth'],
      note: '仇士良被迫承认老宰相王涯事前毫不知情，所谓“谋反供状”系左神策军酷刑屈打成招。',
      bluff: {
        breakGuardMax: 45,
        breakCrackMin: 45,
        newSummary: '辩称茶盏系吏员代置，王涯乃惊惧自招',
        newText:
          '“中书省茶盏日日都有吏员续水，岂能证明王涯午时未离堂？至于供状上的红印，是那老相见大势已去惊惶画押，何来严刑逼供一说！”',
        coreFacts: '口风犹紧，拒不承认酷刑屈打王涯，强行辩称中书省残茶系吏员日常续水、供状血指印乃王涯大势已去惊惧自招。',
        fallbackDialogue:
          '中书省茶盏日日都有吏员续水，岂能证明王涯午时未离堂？至于供状上的红印，是那老相见大势已去惊惶画押，何来严刑逼供一说！',
        crackDelta: 15,
        guardDrop: 10,
        note: '仇士良改口称残茶系吏员续水、供状系王涯惊惧自招，神色未乱——似仍有隐瞒。',
      },
    },
    // 8. 三阶连环：须先戳穿舒元舆早朝“不知情”假改口（c6-shu-dew），再以仇士良密录逼其认下殿前先动兵
    {
      id: 'c6-shu-q4',
      pair: ['c6_slip_s3', 'c6_slip_q4_secret'],
      requiresRules: ['c6-shu-dew'],
      speakerNpcId: 'shu',
      revisedSlipId: 'c6_slip_s3',
      action: 'REVISE_ALIBI',
      newSummary: '金吾卫确曾奉呼上殿，但神策军借机屠百官',
      newText:
        '“……密约草稿既落他手，老夫认一半！李训见事败确曾高呼金吾卫上殿护驾、先动了刀兵，可仇士良劫走陛下后却放纵神策军大杀手无寸铁的百官千余人，连老宰相王涯也不放过！”',
      coreFacts:
        '面对仇士良抛出的密约草稿，被迫承认事败瞬间李训确曾急召金吾卫上殿动兵，但仍死咬仇士良借机挟持天子并血洗无辜文官千余人。',
      fallbackDialogue:
        '密约草稿原是真物，李训事急也确唤了金吾卫上殿！可金吾卫只杀内侍，他仇士良挟走陛下后却纵兵屠尽南衙百官、酷刑屈打王涯，这笔血债休想抹平！',
      crackDelta: 25,
      unlockFacts: ['c6_f3_truth'],
      note: '舒元舆承认事败瞬间金吾卫曾奉呼上殿动兵，同时坐实仇士良纵神策军屠戮无辜百官。',
    },
    // 9. 三阶连环：须先击穿仇士良破帷劫驾假改口（c6-qiu-armor），再以仇士良密录反噬其“从未违旨”
    {
      id: 'c6-qiu-q4',
      pair: ['c6_slip_q1', 'c6_slip_q4_secret'],
      requiresRules: ['c6-qiu-armor'],
      speakerNpcId: 'qiu',
      revisedSlipId: 'c6_slip_q1',
      action: 'REVISE_ALIBI',
      newSummary: '神策军只认中尉令，天子喊停亦不收刀',
      newText:
        '“……咱家一时气极说漏了嘴又如何？陛下在软舆上确喊过莫杀百官，可神策军五百精兵只认北司中尉虎符——今日大明宫里究竟谁说了算，史官心里还没数吗？”',
      coreFacts:
        '被自己亮出的密录反噬，彻底撕下恭顺面具，承认午时唐文宗在软舆上高喊莫杀百官却毫无用处，神策军只听中尉号令、皇权早已旁落北司。',
      fallbackDialogue:
        '史官拿咱家的话来堵咱家的嘴？不错，陛下扯着软舆喊停咱家也没收刀！神策军只认中尉虎符，这大明宫的规矩，今夜起由北司来定！',
      crackDelta: 25,
      unlockFacts: ['c6_f2_truth', 'c6_f4_truth'],
      note: '仇士良被自己亮出的密录反噬，亲口承认无视唐文宗阻拦纵兵血洗朝堂，皇权彻底旁落。',
    },
  ],
  bonusContradictions: [
    // 补充逻辑规则：韩约（殿前搏杀全因神策军先拔刀砍杀）× 仇士良密档（或已改口承认李训先高呼金吾卫动刀兵的舒元舆 c6_slip_s3）
    {
      id: 'b-ganlu-h3',
      pair: ['c6_slip_h3', 'c6_slip_q4_secret'],
      altPairs: [
        {
          pair: ['c6_slip_h3', 'c6_slip_s3'],
          requiresRules: ['c6-shu-q4'],
          dialogueOverride:
            '舒相公既已当堂认了李训见事败先高呼金吾卫上殿护驾动兵，下官也没法再硬说是神策军先拔刀！可若非密计败露，下官哪敢在丹墀前亮兵器！',
          coreFactsOverride:
            '被舒元舆改口承认李训先呼金吾卫动兵的证词正面戳穿，被迫承认殿前刀兵并非神策军无端挑起、实系甘露密谋败露后金吾卫先拔刀护驾反击，绝不提及未出示的密档。',
        },
      ],
      speakerNpcId: 'han',
      revisedSlipId: 'c6_slip_h3',
      action: 'REVISE_ALIBI',
      newSummary: '实系伏甲败露后金吾卫奉呼先动刀兵',
      newText:
        '“……密约草稿既已落入北司之手，下官无从抵赖！午时帷幕被风吹开、仗院伏甲骤露，确是己方见事败先高呼金吾卫冲殿动兵，并非神策军凭空拔刀！”',
      coreFacts:
        '被北司抄出的密约草稿正面戳穿，被迫承认殿前流血并非神策军无端先拔刀，而是禁中伏甲败露后金吾卫抢先上殿动兵引发混战。',
      fallbackDialogue:
        '密约草稿都在案上了，下官认下便是！午时仗院藏兵被朔风吹露，确是这边先喊金吾卫拔刀冲殿，这才撞上神策军拼命血战！',
      crackDelta: 20,
      unlockFacts: ['c6_f2_truth'],
      note: '韩约“神策军无端先拔刀”的说辞被拆穿，承认系禁中伏甲败露后金吾卫率先动兵。',
    },
  ],
  facts: [
    {
      id: 'c6_f1',
      question: '含元殿石榴树“甘露”与仗院伏兵究竟从何而来？',
      initialVersionIds: ['c6_f1_official'],
      versions: [
        { id: 'c6_f1_official', text: '石榴树偶降真甘露，仗院幕后仅系五十名常备轮值卫士（韩约原话）', isTruth: false, isOfficial: true },
        {
          id: 'c6_f1_truth',
          text: '系李训、舒元舆与韩约合谋涂蜜伪造甘露，于仗院幕后暗伏三百私甲诱杀仇士良',
          isTruth: true,
        },
      ],
      history: [
        { book: '《资治通鉴》卷二百四十五', versionId: 'c6_f1_truth', note: '明载韩约诈报甘露、伏甲仗院，因风吹幕起与色变流汗而败露。' },
        { book: '北司宣示口径', versionId: 'c6_f1_official', note: '初时百官与北司各执一词，待血洗后北司则将其定性为“逆党谋弑”。' },
      ],
    },
    {
      id: 'c6_f2',
      question: '午时含元殿大乱，仇士良究竟是奉旨护驾还是劫持天子？',
      initialVersionIds: ['c6_f2_official'],
      versions: [
        { id: 'c6_f2_official', text: '仇士良奉陛下急旨扶乘软舆移驾宣政殿，并奉诏调兵平叛（仇士良原话）', isTruth: false, isOfficial: true },
        {
          id: 'c6_f2_truth',
          text: '仇士良未得圣旨便劈帷强挟唐文宗奔入宣政殿，无视天子高呼“莫杀百官”，矫诏纵兵血洗朝堂',
          isTruth: true,
        },
      ],
      history: [
        { book: '《新唐书·仇士良传》', versionId: 'c6_f2_truth', note: '直书“破殿后帷，挟帝乘软舆疾驱入宣政殿，闭阁门召神策兵斩决”。' },
        { book: '北司宣诏文告', versionId: 'c6_f2_official', note: '仇士良对外宣称护驾平叛，掩盖劫持天子与矫诏屠杀之实。' },
      ],
    },
    {
      id: 'c6_f3',
      question: '宰相舒元舆与百官在甘露之谋中究竟扮演了什么角色？',
      initialVersionIds: ['c6_f3_official'],
      versions: [
        { id: 'c6_f3_official', text: '仅随班称贺，对李训与韩约藏兵诱杀之事毫不知情（舒元舆原话）', isTruth: false, isOfficial: true },
        { id: 'c6_f3_scapegoat', text: '全系武夫韩约擅自藏兵生变，文臣宰相与神策中尉皆被蒙在鼓里', isTruth: false, scapegoat: true },
        {
          id: 'c6_f3_truth',
          text: '舒元舆系李训核心共谋，亲钤密约并配合早朝唱双簧诱敌，意在诛宦而非谋弑天子',
          isTruth: true,
        },
      ],
      history: [
        { book: '《旧唐书·舒元舆传》', versionId: 'c6_f3_truth', note: '载舒元舆为李训密党，共参甘露谋诛宦官之策，事败被擒腰斩。' },
        { book: '推诿旧说', versionId: 'c6_f3_scapegoat', note: '将整场政变推给单个武官擅动兵甲，替南衙与北司高层开脱。' },
      ],
    },
    {
      id: 'c6_f4',
      question: '老宰相王涯的“谋反供状”与千余朝臣血案究竟是真是假？',
      initialVersionIds: ['c6_f4_official'],
      versions: [
        { id: 'c6_f4_official', text: '王涯与逆党合谋废立，已在左神策军自愿画押认罪（仇士良口径）', isTruth: false, isOfficial: true },
        {
          id: 'c6_f4_truth',
          text: '王涯事前毫不知情、事变时仍在政事堂饮茶，所谓谋反供状系仇士良酷刑逼供炮制的冤狱',
          isTruth: true,
        },
      ],
      history: [
        { book: '《旧唐书·文宗本纪》', versionId: 'c6_f4_truth', note: '明言“涯年逾七十，实不知谋，拷掠不胜苦，自诬服与李训谋反，天下冤之”。' },
        { book: '左神策军报案文书', versionId: 'c6_f4_official', note: '以血渍伪供坐实“宰相谋逆”，借机株连屠杀南衙公卿千余人。' },
      ],
    },
  ],
  endings: {
    truth: {
      stamp: '铁笔直书',
      grade: '甲上 · 秘阁存信',
      title: '甘露真卷，直笔破北司谎言',
      body: '你在《大和实录》密稿中一字不讳：录明李训、舒元舆与韩约涂蜜伏甲诛宦而因风露馅，更直书仇士良破帷挟持唐文宗、无视天子高呼莫杀百官而血洗朝堂，并以政事堂未凉茶盏洗雪老宰相王涯屈招之冤。虽北司权势熏天、官本不敢刊行，你却将这份铁卷密藏史馆石室，留待青史昭雪。',
      aftermath: '刀兵能封住含元殿的阁门，却封不住直笔史官写下的铁证；后世修《资治通鉴》者，终从这卷残稿里读懂了大唐的黄昏。',
      artKey: 'c6_end_truth',
    },
    scapegoat: {
      stamp: '武夫代过',
      grade: '乙中 · 孤将顶罪',
      title: '斩尾止血，满朝噤若寒蝉',
      body: '你的卷宗将一场惊动天下的君臣诛宦之变，尽数定性为左金吾卫大将军韩约一人擅藏私甲、妄造祥瑞生变。独柳树下韩约伏诛，舒元舆的密约被悄然抽毁，仇士良破帷劫驾与酷刑屈打王涯的血债也被轻轻抹去。含元殿外的血迹被冬雪盖住，南衙与北司都在这份体面折衷里咽下了冷气。',
      aftermath: '每逢大变，最先被推上断头台的永远是那个流了汗的执刀人，而幕后真正的较量仍在暗夜里滋长。',
      artKey: 'c6_end_scapegoat',
    },
    curved: {
      stamp: '曲笔定本',
      grade: '罗生门结局',
      title: '护驾平叛，北司口径成正史',
      body: '你明明已握有蜜浆残笺、劈裂的龙舆紫绸帷角与政事堂未凉茶盏，落笔时却仍屈服于宫门外神策军的铁蹄，照仇士良的口径写下“宰相王涯、舒元舆合谋叛逆，中尉奉旨护驾平叛”。次日朱印落下，北司欢欣称善，唐文宗独坐宣政殿望雪垂泪——纸上最合权势心意的那份实录，往往沾着最深的冤血。',
      aftermath: '自此天下事皆决于北司，而史官亲手交出的那支笔，比神策军的横刀更早宣告了皇权的终结。',
      artKey: 'c6_end_official',
    },
    sealed: {
      stamp: '疑案封存',
      grade: '丙 · 存疑待考',
      title: '烛尽阁冷，甘露血案锁尘灰',
      body: '十支烛火燃尽，你未能撬开三方口供的决定性闭环，只得将含元殿风波大半记为“变起仓促、存疑待考”。卷宗捆上麻绳锁入史馆冷柜，次日独柳树下白刃起落，老宰相与千余朝臣的冤情连同大唐最后的骨气，一并沉入了长安寒冬。',
      aftermath: '在权宦握刀的深夜，沉默与存疑本身，便是替胜者默认了定论。',
      artKey: 'c6_end_sealed',
    },
    partial: {
      stamp: '残卷存真',
      grade: '乙上 · 破局未尽',
      title: '揭开半幕，血案犹留暗影',
      body: '你戳破了部分谎言，让甘露设局或神策军酷刑的真相露出一角，却仍让关键一环从指缝间滑脱。这份半真半假的勘录既未能洗雪全部冤屈，也未能彻底钉死劫驾专权之罪，只在朝野私语间留下几分叹息。',
      aftermath: '不妨重燃十支烛火，借韩约或舒元舆反咬压松仇士良口风，撬出左神策军密录再战一局。',
      artKey: 'c6_end_partial',
    },
  },
};
