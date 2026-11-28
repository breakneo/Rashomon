import type { CaseDefinition } from '../engine/types';

/**
 * 卷宗壹：《烛影斧声 · 崇政殿夜雪》
 * 历史底本：北宋文莹《续湘山野录》× 司马光《涑水记闻》× 李焘《续资治通鉴长编》×《宋史》
 * 玩家身份：实录院修撰（起居郎），奉命勘校《太祖实录》当夜残卷，对质三方证言。
 */
export const ZHUYING_CASE: CaseDefinition = {
  id: 'zhuying-fusheng',
  orderLabel: '卷宗壹',
  title: '烛影斧声',
  eraLine: '北宋 · 开宝九年十月十九夜 · 东京万岁殿',
  subtitle: '史馆勘实录 · 崇政殿夜雪谜案',
  playerRole: '实录院执笔史官',
  introQuote:
    '大雪封宫，先帝晏驾于万岁殿。史馆奉命修撰《太祖实录》，案头却摆着三份互相抵牾的当夜证言。你仅有五轮对质机会——落印之前，切莫轻信任何一句体面圆谎。',
  openingLines: [
    '北宋 · 开宝九年 · 十月十九夜',
    '大雪封宫，万岁殿烛影忽暗，殿外但闻玉斧戳雪之声',
    '次日先帝骤崩，三方口述各执一词——今夜由你执笔，勘定《太祖实录》',
  ],
  bgmTheme: 'snow-palace',
  bgmTitle: '《汴京雪夜 · 羽调古琴》',
  historicalIntro:
    '公元 976 年（北宋开宝九年）十月十九日夜，宋太祖赵匡胤与弟晋王赵光义于万岁殿屏退左右饮酒，次日凌晨太祖骤然驾崩，晋王即位为宋太宗。由于正史讳莫如深，而宋代私家笔记与官修史书各执一词，“烛影斧声”成为中国历史上最具代表性的“罗生门”悬案。',
  historicalRecords: [
    {
      id: 'rec-songshi',
      bookTitle: '《宋史 · 太祖本纪》',
      authorEra: '元 · 脱脱等官修',
      stanceLabel: '正史留白',
      excerpt: '“（开宝九年十月）癸丑夕，帝崩于万岁殿，年五十。”',
      modernNote:
        '官修正史仅以十二字带过先帝之死，不写病因、不记在场者，留下了长达千年的历史空白。',
    },
    {
      id: 'rec-xiangshan',
      bookTitle: '《续湘山野录》',
      authorEra: '北宋 · 僧文莹 撰',
      stanceLabel: '烛影斧声之源',
      excerpt:
        '“遥见烛影下，太宗时或避席，有不可胜之状。饮讫，禁漏三鼓，殿雪已数寸，帝引柱斧戳雪，顾太宗曰：‘好做，好做！’遂解带就寝，鼻息如雷霆。是夕，太宗留宿禁内，将五鼓，周庐者寂无所闻，帝已崩矣。”',
      modernNote:
        '最早勾勒出“烛影”“柱斧戳雪”的戏剧画面。支持太宗者视之为托孤谦辞，质疑者却从中读出了剑拔弩张的惊变。',
    },
    {
      id: 'rec-sushui',
      bookTitle: '《涑水记闻》',
      authorEra: '北宋 · 司马光 撰',
      stanceLabel: '内侍擅改懿旨',
      excerpt:
        '“太祖初晏驾，时已四鼓，孝章宋后使内侍都知王继恩召皇子德芳。继恩以太祖传国晋王之志素定，乃不诣德芳，径趋开封府召晋王……后见晋王愕然，遽呼官家曰：‘吾母子之命，皆托于官家！’”',
      modernNote:
        '司马光直指宋皇后原本急召皇子赵德芳，是王继恩擅改传召径赴晋王府——这也是本卷「王继恩袖中密档」与三方互咬的直接史料依据。',
    },
    {
      id: 'rec-changbian',
      bookTitle: '《续资治通鉴长编》',
      authorEra: '南宋 · 李焘 撰',
      stanceLabel: '众说并存 · 罗生门注脚',
      excerpt:
        '“李焘并采《实录》《野录》《记闻》诸说，叹其互有抵牾，盖当时禁中事秘，传闻异辞，难执一端。”',
      modernNote:
        '同一雪夜，正史、野史、朝臣笔记彼此矛盾却又各有逻辑。正因没有全知视角，才构成真正的《罗生门》。',
    },
  ],
  maxRounds: 5,
  timeSlots: [
    { label: '戌时三刻', caption: '宣诏入殿' },
    { label: '亥时初刻', caption: '屏风烛影' },
    { label: '亥时二刻', caption: '玉斧戳雪' },
    { label: '子时初刻', caption: '秘不发丧' },
  ],
  npcs: [
    {
      id: 'jia',
      name: '贾琰',
      title: '晋王府长史',
      shortDesc: '代晋王校定起居注的心腹幕僚，言辞滴水不漏',
      portraitVariant: 'scholar',
      accentColor: '#9e4a2b',
      secretMotive: '替晋王隐瞒亥时二刻滞留宫禁、接触玉斧及提前接管东华门布防的实情',
      initialCrack: 22,
      initialGuard: 52,
      secretSlipId: 'j4',
      secretUnlockSummary: '承认暗布换防',
      secretUnlockText: '“王爷早料宫中有变，戌时便密嘱东华门留一道暗门，原是为了防秦王作乱！”',
      confessText:
        '贾琰脸色骤白，拂袖退后半步：“……罢了！玉斧松烟墨确是晋王殿下扶斧所沾，东华门亦早有安排。可大人须想清楚——今上已登大宝，你笔下若不留体面，这实录谁敢用印？”',
    },
    {
      id: 'wang',
      name: '王继恩',
      title: '御前内侍',
      shortDesc: '当夜侍立廊外、擅改皇后传召直奔晋王府的关键人物',
      portraitVariant: 'eunuch',
      accentColor: '#3d6b66',
      secretMotive: '私押新君擅改宋皇后宣召秦王之懿旨，既怕旧事败露又怕被王府过河拆桥',
      initialCrack: 30,
      initialGuard: 62,
      secretSlipId: 'w4',
      secretUnlockSummary: '交出袖中半截懿旨',
      secretUnlockText:
        '“王府既把锅甩给老奴，老奴也不瞒大人了！这是宋皇后手谕残角——娘娘原本急召的是秦王德芳，是晋王府的人早堵在廊口拦了老奴的去路！”',
      confessText:
        '王继恩扑通跪地，颤声道：“老奴也是为了活命！娘娘确实命我去宣秦王，可走出殿门便见晋王府亲随守在雪地里……老奴哪敢不顺水推舟？”',
    },
    {
      id: 'shen',
      name: '沈校尉',
      title: '殿前宿卫',
      shortDesc: '当夜值守万岁殿外与东华门的禁军校尉，畏罪吞吐',
      portraitVariant: 'guard',
      accentColor: '#4c5c75',
      secretMotive: '当夜私接上官密令拦阻太医入殿、提前更换东华门钥，生怕牵连九族',
      initialCrack: 24,
      initialGuard: 48,
      secretSlipId: 's4',
      secretUnlockSummary: '吐露密令来源',
      secretUnlockText:
        '“卑职招了！亥时未到，便有人持晋王府私印手令命我拦住太医、锁死东华门——那手令墨迹尚新，正是贾长史的笔迹！”',
      confessText:
        '沈校尉摘下头盔叩首：“卑职不过奉命行事！亥时二刻不仅有人折返偏殿，东华门钥更是提前半个时辰就被贾长史派人换了！”',
    },
  ],
  slips: [
    {
      id: 'j1',
      npcId: 'jia',
      timeIndex: 0,
      timeLabel: '戌时三刻',
      version: 1,
      icon: '🕯️',
      summary: '奉密诏独饮对谈',
      originalText: '“官家亲召晋王入万岁殿对饮，屏退左右乃是先帝圣意，王府绝无逾矩。”',
      currentText: '“官家亲召晋王入万岁殿对饮，屏退左右乃是先帝圣意，王府绝无逾矩。”',
    },
    {
      id: 'j2',
      npcId: 'jia',
      timeIndex: 1,
      timeLabel: '亥时初刻',
      version: 1,
      icon: '🍶',
      summary: '兄长托孤、谦辞离席',
      originalText: '“屏风后烛影摇晃，不过是官家酒酣托付社稷，晋王惶恐离席谦辞罢了。”',
      currentText: '“屏风后烛影摇晃，不过是官家酒酣托付社稷，晋王惶恐离席谦辞罢了。”',
    },
    {
      id: 'j3',
      npcId: 'jia',
      timeIndex: 2,
      timeLabel: '亥时二刻',
      version: 1,
      icon: '❄️',
      summary: '空手踏雪出宫回府',
      originalText: '“亥时二刻晋王已空手踏雪出东华门回府，从始至终未曾碰过那柄玉斧！”',
      currentText: '“亥时二刻晋王已空手踏雪出东华门回府，从始至终未曾碰过那柄玉斧！”',
    },
    {
      id: 'j4',
      npcId: 'jia',
      timeIndex: 3,
      timeLabel: '子时初刻',
      version: 1,
      icon: '🚪',
      summary: '闻内侍叩门方知驾崩',
      originalText: '“直至子时王继恩急叩王府大门，晋王方惊闻兄长晏驾，此前一直在府静候。”',
      currentText: '“直至子时王继恩急叩王府大门，晋王方惊闻兄长晏驾，此前一直在府静候。”',
    },
    {
      id: 'w1',
      npcId: 'wang',
      timeIndex: 0,
      timeLabel: '戌时三刻',
      version: 1,
      icon: '🌨️',
      summary: '侍立廊外未敢窥视',
      originalText: '“老奴缩在风雪回廊里，只听殿内举杯低语，按宫规绝不敢偷窥半眼。”',
      currentText: '“老奴缩在风雪回廊里，只听殿内举杯低语，按宫规绝不敢偷窥半眼。”',
    },
    {
      id: 'w2',
      npcId: 'wang',
      timeIndex: 1,
      timeLabel: '亥时初刻',
      version: 1,
      icon: '🪓',
      summary: '闻柱斧戳雪两声',
      originalText: '“遥见窗纸上有人影离席避让，紧接着便听见玉斧戳地两声，官家说‘好做’。”',
      currentText: '“遥见窗纸上有人影离席避让，紧接着便听见玉斧戳地两声，官家说‘好做’。”',
    },
    {
      id: 'w3',
      npcId: 'wang',
      timeIndex: 2,
      timeLabel: '亥时二刻',
      version: 1,
      icon: '🏃',
      summary: '雪深路滑径赴晋王府',
      originalText: '“宋皇后命老奴宣皇子入宫，奈何雪深路滑走错岔道，老奴便径直去了晋王府。”',
      currentText: '“宋皇后命老奴宣皇子入宫，奈何雪深路滑走错岔道，老奴便径直去了晋王府。”',
    },
    {
      id: 'w4',
      npcId: 'wang',
      timeIndex: 3,
      timeLabel: '子时初刻',
      version: 1,
      icon: '🔒',
      summary: '袖中密档（防备未破）',
      originalText: '王继恩紧护袖口，拒不交出当夜皇后手谕。',
      currentText: '王继恩紧护袖口，拒不交出当夜皇后手谕。',
      locked: true,
      unlockHint: '需设法令他人反咬动摇王继恩，将其防备降至 40 以下方可松口',
    },
    {
      id: 's1',
      npcId: 'shen',
      timeIndex: 0,
      timeLabel: '戌时三刻',
      version: 1,
      icon: '🛡️',
      summary: '晋王仪仗早被遣散',
      originalText: '“戌时三刻我在东华门值守，亲眼见晋王仪仗已被悄然遣散大半，只留亲随。”',
      currentText: '“戌时三刻我在东华门值守，亲眼见晋王仪仗已被悄然遣散大半，只留亲随。”',
    },
    {
      id: 's2',
      npcId: 'shen',
      timeIndex: 1,
      timeLabel: '亥时初刻',
      version: 1,
      icon: '🩺',
      summary: '太医被拦在回廊之外',
      originalText: '“大雪灌耳听不清殿内言辞，唯见太医急匆匆赶来，却被上官死令拦在廊外。”',
      currentText: '“大雪灌耳听不清殿内言辞，唯见太医急匆匆赶来，却被上官死令拦在廊外。”',
    },
    {
      id: 's3',
      npcId: 'shen',
      timeIndex: 2,
      timeLabel: '亥时二刻',
      version: 1,
      icon: '👣',
      summary: '雪地酒气人影折返偏殿',
      originalText: '“亥时二刻雪地脚印凌乱，有个满身酒气的高大身影并未出宫，反而折返进了偏殿。”',
      currentText: '“亥时二刻雪地脚印凌乱，有个满身酒气的高大身影并未出宫，反而折返进了偏殿。”',
    },
    {
      id: 's4',
      npcId: 'shen',
      timeIndex: 3,
      timeLabel: '子时初刻',
      version: 1,
      icon: '🗝️',
      summary: '称按例换防东华门钥',
      originalText: '“子时前东华门换防交接一切照旧，卑职只奉兵部常规手令办事，不知内情。”',
      currentText: '“子时前东华门换防交接一切照旧，卑职只奉兵部常规手令办事，不知内情。”',
    },
  ],
  evidences: [
    {
      id: 'ev-axe',
      title: '雪地玉斧印痕',
      shortLabel: '斧柄沾晋王府松烟墨',
      icon: '🪓',
      detail: '万岁殿檐下深雪留有柱斧柄端暗纹，且斧柄处拭出晋王府专用的徽州松烟墨迹。',
      contradictsSlipIds: ['j3', 'w2'],
    },
    {
      id: 'ev-gate',
      title: '东华门更漏簿',
      shortLabel: '亥时至子时无出宫签押',
      icon: '📜',
      detail: '宫门值守底簿明载：亥时二刻至子时初刻之间，东华门并无晋王出宫放行签押，且门钥提前半个时辰更换。',
      contradictsSlipIds: ['j3', 'j4', 's4'],
    },
    {
      id: 'ev-edict',
      title: '未钤御宝残诏',
      shortLabel: '传位人名处被酒渍浸透',
      icon: '🏮',
      detail: '御案残纸墨迹未干，末尾未盖传国玉玺，最关键的受诏皇子名讳处恰被翻倒的酒水浸透晕开。',
      contradictsSlipIds: ['j2', 'w3'],
    },
  ],
  contradictions: [
    {
      id: 'c-jia-axe',
      pair: ['j3', 'ev-axe'],
      targetNpcId: 'jia',
      revisedSlipId: 'j3',
      isCore: true,
      defaultAction: 'COUNTER_ACCUSE',
      accuseTargetNpcId: 'wang',
      newSummary: '改口：曾扶玉斧转交王继恩',
      newText:
        '“……好，松烟墨确是殿下扶起滑落玉斧时所沾！可殿下顺手就交给了王继恩收存，斧印为何落在雪里，大人该去问那老太监！”',
      fallbackDialogue:
        '贾琰眸光一沉，冷笑反击：“好一个细心史官！松烟墨确是殿下扶起玉斧时所沾，但转手便交给了王继恩——斧子落雪，必是那内侍慌乱失手！”',
      crackDelta: 32,
      guardDelta: 16,
    },
    {
      id: 'c-jia-gate',
      pair: ['j3', 'ev-gate'],
      targetNpcId: 'jia',
      revisedSlipId: 'j3',
      isCore: true,
      defaultAction: 'REVISE_ALIBI',
      newSummary: '改口：留在偏殿醒酒未出宫',
      newText:
        '“更漏簿无签押，乃因殿下不胜酒力，亥时二刻暂歇偏殿醒酒，并未即刻出东华门！”',
      fallbackDialogue:
        '贾琰额角渗汗，强作镇定：“大人拿着一本破门簿就想兴师问罪？殿下当夜不胜酒力，留在偏殿暂歇醒酒，自然没出东华门！”',
      crackDelta: 30,
      guardDelta: 18,
    },
    {
      id: 'c-jia-shen-return',
      pair: ['j3', 's3'],
      targetNpcId: 'jia',
      revisedSlipId: 'j3',
      isCore: true,
      defaultAction: 'COUNTER_ACCUSE',
      accuseTargetNpcId: 'wang',
      newSummary: '改口：折返偏殿系应内侍之请',
      newText:
        '“沈校尉看清了吗？殿下折返偏殿，分明是王继恩半路拦驾、哭求殿下留步主持大局！”',
      fallbackDialogue:
        '贾琰拂袖冷哼：“沈校尉只见其一！殿下确实折返偏殿，可那是王继恩在雪地里死死拦住殿下，苦求留步！”',
      crackDelta: 28,
      guardDelta: 14,
    },
    {
      id: 'c-jia-edict',
      pair: ['j2', 'ev-edict'],
      targetNpcId: 'jia',
      revisedSlipId: 'j2',
      isCore: true,
      defaultAction: 'REVISE_ALIBI',
      newSummary: '改口：先帝病重未及钤印',
      newText:
        '“先帝口谕已明，残诏未及盖宝乃因病发仓促、酒盏打翻所致，绝非假托！”',
      fallbackDialogue:
        '贾琰脸色微僵：“口谕胜于空纸！先帝当时手颤打翻酒盏才未及盖宝，大人莫要借半张残纸生事！”',
      crackDelta: 26,
      guardDelta: 15,
    },
    {
      id: 'c-wang-edict',
      pair: ['w3', 'ev-edict'],
      targetNpcId: 'wang',
      revisedSlipId: 'w3',
      isCore: true,
      defaultAction: 'COUNTER_ACCUSE',
      accuseTargetNpcId: 'jia',
      newSummary: '改口：廊口被王府亲随拦路',
      newText:
        '“并非雪深走错！老奴刚出门就被晋王府亲随拦在雪道上，硬把老奴‘请’去了晋王府！”',
      fallbackDialogue:
        '王继恩声音发颤：“大人明鉴！哪有什么雪深迷路——是贾长史派出的王府亲随早堵在宫道口，老奴不往晋王府走，当夜就得横尸雪里！”',
      crackDelta: 34,
      guardDelta: -10,
    },
    {
      id: 'c-shen-gate',
      pair: ['s4', 'ev-gate'],
      targetNpcId: 'shen',
      revisedSlipId: 's4',
      isCore: true,
      defaultAction: 'COUNTER_ACCUSE',
      accuseTargetNpcId: 'jia',
      newSummary: '改口：奉王府密令提前换钥',
      newText:
        '“更漏簿骗不了人……子时前提前半个时辰换门钥，并非兵部常规，是贾长史派人送来的密令！”',
      fallbackDialogue:
        '沈校尉嘴唇发抖，终于松口：“大人饶命！更漏簿铁证如山，卑职不敢再瞒——那道提前换门钥、拦阻太医的死令，正是贾长史的人亥时前送来的！”',
      crackDelta: 38,
      guardDelta: -8,
    },
    {
      id: 'c-wang-jia-visit',
      pair: ['j4', 'w3'],
      targetNpcId: 'jia',
      revisedSlipId: 'j4',
      isCore: true,
      defaultAction: 'REVISE_ALIBI',
      newSummary: '改口：实乃宫内偏殿相见',
      newText:
        '“王继恩确未跑去王府——而是在偏殿阶下寻着了正在醒酒的晋王殿下！”',
      fallbackDialogue:
        '贾琰眼神闪烁，连忙圆场：“笔误、笔误！王继恩那夜惊慌失措，其实是在偏殿外头寻着了暂歇的殿下，并非回府叩门！”',
      crackDelta: 28,
      guardDelta: 12,
    },
    {
      id: 'c-shen-wang-doctor',
      pair: ['s2', 'w1'],
      targetNpcId: 'wang',
      revisedSlipId: 'w1',
      isCore: false,
      defaultAction: 'REVISE_ALIBI',
      newSummary: '改口：曾见有人摆手拦太医',
      newText:
        '“老奴确实听见廊外有脚步声，隐约瞧见晋王亲随摆手让太医候着，老奴不敢多嘴。”',
      fallbackDialogue:
        '王继恩偷瞄了沈校尉一眼，小声改口：“……太医确实来过，是有人摆手不让进，老奴一个奴婢哪敢拦？”',
      crackDelta: 22,
      guardDelta: -6,
    },
  ],
  verdictOptions: [
    {
      id: 'record-truth',
      label: '秉直笔录秘档（直书疑点与三方隐情）',
      subtitle: '不徇王府体面，按对质铁证将雪夜变故如实封入秘阁复本',
      stampText: '直笔存信',
    },
    {
      id: 'record-official',
      label: '依王府口径定稿（兄终弟及、雪夜托孤）',
      subtitle: '采信体面版本盖印定案，安抚新朝，将未解暗线埋入大雪',
      stampText: '曲笔定本',
    },
    {
      id: 'blame-eunuch',
      label: '归咎内侍擅旨（定王继恩违诏乱命）',
      subtitle: '保全皇室颜面，将当夜所有失常推给王继恩一人担责',
      stampText: '孤臣代过',
    },
  ],
};

