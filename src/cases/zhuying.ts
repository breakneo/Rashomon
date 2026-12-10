import type { CaseDefinition, DifficultyTier } from '../engine/types';

/**
 * 卷宗壹《烛影斧声》v2
 * 史源：《宋史·太祖本纪》《续湘山野录》（文莹）《涑水记闻》（司马光）《续资治通鉴长编》（李焘）
 * 玩家：实录院执笔史官，奉命勘校《太祖实录》当夜残卷
 * 真相（本卷设定）：晋王当夜未出宫；曾亲手持玉斧；宋皇后原召皇子德芳；东华门换钥与拦阻太医出自贾琰手令
 */
export const ZHUYING_CASE: CaseDefinition = {
  id: 'zhuying-fusheng',
  orderLabel: '卷宗壹',
  title: '烛影斧声',
  eraLine: '北宋 · 开宝九年十月十九夜 · 东京万岁殿',
  playerRole: '实录院执笔史官',
  mission: '查清当夜四个关键疑点，再决定《太祖实录》怎么写。',
  briefingSummary: '开宝九年十月十九夜，宋太祖与弟晋王万岁殿屏退左右饮酒，次日凌晨骤崩。正史只留一句留白，诸家笔记却各执一词。今夜你将以实录院执笔史官之身，查清四个关键疑点，决定《太祖实录》如何落笔。',
  starterPair: ['j3', 'ev-axe'],
  starterHint: '先试试：选「贾琰 · 亥时二刻」和物证「雪地柱斧印痕」，再按“对质”。',
  verdictLead: '这一夜写进《太祖实录》的样子，由你决定。每一条只能写你已经问出来的说法；没问出来的，只能照官方口径写，或记为存疑。',
  eraSetting: '北宋开宝九年',
  interrogatorRole: '奉命修撰《太祖实录》的史官',
  caseBookTitle: '《太祖实录》',
  backdropKey: 'cover_desktop',
  openingShots: [
    { artKey: 'open_1', caption: '北宋开宝九年，十月十九夜，大雪封宫。' },
    { artKey: 'open_2', caption: '万岁殿内烛影摇晃，殿外有人听见柱斧戳雪之声。次日凌晨，太祖驾崩。' },
    { artKey: 'open_3', caption: '三份当夜证言彼此矛盾。史馆的灯，今夜由你来点。' },
  ],
  bgmTheme: 'snow-palace',
  weatherTheme: 'snow',
  difficultyTier: 1,
  category: 'yiding',
  eraYear: 976,
  historicalIntro:
    '公元 976 年十月十九日夜，宋太祖赵匡胤与弟晋王赵光义在万岁殿屏退左右饮酒，次日凌晨太祖骤然驾崩，晋王即位为宋太宗。正史只记一句“帝崩于万岁殿”，宋人笔记却各执一词，“烛影斧声”由此成为千古疑案。',
  historicalRecords: [
    {
      id: 'rec-songshi',
      bookTitle: '《宋史 · 太祖本纪》',
      authorEra: '元 · 脱脱等官修',
      stanceLabel: '正史留白',
      excerpt: '“（开宝九年十月）癸丑夕，帝崩于万岁殿，年五十。”',
      modernNote: '只记死亡时间与地点，不写在场者、不写病因。',
    },
    {
      id: 'rec-xiangshan',
      bookTitle: '《续湘山野录》',
      authorEra: '北宋 · 僧文莹 撰',
      stanceLabel: '烛影斧声之源',
      excerpt:
        '“遥见烛影下，太宗时或避席，有不可胜之状。饮讫，禁漏三鼓，殿雪已数寸，帝引柱斧戳雪，顾太宗曰：‘好做，好做！’……是夕，太宗留宿禁内。”',
      modernNote: '最早写到“烛影”“柱斧戳雪”，并明言晋王当夜留宿宫中。',
    },
    {
      id: 'rec-sushui',
      bookTitle: '《涑水记闻》',
      authorEra: '北宋 · 司马光 撰',
      stanceLabel: '内侍改召',
      excerpt:
        '“太祖初晏驾，时已四鼓，孝章宋后使内侍都知王继恩召皇子德芳。继恩以太祖传国晋王之志素定，乃不诣德芳，径趋开封府召晋王。”',
      modernNote: '写宋皇后召的是皇子德芳，王继恩却去开封府请来晋王——与“留宿禁内”之说互相矛盾。',
    },
    {
      id: 'rec-changbian',
      bookTitle: '《续资治通鉴长编》',
      authorEra: '南宋 · 李焘 撰',
      stanceLabel: '诸说并存',
      excerpt: '李焘并录诸家说法，认为禁中事秘、传闻异辞，难以定于一说。',
      modernNote: '同一夜，正史、野史、朝臣笔记各有逻辑，没有全知视角——这正是“罗生门”。',
    },
  ],
  glossary: [
    { term: '官家', meaning: '宋人对皇帝的称呼，本卷指宋太祖赵匡胤' },
    { term: '晋王', meaning: '太祖之弟赵光义，即后来的宋太宗' },
    { term: '皇子德芳', meaning: '太祖之子赵德芳，按父死子继本可能继位' },
    { term: '宋皇后', meaning: '太祖的皇后，太祖驾崩时在宫中' },
    { term: '柱斧', meaning: '玉柄小斧，帝王随身的仪仗器物' },
    { term: '东华门', meaning: '宫城东门，夜间出入须在门簿签押' },
    { term: '更漏簿', meaning: '宫门值守按时辰记录出入的簿册' },
    { term: '长史', meaning: '王府属官之首，相当于王府总管' },
    { term: '内侍', meaning: '宫中宦官' },
    { term: '殿前宿卫', meaning: '负责宫殿夜间警戒的禁军' },
  ],
  candles: 10,
  timeSlots: [
    { label: '戌时三刻', clock: '约 20:45', caption: '宣召入殿', artKey: 'slot_0' },
    { label: '亥时初刻', clock: '约 21:00', caption: '屏风烛影', artKey: 'slot_1' },
    { label: '亥时二刻', clock: '约 21:30', caption: '柱斧戳雪', artKey: 'slot_2' },
    { label: '子时初刻', clock: '约 23:00', caption: '东华门夜', artKey: 'slot_3' },
  ],
  npcs: [
    {
      id: 'jia',
      name: '贾琰',
      title: '晋王府长史',
      shortDesc: '晋王心腹，代王府前来核对起居注，言辞滴水不漏',
      historical: true,
      portraitKey: 'npc_jia',
      initialCrack: 15,
      initialGuard: 55,
      secretMotive: '替晋王隐瞒当夜留宿宫中、手持玉斧、提前布置东华门的实情',
      confessText:
        '贾琰脸色煞白，半晌才开口：“……殿下那夜确实没出宫。玉斧是殿下亲手接过去的，东华门的钥匙，也是我奉命先换的。大人，今上已登大宝，这实录你真要照实写？”',
      confessFactsSummary:
        '防线彻底失守，和盘托出三项核心实情：晋王当夜自始至终未出宫、玉斧确为晋王亲手接过、东华门换钥是自己奉命先行安排；同时暗示今上已登大宝，反问史官是否真敢照实写入《太祖实录》。',
      confessFacts: ['a_truth'],
    },
    {
      id: 'wang',
      name: '王继恩',
      title: '御前内侍',
      shortDesc: '当夜侍立殿外的宦官，奉宋皇后之命出宫传召',
      historical: true,
      portraitKey: 'npc_wang',
      initialCrack: 20,
      initialGuard: 60,
      secretMotive: '皇后要他召的是皇子德芳，他却把晋王请进了宫，既怕旧账败露，又怕被王府灭口',
      secretSlipId: 'w4',
      secretUnlockSummary: '交出皇后手谕残角',
      secretUnlockText:
        '“王府既然把锅甩给老奴，老奴也不瞒了。这是娘娘手谕的残角——娘娘召的是皇子德芳！老奴一出殿门，就被晋王府的亲随拦在雪道上。”',
      secretUnlockFacts: [],
      confessText: '王继恩扑通跪下：“娘娘确实命老奴去请皇子德芳……是晋王府的人拦住了老奴，老奴不敢不从啊！”',
      confessFactsSummary: '吓得磕头讨饶并如实招认：宋皇后当夜确实命自己去召皇子德芳，是晋王府的人在半途拦下自己，迫于威势只得改去晋王府。',
      confessFacts: ['c_truth'],
    },
    {
      id: 'shen',
      name: '沈校尉',
      title: '殿前宿卫',
      shortDesc: '当夜值守万岁殿与东华门的禁军校尉',
      historical: false,
      portraitKey: 'npc_shen',
      initialCrack: 20,
      initialGuard: 45,
      secretMotive: '当夜奉一道私令拦下太医、提前换了东华门的钥匙，怕被株连',
      confessText: '沈校尉摘下头盔叩首：“卑职招了！拦太医、换门钥的手令，盖的是晋王府的私印，送令的是贾长史的人！”',
      confessFactsSummary: '摘盔叩首招认实情：交代当夜拦阻太医与提前换东华门钥匙的两道手令，盖的都是晋王府私印，均是贾长史派人送来。',
      confessFacts: ['d_truth'],
    },
  ],
  relatedFigures: [
    {
      id: 'taizu',
      name: '宋太祖（赵匡胤）',
      title: '开国官家',
      relationTag: '当夜驾崩',
      portraitKey: 'c1_rel_taizu',
      bio: '大宋开国皇帝。开宝九年雪夜于万岁殿召弟晋王屏退左右对饮，次日凌晨骤然驾崩，留下千古疑云。',
    },
    {
      id: 'jinwang',
      name: '晋王（赵光义）',
      title: '开封府尹 · 御弟',
      relationTag: '已登大宝',
      portraitKey: 'c1_rel_jinwang',
      bio: '太祖御弟、后来的宋太宗。当夜入万岁殿伴饮，次日继位称帝，由王府长史贾琰代赴史馆核对起居注。',
    },
    {
      id: 'empress',
      name: '宋皇后',
      title: '中宫皇后',
      relationTag: '深宫当事',
      portraitKey: 'c1_rel_empress',
      bio: '太祖崩逝当夜坐镇深宫，曾急命内侍王继恩出宫传召，究竟传召何人至今各执一词。',
    },
    {
      id: 'defang',
      name: '皇子德芳（赵德芳）',
      title: '太祖次子',
      relationTag: '太祖皇子',
      portraitKey: 'c1_rel_defang',
      bio: '太祖年轻皇子，按父死子继本在储位之列，因雪夜宫变生变终未得见父皇最后一面。',
    },
  ],
  slips: [
    { id: 'j1', npcId: 'jia', timeIndex: 0, summary: '官家召晋王对饮', location: '万岁殿', present: ['太祖', '晋王'],
      originalText: '“官家（太祖）亲自召晋王入万岁殿饮酒，屏退左右也是官家的意思，王府绝无逾矩。”' },
    { id: 'j2', npcId: 'jia', timeIndex: 1, summary: '烛影只是谦让离席', location: '万岁殿屏风后', present: ['太祖', '晋王'],
      originalText: '“屏风后烛影晃动，是官家酒酣托付社稷，晋王惶恐起身推辞罢了。”' },
    { id: 'j3', npcId: 'jia', timeIndex: 2, summary: '晋王空手出宫回府', location: '万岁殿 → 东华门', present: ['晋王'],
      originalText: '“亥时二刻，晋王已空手踏雪出东华门回府，从头到尾没碰过那柄柱斧。”' },
    { id: 'j4', npcId: 'jia', timeIndex: 3, summary: '王继恩叩府才知驾崩', location: '晋王府', present: ['晋王', '王继恩'],
      originalText: '“直到子时王继恩来王府叩门，晋王才知道官家驾崩，此前一直在府中。”' },

    { id: 'w1', npcId: 'wang', timeIndex: 0, summary: '守在廊外不敢窥视', location: '万岁殿外回廊', present: ['王继恩'],
      originalText: '“老奴守在风雪回廊里，只听见殿里举杯说话，按宫规不敢偷看一眼。”' },
    { id: 'w2', npcId: 'wang', timeIndex: 1, summary: '听见柱斧戳雪两声', location: '万岁殿外回廊', present: ['王继恩'],
      originalText: '“窗纸上有人影起身避让，接着听见柱斧戳地两声，官家说了句‘好做’。”' },
    { id: 'w3', npcId: 'wang', timeIndex: 2, summary: '雪深走错去了晋王府', location: '宫道 → 晋王府', present: ['王继恩'],
      originalText: '“娘娘命老奴去请皇子入宫，雪深路滑走错了岔道，老奴就直接去了晋王府。”' },
    { id: 'w4', npcId: 'wang', timeIndex: 3, summary: '袖中藏着东西', location: '万岁殿外', present: ['王继恩'],
      originalText: '王继恩紧护袖口，不肯拿出袖中之物。', locked: true,
      unlockHint: '他此刻口风正紧，死捂着不肯拿出袖中之物。若有人当面把责任推到他身上，他或许会为自保拿出来。' },

    { id: 's1', npcId: 'shen', timeIndex: 0, summary: '晋王仪仗遣散大半', location: '东华门', present: ['沈校尉', '晋王仪仗'],
      originalText: '“戌时三刻卑职在东华门值守，亲眼看见晋王的仪仗被悄悄遣散了大半，只留几名亲随。”' },
    { id: 's2', npcId: 'shen', timeIndex: 1, summary: '太医被拦在廊外', location: '万岁殿外回廊', present: ['沈校尉', '太医'],
      originalText: '“风雪大，听不清殿里说什么。只见太医急急赶来，却被一道死令拦在廊外——那道令是谁下的，卑职不敢说。”' },
    { id: 's3', npcId: 'shen', timeIndex: 2, summary: '有人带酒气折返偏殿', location: '万岁殿偏殿', present: ['沈校尉', '不明人影'],
      originalText: '“亥时二刻雪地里脚印凌乱，有个满身酒气的高大身影没往宫门走，反而折回了偏殿。”' },
    { id: 's4', npcId: 'shen', timeIndex: 3, summary: '按兵部常规换门钥', location: '东华门', present: ['沈校尉'],
      originalText: '“子时前东华门换防一切照旧，卑职只是按兵部的常规手令办事。”' },
  ],
  evidences: [
    { id: 'ev-axe', title: '雪地柱斧印痕', shortLabel: '斧柄沾着晋王府的松烟墨', artKey: 'ev_axe',
      detail: '万岁殿檐下的积雪里留有柱斧斧柄的压痕，斧柄上擦出晋王府专用的徽州松烟墨。' },
    { id: 'ev-gate', title: '东华门更漏簿', shortLabel: '亥时到子时无人出宫签押', artKey: 'ev_gate',
      detail: '宫门值守簿明载：亥时二刻至子时初刻，东华门没有晋王出宫的签押；门钥比惯例早换了半个时辰。' },
    { id: 'ev-edict', title: '未盖玺印的残诏', shortLabel: '受诏人名被酒渍浸透', artKey: 'ev_edict',
      detail: '御案上一张墨迹未干的残诏，没有盖传国玉玺，写受诏皇子名字的地方恰好被打翻的酒浸透晕开。' },
  ],
  contradictions: [
    {
      id: 'c-jia-axe', pair: ['j3', 'ev-axe'], speakerNpcId: 'jia', revisedSlipId: 'j3', action: 'COUNTER_ACCUSE', accuseNpcId: 'wang',
      newSummary: '扶过柱斧，转交了王继恩',
      newText: '“……墨迹确是殿下扶起滑落的柱斧时沾上的，可殿下随手就交给了王继恩收着！斧子落进雪里，该问那老太监。”',
      coreFacts: '不得不承认两件事：一、斧柄松烟墨确是晋王殿下扶起滑落柱斧时不慎沾上的；二、紧接着甩锅给王继恩，坚称殿下随手便把柱斧交给了那老太监收管，柱斧落雪应去追问王继恩。',
      fallbackDialogue: '贾琰眸光一沉，冷笑道：“好细心的史官。墨是殿下扶斧时沾的，可殿下转手就交给了王继恩——斧子落雪，必是那内侍慌了手脚！”',
      crackDelta: 30, unlockFacts: ['b_scapegoat'], note: '贾琰改口：晋王碰过柱斧，并把责任推给王继恩。',
    },
    {
      id: 'c-wang-axe', pair: ['w2', 'j3'], requiresRules: ['c-jia-axe'], speakerNpcId: 'wang', revisedSlipId: 'w2', action: 'COUNTER_ACCUSE', accuseNpcId: 'jia',
      newSummary: '柱斧一直在晋王手里',
      newText: '“老奴从没碰过那柄斧子！老奴从窗缝里看得清清楚楚——是殿下握着柱斧从屏风后出来的。”',
      coreFacts: '矢口否认自己碰过柱斧，反咬是王府甩锅：强调自己连斧柄都没摸过，在窗缝外看得真切——柱斧自始至终握在晋王殿下手中，直到殿下走出屏风。',
      fallbackDialogue: '王继恩急得直跺脚：“血口喷人！老奴连斧柄都没摸过——是殿下自己握着柱斧出的屏风，老奴在窗缝里看得清清楚楚！”',
      crackDelta: 15, unlockFacts: ['b_truth'], note: '王继恩反咬：柱斧一直握在晋王手里。',
    },
    {
      id: 'c-jia-gate', pair: ['j3', 'ev-gate'], speakerNpcId: 'jia', revisedSlipId: 'j3', action: 'REVISE_ALIBI',
      newSummary: '晋王留在偏殿醒酒',
      newText: '“门簿没有签押，是因为殿下不胜酒力，亥时二刻在偏殿醒酒，并没有马上出东华门。”',
      coreFacts: '被迫改口承认亥时二刻晋王并未出东华门，但极力圆谎遮掩：辩称更漏簿无签押，只是因为殿下当夜不胜酒力、先留在偏殿歇息醒酒。',
      fallbackDialogue: '贾琰额角渗汗，强作镇定：“拿一本门簿就想问罪？殿下那夜喝多了，在偏殿醒酒，自然没出东华门。”',
      crackDelta: 28, unlockFacts: ['a_truth'], note: '贾琰改口：晋王亥时二刻没有出宫。',
      bluff: {
        breakGuardMax: 45,
        breakCrackMin: 40,
        newSummary: '辩称亲王雪夜乘软轿出宫，门吏向例免签',
        newText: '“晋王乃天子御弟、开封府尹，雪夜乘轿出东华门，守门小吏素来不敢拦轿核签！更漏簿漏记一笔，岂能断定殿下未出宫？”',
        coreFacts: '口风未松，拒不承认晋王留在宫中，强辩亲王出宫向例免签、门簿漏记不足为凭。',
        fallbackDialogue: '晋王乃天子御弟、开封府尹，雪夜乘轿出东华门，守门小吏素来不敢拦轿核签！更漏簿漏记一笔，岂能断定殿下未出宫？',
        crackDelta: 15,
        guardDrop: 10,
        note: '贾琰改口称亲王出宫向例免签，神情从容——其辞似有遮掩。',
      },
    },
    {
      id: 'c-jia-shen3', pair: ['j3', 's3'], speakerNpcId: 'jia', revisedSlipId: 'j3', action: 'REVISE_ALIBI',
      newSummary: '晋王折回偏殿歇息',
      newText: '“……沈校尉看见的人影确是殿下。殿下怕官家醒来要人，就折回偏殿歇着了。”',
      coreFacts: '承认沈校尉亥时二刻看见的酒气人影就是晋王本人，但把动机粉饰为尽孝恭谨：称殿下怕太祖夜里随时唤人，才半途折回偏殿歇下等候。',
      fallbackDialogue: '贾琰沉默片刻，改口道：“那人影确是殿下。殿下担心官家夜里唤人，便折回偏殿歇下了。”',
      crackDelta: 24, unlockFacts: ['a_truth'], note: '贾琰改口：折回偏殿的人影就是晋王。',
    },
    {
      id: 'c-wang-edict', pair: ['w3', 'ev-edict'], speakerNpcId: 'wang', revisedSlipId: 'w3', action: 'COUNTER_ACCUSE', accuseNpcId: 'jia',
      newSummary: '被王府亲随拦去晋王处',
      newText: '“不是走错路！老奴一出殿门就被晋王府的亲随拦住，硬把老奴‘请’到了晋王跟前。”',
      coreFacts: '彻底推翻先前“雪深走错岔道”的假话，供出是被晋王府亲随在宫道半途截拦、半挟半“请”带去了晋王跟前，矛头直指贾琰手下所为。',
      fallbackDialogue: '王继恩声音发颤：“大人明鉴！哪是雪深迷路——贾长史的人早堵在宫道口，老奴不往晋王那儿去，当夜就得横尸雪里！”',
      crackDelta: 30, unlockFacts: ['c_truth'], note: '王继恩改口：他是被晋王府亲随拦下的，并指认贾琰。',
      bluff: {
        breakGuardMax: 45,
        breakCrackMin: 45,
        newSummary: '辩称残诏字迹已晕，老奴只闻娘娘急召皇子',
        newText: '“御案上那张残诏连人名都叫酒渍洇糊了，大人凭什么断定娘娘召的是德芳？大雪封道，老奴一心急着寻皇室尊长主持大局罢了！”',
        coreFacts: '口风仍紧，借残诏受诏人名被酒渍浸透狡辩，死不承认被王府亲随截拦改去晋王府。',
        fallbackDialogue: '御案上那张残诏连人名都叫酒渍洇糊了，大人凭什么断定娘娘召的是德芳？大雪封道，老奴一心急着寻皇室尊长主持大局罢了！',
        crackDelta: 15,
        guardDrop: 10,
        note: '王继恩借残诏酒渍狡辩，语声虽急却未吐实——似仍在隐瞒传召内情。',
      },
    },
    {
      id: 'c-shen-gate', pair: ['s4', 'ev-gate'], speakerNpcId: 'shen', revisedSlipId: 's4', action: 'COUNTER_ACCUSE', accuseNpcId: 'jia',
      newSummary: '奉王府私令提前换钥',
      newText: '“簿子骗不了人……提前换门钥不是兵部的令，是贾长史派人送来的私令，连拦太医也是同一道令。”',
      coreFacts: '承认更漏簿做不了假，推翻“兵部常规换防”的说法，指认提前换东华门钥匙与拦阻太医出同一道晋王府私令，送令之人正是贾琰（贾长史）手下。',
      fallbackDialogue: '沈校尉嘴唇发抖：“大人饶命！门簿上写得明白——提前换钥、拦下太医，都是贾长史的人亥时前送来的私令！”',
      crackDelta: 32, unlockFacts: ['d_truth'], note: '沈校尉改口：换门钥、拦太医都出自贾琰的私令。',
    },
    {
      id: 'c-jia-shen4', pair: ['j4', 'w4'], speakerNpcId: 'jia', revisedSlipId: 'j4', action: 'REVISE_ALIBI',
      newSummary: '在偏殿见到王继恩',
      newText: '“……王继恩不是来王府叩门，是在偏殿阶下找到殿下的。”',
      coreFacts: '面对王继恩亮出的皇后手谕残角（证明其刚出殿门便在雪道被拦），推翻此前“晋王在王府等王继恩叩门才知驾崩”的说法，被迫改口承认王继恩当夜其实是在宫中偏殿阶下找到晋王的。',
      fallbackDialogue: '贾琰眼神闪烁：“是我记错了——王继恩那夜是在偏殿外找到殿下的，不是去王府叩门。”',
      crackDelta: 28, unlockFacts: ['a_truth'], note: '贾琰改口：晋王子时在宫中偏殿，而非王府。',
    },
    {
      id: 'c-jia-gate4', pair: ['j4', 'ev-gate'], speakerNpcId: 'jia', revisedSlipId: 'j4', action: 'REVISE_ALIBI',
      newSummary: '子时殿下仍在宫中',
      newText: '“门簿上没有殿下出宫的记录……殿下子时确实还在宫中。”',
      coreFacts: '在东华门更漏簿面前无法抵赖，只能勉强改口承认到了子时晋王确实依然留在宫中，未曾出宫回府。',
      fallbackDialogue: '贾琰盯着门簿看了许久，低声道：“子时……殿下确实还在宫里。”',
      crackDelta: 26, unlockFacts: ['a_truth'], note: '贾琰改口：子时晋王仍在宫中。',
    },
    {
      id: 'c-shen-wang', pair: ['s2', 'w1'], speakerNpcId: 'wang', revisedSlipId: 'w1', action: 'REVISE_ALIBI',
      newSummary: '看见王府亲随拦太医',
      newText: '“老奴……确实看见晋王府的亲随抬手让太医候着，老奴不敢多嘴。”',
      coreFacts: '改口不再装作全然不知廊外动静，承认当夜看见晋王府的亲随拦阻太医入殿，解释自己一介低微内侍不敢插嘴过问。',
      fallbackDialogue: '王继恩偷看了沈校尉一眼，小声改口：“太医确实来过，是晋王府的亲随不让进，老奴一个奴婢哪敢拦？”',
      crackDelta: 18, unlockFacts: [], note: '王继恩改口：拦太医的是晋王府亲随。',
    },
  ],
  bonusContradictions: [
    // 补充逻辑规则：贾琰（屏风后烛影只是官家托付、晋王推辞）× 王继恩密档（娘娘手谕召皇子德芳）或已改口的王继恩 w2（窗缝亲见晋王握柱斧出屏风）
    {
      id: 'b-zhuying-j2',
      pair: ['j2', 'w4'],
      altPairs: [
        {
          pair: ['j2', 'w2'],
          requiresRules: ['c-wang-axe'],
          dialogueOverride:
            '王继恩隔着窗缝看得模模糊糊罢了！殿下在屏风后确曾触过柱斧、神色仓皇地走出来，可那不过是官家病势骤急，殿下失措起身罢了！',
          coreFactsOverride:
            '被王继恩改口供出窗缝亲见晋王握柱斧出屏风的证词正面戳穿，被迫承认屏风后并非平和谦让离席、晋王确持柱斧仓皇出屏风，绝不提及未出示的手谕或无关人等。',
        },
      ],
      speakerNpcId: 'jia',
      revisedSlipId: 'j2',
      action: 'REVISE_ALIBI',
      newSummary: '屏风后并非平和托付，殿中确起仓皇变故',
      newText:
        '“……娘娘手谕召的竟是德芳皇子，并非托付晋王！卑职不再粉饰——屏风后烛影晃动时殿中确有仓皇争执与器物磕碰之声，绝非寻常酒酣谦让！”',
      coreFacts:
        '被娘娘手谕直召皇子德芳戳穿官家托付晋王之说，被迫承认屏风后并非平和酒酣谦让，殿中确起仓皇变故。',
      fallbackDialogue:
        '手谕残角既写明召德芳皇子，卑职再辩“酒酣托付”也圆不过去了！亥时初屏风后烛影摇晃，殿中确生急变，绝非寻常推辞离席！',
      crackDelta: 20,
      unlockFacts: ['a_truth'],
      note: '贾琰粉饰烛影为“酒酣谦让”的说辞被戳穿，承认屏风后确起仓皇变故。',
    },
  ],
  facts: [
    {
      id: 'A', question: '亥时二刻之后，晋王是否离开了皇宫？',
      initialVersionIds: ['a_official'],
      versions: [
        { id: 'a_official', text: '晋王已出宫回府（贾琰原话）', isTruth: false, isOfficial: true },
        { id: 'a_truth', text: '晋王当夜没有出宫，留在宫中偏殿', isTruth: true },
      ],
      history: [
        { book: '《宋史》', versionId: null, note: '未载' },
        { book: '《续湘山野录》', versionId: 'a_truth', note: '“是夕，太宗留宿禁内”' },
        { book: '《涑水记闻》', versionId: 'a_official', note: '王继恩“径趋开封府召晋王”，暗示晋王在宫外' },
      ],
    },
    {
      id: 'B', question: '那柄柱斧最后在谁手里？',
      initialVersionIds: ['b_official'],
      versions: [
        { id: 'b_official', text: '晋王从未碰过柱斧（贾琰原话）', isTruth: false, isOfficial: true },
        { id: 'b_scapegoat', text: '柱斧交给了王继恩，是他失手落雪', isTruth: false, scapegoat: true },
        { id: 'b_truth', text: '晋王曾亲手握着柱斧', isTruth: true },
      ],
      history: [
        { book: '《宋史》', versionId: null, note: '未载' },
        { book: '《续湘山野录》', versionId: 'other', note: '记为“帝引柱斧戳雪”，是太祖自己持斧' },
        { book: '《涑水记闻》', versionId: null, note: '未载' },
      ],
    },
    {
      id: 'C', question: '宋皇后原本要召谁入宫？',
      initialVersionIds: ['c_official'],
      versions: [
        { id: 'c_official', text: '召皇子入宫，王继恩雪深走错去了晋王府（王继恩原话）', isTruth: false, isOfficial: true },
        { id: 'c_truth', text: '召的是皇子德芳，王继恩被晋王府亲随拦下', isTruth: true },
      ],
      history: [
        { book: '《宋史》', versionId: null, note: '未载' },
        { book: '《续湘山野录》', versionId: null, note: '未载' },
        { book: '《涑水记闻》', versionId: 'c_truth', note: '记为宋后使王继恩召皇子德芳，继恩径趋开封府召晋王' },
      ],
    },
    {
      id: 'D', question: '是谁下令提前换东华门钥、拦下太医？',
      initialVersionIds: ['d_official'],
      versions: [
        { id: 'd_official', text: '兵部常规换防，没人特别下令（沈校尉原话）', isTruth: false, isOfficial: true },
        { id: 'd_truth', text: '贾琰以晋王府私令安排', isTruth: true },
      ],
      history: [
        { book: '《宋史》', versionId: null, note: '未载' },
        { book: '《续湘山野录》', versionId: null, note: '未载' },
        { book: '《涑水记闻》', versionId: null, note: '未载（本卷演绎情节）' },
      ],
    },
  ],
  endings: {
    truth: {
      stamp: '直笔\n存信', grade: '甲等 · 直笔存信', title: '烛影实录，秘阁存真', artKey: 'end_truth',
      body: '你把当夜四件事一一写明：晋王未曾出宫、亲手握过柱斧，皇后原召皇子德芳，宫门与太医都被王府私令拦下。官修实录不敢用，你便把这份对勘记录封进秘阁复本。',
      aftermath: '正史最终只留下“帝崩于万岁殿”一句。可你留下的这份底稿，让后世读《续湘山野录》与《涑水记闻》的人，知道那道缝隙里藏着什么。',
    },
    curved: {
      stamp: '曲笔\n定本', grade: '乙等 · 罗生门结局', title: '你盖印的，便是正史', artKey: 'end_official',
      body: '真相你已查到大半，落笔时却写下了最体面的版本：兄终弟及，雪夜托孤，晋王推辞至诚。朱印落下，贾琰拱手称谢。',
      aftermath: '三日后，王继恩升了官，沈校尉调离京城。你手里明明握着门簿和残诏——史书记下的，从来只是有人愿意留下的那一句。',
    },
    scapegoat: {
      stamp: '孤臣\n代过', grade: '乙等 · 替罪羊结局', title: '内侍擅旨，一人担罪', artKey: 'end_scapegoat',
      body: '你采信了贾琰的改口，把柱斧落雪、传召失误全算在王继恩头上。案卷合上，皇家体面得以保全。',
      aftermath: '王继恩被押走前回头冷笑：“大人信了王府的话。可那夜换东华门钥匙的手令，是老奴一个太监签得动的吗？”',
    },
    sealed: {
      stamp: '残卷\n封存', grade: '丙等 · 千古悬案', title: '三缄其口，烛影成谜', artKey: 'end_sealed',
      body: '烛火燃尽，你能写下的只有“遥见烛影，闻柱斧戳雪声”。多数疑点只能记为存疑，卷宗就此封存。',
      aftermath: '提示：先用“雪地柱斧印痕”去对贾琰在亥时二刻的说法，看他会把锅甩给谁。',
    },
    partial: {
      stamp: '疑云\n未尽', grade: '乙等 · 半部实录', title: '孤证难圆，勉强成卷', artKey: 'end_truth',
      body: '你查实了一部分真相，另一部分仍只能沿用各方说法。卷宗落印归档，朝野间对那夜的议论却没有停。',
      aftermath: '提示：被同伙当面指认的人，口风会骤松；撬开袖中密档，往往就差这一步。',
    },
  },
};