/** 首页三卷目录展示数据（含历史文献预告） */
export interface CaseCatalogCard {
  id: string;
  orderLabel: string;
  title: string;
  eraTag: string;
  sourceBook: string;
  teaser: string;
  playable: boolean;
  bgmTitle: string;
}

export const CASE_CATALOG: CaseCatalogCard[] = [
  {
    id: 'zhuying-fusheng',
    orderLabel: '卷宗壹',
    title: '烛影斧声',
    eraTag: '北宋 · 开宝九年夜雪',
    sourceBook: '《续湘山野录》×《涑水记闻》×《宋史》',
    teaser: '先帝骤崩万岁殿，史官秉烛对质晋王幕僚、御前内侍与禁军宿卫。',
    playable: true,
    bgmTitle: '《汴京雪夜 · 羽调古琴》',
  },
  {
    id: 'shiwuguan',
    orderLabel: '卷宗贰',
    title: '十五贯 · 错斩崔宁',
    eraTag: '南宋 · 临安雨夜',
    sourceBook: '冯梦龙《醒世恒言》× 宋元公案话本',
    teaser: '一句戏言牵出命案，三方各藏半句真话，稍有偏信便是千古冤狱。',
    playable: false,
    bgmTitle: '《临安夜雨 · 商调琵琶》',
  },
  {
    id: 'hongwan',
    orderLabel: '卷宗叁',
    title: '红丸迷局',
    eraTag: '明末 · 泰昌元年乾清宫',
    sourceBook: '《明史》× 东林 / 浙党奏疏实录',
    teaser: '两枚红丸夺天子性命，御医、鸿胪寺丞与近侍党争互撕，众口铄金。',
    playable: false,
    bgmTitle: '《深宫秋漏 · 徵调箫鼓》',
  },
];