/** 首页卷宗目录 */
export interface CaseCatalogCard {
  id: string;
  orderLabel: string;
  title: string;
  eraTag: string;
  eraYear: number;
  category: 'yiding' | 'chaotang' | 'junxian' | 'baiguan';
  playable: boolean;
  difficultyTier?: DifficultyTier;
  /** 卷宗上架日期（YYYY-MM-DD），用于首页分类标签与卡片的「未玩新卷」小红点提示 */
  addedAt?: string;
  custom?: boolean;
}

export const CASE_CATALOG: CaseCatalogCard[] = [
  { id: 'zhuying-fusheng', orderLabel: '秘档 · 壹', title: '烛影斧声', eraTag: '北宋 · 开宝九年', eraYear: 976, category: 'yiding', playable: true, difficultyTier: 1 },
  { id: 'shiwuguan', orderLabel: '公案 · 壹', title: '十五贯', eraTag: '明 · 苏州无锡', eraYear: 1430, category: 'baiguan', playable: false, difficultyTier: 1 },
  { id: 'hongwan', orderLabel: '秘档 · 贰', title: '红丸案', eraTag: '明 · 泰昌元年', eraYear: 1620, category: 'yiding', playable: false, difficultyTier: 2 },
  { id: 'custom-case', orderLabel: '自拟卷宗', title: '自定义公案', eraTag: '任选史料疑案', eraYear: 0, category: 'baiguan', playable: false, custom: true },
];
