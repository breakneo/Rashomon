import { describe, it, expect } from 'vitest';
import { PLAYABLE_CASES, ZHUYING_CASE } from '../src/cases';
import { applyClash, buildLocalProposal, createInitialGameState, factStatus, resolveVerdict } from '../src/engine/gameReducer';
import type { CaseDefinition, GameState } from '../src/engine/types';
import { bindCaseAssets, buildAssetPoolFromCases, sanitizeAssetPool } from '../server/assetPoolCore.mjs';
import { loadServerAssetPool } from '../server/serverAssetPool.mjs';
import { validateCaseGraph } from '../server/caseValidator.mjs';
import { createGenerateRateLimiter } from '../server/rateLimiter.mjs';
import { ANCIENT_CHINA_GENRE, checkPromptGenreCompliance } from '../server/genreConfig.mjs';
import { generateCustomCase } from '../server/caseGeneratorCore.mjs';
import { buildMessages } from '../server/clashCore.mjs';
import { computeRecordRankScore, extractShortGrade } from '../src/services/caseRecordsStore';

function makeMockPhaseResponses() {
  const blueprint = {
    title: '汴河沉银案',
    eraLine: '北宋 · 嘉祐三年秋 · 汴河码头',
    eraSetting: '北宋嘉祐三年东京汴河',
    playerRole: '开封府复勘推官',
    interrogatorRole: '开封府夜审推官',
    caseBookTitle: '《开封府漕银勘卷》',
    mission: '查清漕船沉没的四个关键疑点，决定如何上奏朝廷。',
    briefingSummary: '嘉祐三年秋夜大雾，押运十万两赈灾漕银的官船离奇沉没于汴河。押运巡检、船行东家与水手头目各执一词。',
    verdictLead: '天明前须呈递开封府定谳卷宗，每条疑点皆由你执笔落印。',
    backdropKey: 'c2_open_1',
    bgmTheme: 'rain-alley',
    openingShots: [
      { artKey: 'c2_open_1', caption: '北宋嘉祐三年，大雾锁汴河。' },
      { artKey: 'c2_open_2', caption: '十万两赈灾官银随船沉入河底，唯有船底一块松动木塞浮上水面。' },
      { artKey: 'c2_open_3', caption: '三份证词彼此相咬，今夜由你执笔勘明真伪。' },
    ],
    timeSlots: [
      { label: '戌时二刻', clock: '约 20:30', caption: '验银封舱', artKey: 'c2_slot_0' },
      { label: '亥时初刻', clock: '约 21:00', caption: '雾起离岸', artKey: 'c2_slot_1' },
      { label: '亥时三刻', clock: '约 21:45', caption: '舱底进水', artKey: 'c2_slot_2' },
      { label: '子时初刻', clock: '约 23:00', caption: '岸边点验', artKey: 'c2_slot_3' },
    ],
    npcs: [
      {
        id: 'n1',
        name: '周巡检',
        title: '押运巡检',
        shortDesc: '负责押运漕银的武官，坚称沉船系暗礁所致',
        historical: false,
        portraitKey: 'npc_shen',
        initialCrack: 15,
        initialGuard: 55,
        secretMotive: '早与船东合谋调包官银并凿沉空船灭迹',
        confessFacts: ['a_truth', 'b_truth', 'd_truth'],
      },
      {
        id: 'n2',
        name: '钱东家',
        title: '船行东家',
        shortDesc: '承运官船的富商，表面老实实则城府极深',
        historical: false,
        portraitKey: 'npc_jia',
        initialCrack: 20,
        initialGuard: 60,
        secretMotive: '怕被周巡检推出去顶缸，袖中藏着真实交割账单',
        secretSlipId: 's2_3',
        secretUnlockFacts: ['c_truth'],
        confessFacts: ['c_truth'],
      },
      {
        id: 'n3',
        name: '赵老栓',
        title: '水手头目',
        shortDesc: '驾船二十年的老舵工，对河道暗礁了如指掌',
        historical: false,
        portraitKey: 'c2_npc_zhu',
        initialCrack: 20,
        initialGuard: 48,
        secretMotive: '收了封口银不敢声张，唯恐连累家人',
        confessFacts: ['d_truth'],
      },
    ],
    evidences: [
      { id: 'ev1', title: '带桐油新痕的木塞', shortLabel: '船底木塞并非撞断而是人为拔出', artKey: 'c2_ev_knife', detail: '河面捞起的舱底木塞边缘平整，沾着刚刷不久的桐油，绝非触礁断裂。' },
      { id: 'ev2', title: '码头过秤底簿', shortLabel: '起航前吃水竟轻了三寸', artKey: 'ev_gate', detail: '码头值守记录显示，官船封舱起航时吃水线比满载十万两银锭轻了整整三寸。' },
      { id: 'ev3', title: '湿透的当票残角', shortLabel: '盖有船行私印与巡检花押', artKey: 'ev_edict', detail: '从舵楼缝隙搜出半张油纸包裹的银票收据，背面赫然有巡检与船东双押。' },
    ],
    facts: [
      {
        id: 'A',
        question: '官船起航时，十万两官银是否真在舱内？',
        initialVersionIds: ['a_official'],
        versions: [
          { id: 'a_official', text: '十万两官银封箱满载上船（周巡检原话）', isTruth: false, isOfficial: true },
          { id: 'a_truth', text: '起航前官银已被悄悄调包换作石块', isTruth: true },
        ],
      },
      {
        id: 'B',
        question: '船底木塞究竟是被谁动了手脚？',
        initialVersionIds: ['b_official'],
        versions: [
          { id: 'b_official', text: '大雾触礁撞裂船底（周巡检原话）', isTruth: false, isOfficial: true },
          { id: 'b_scapegoat', text: '钱东家修船偷工减料导致木塞脱落', isTruth: false, scapegoat: true },
          { id: 'b_truth', text: '周巡检亥时亲自下底舱拔掉木塞', isTruth: true },
        ],
      },
      {
        id: 'C',
        question: '钱东家袖中藏着什么关键字据？',
        initialVersionIds: ['c_official'],
        versions: [
          { id: 'c_official', text: '只是寻常修船清单（钱东家原话）', isTruth: false, isOfficial: true },
          { id: 'c_truth', text: '周巡检签押的官银分赃交割账单', isTruth: true },
        ],
      },
      {
        id: 'D',
        question: '水手头目赵老栓为何没在触礁前改道？',
        initialVersionIds: ['d_official'],
        versions: [
          { id: 'd_official', text: '大雾迷失方向来不及转向（赵老栓原话）', isTruth: false, isOfficial: true },
          { id: 'd_truth', text: '该段河道根本无暗礁，他奉周巡检严令不得靠岸', isTruth: true },
        ],
      },
    ],
    starterPair: ['s1_2', 'ev1'],
    starterHint: '先试试：选「周巡检 · 亥时三刻」和物证「带桐油新痕的木塞」，再按“对质”。',
    contradictions: [
      { id: 'r1', pair: ['s1_2', 'ev1'], speakerNpcId: 'n1', revisedSlipId: 's1_2', action: 'COUNTER_ACCUSE', accuseNpcId: 'n2', crackDelta: 30, unlockFacts: ['b_scapegoat'], logicBrief: '周巡检改口称木塞松动是钱东家修船偷工减料' },
      { id: 'r2', pair: ['s2_2', 's1_2'], requiresRules: ['r1'], speakerNpcId: 'n2', revisedSlipId: 's2_2', action: 'COUNTER_ACCUSE', accuseNpcId: 'n1', crackDelta: 20, unlockFacts: ['b_truth'], logicBrief: '钱东家反咬亲见周巡检提灯下底舱拔木塞' },
      { id: 'r3', pair: ['s1_0', 'ev2'], speakerNpcId: 'n1', revisedSlipId: 's1_0', action: 'REVISE_ALIBI', crackDelta: 28, unlockFacts: ['a_truth'], logicBrief: '吃水簿戳穿满载谎言，周巡检改口称半数官银改走陆路' },
      { id: 'r4', pair: ['s3_2', 'ev3'], speakerNpcId: 'n3', revisedSlipId: 's3_2', action: 'COUNTER_ACCUSE', accuseNpcId: 'n1', crackDelta: 30, unlockFacts: ['d_truth'], logicBrief: '赵老栓招认该段无暗礁，系周巡检逼他按原线航行' },
      { id: 'r5', pair: ['s1_1', 's3_0'], speakerNpcId: 'n1', revisedSlipId: 's1_1', action: 'REVISE_ALIBI', crackDelta: 24, unlockFacts: ['a_truth'], logicBrief: '搬箱轻重露馅，周巡检被迫承认箱内混有压舱石' },
      { id: 'r6', pair: ['s2_0', 'ev3'], speakerNpcId: 'n2', revisedSlipId: 's2_0', action: 'COUNTER_ACCUSE', accuseNpcId: 'n1', crackDelta: 28, unlockFacts: ['c_truth'], logicBrief: '当票残角揭破双押，钱东家反指周巡检主谋分赃' },
      { id: 'r7', pair: ['s3_3', 's2_1'], speakerNpcId: 'n3', revisedSlipId: 's3_3', action: 'REVISE_ALIBI', crackDelta: 24, unlockFacts: ['d_truth'], logicBrief: '赵老栓承认收了封口银不敢报官' },
    ],
  };

  const details = {
    historicalIntro: '北宋嘉祐年间汴河漕运繁盛，官银沉船历来是开封府严查重案。本卷为古代公案演绎。',
    historicalRecords: [
      { id: 'rec1', bookTitle: '《开封府提刑录（本卷演绎）》', authorEra: '北宋 · 卷宗笔录', stanceLabel: '官府初报', excerpt: '“嘉祐三年秋雾夜，官船触礁沉于汴河。”', modernNote: '初报全凭押运官一面之词。' },
      { id: 'rec2', bookTitle: '《汴河码头过秤簿（本卷演绎）》', authorEra: '北宋 · 河务实录', stanceLabel: '物证异辞', excerpt: '“封舱起航时吃水轻三寸，异于常载。”', modernNote: '暗指官银起航前已被调包。' },
    ],
    glossary: [
      { term: '巡检', meaning: '宋代掌管巡逻押运与地方治安的武官' },
      { term: '漕银', meaning: '经水路运往京师或灾区的官府税银' },
      { term: '花押', meaning: '古代官吏与商贾在文书上画写的个人签记' },
      { term: '吃水线', meaning: '船身载重后浸入水中的深度标记' },
      { term: '推官', meaning: '宋代府衙专司审理刑狱复勘的佐官' },
    ],
    relatedFigures: [
      { id: 'rel1', name: '包府尹', title: '权知开封府', relationTag: '督办重案', portraitKey: 'c1_rel_taizu', bio: '坐镇开封府，限令天明前查清十万两赈灾漕银去向。' },
      { id: 'rel2', name: '河务主簿', title: '汴河司属官', relationTag: '过秤记簿', portraitKey: 'c3_rel_yang', bio: '亲笔记录当夜官船吃水线，察觉异常后急报开封府。' },
    ],
    npcTexts: {
      n1: { confessText: '周巡检瘫倒叩首：“大人饶命！官银起航前就换成了石块，木塞也是卑职亥时亲手拔的！”', confessFactsSummary: '承认起航前调包官银并亲自下底舱拔掉木塞沉船灭迹。' },
      n2: {
        secretUnlockSummary: '交出双押分赃账单',
        secretUnlockText: '“周巡检既然想让我背黑锅，小人也不藏了！这是他亲手画押的官银交割账单！”',
        confessText: '钱东家颤声招供：“账单上写得明明白白，银子全按周巡检吩咐运进城南暗仓了！”',
        confessFactsSummary: '供出双押交割账单与城南暗仓藏银实情。',
      },
      n3: { confessText: '赵老栓叹气认罪：“那段河根本没有暗礁，周巡检塞了五十两银子逼小的闭嘴！”', confessFactsSummary: '承认河道无暗礁且收受周巡检封口银。' },
    },
    slips: [
      { id: 's1_0', npcId: 'n1', timeIndex: 0, summary: '十万两官银满载封舱', location: '汴河码头', present: ['周巡检', '钱东家'], originalText: '“戌时二刻卑职亲眼盯着二十口银箱搬入底舱，封条完好，绝无差池。”' },
      { id: 's1_1', npcId: 'n1', timeIndex: 1, summary: '银箱沉重需四人合抬', location: '官船甲板', present: ['周巡检', '赵老栓'], originalText: '“起航前每口箱子沉甸甸的，全由健壮兵丁抬稳，怎会轻了分量？”' },
      { id: 's1_2', npcId: 'n1', timeIndex: 2, summary: '大雾触礁撞碎船底', location: '汴河中段', present: ['周巡检', '赵老栓'], originalText: '“亥时三刻浓雾弥漫，船底猛撞暗礁裂开大口，卑职一直在甲板指挥！”' },
      { id: 's1_3', npcId: 'n1', timeIndex: 3, summary: '仓促逃生未带他物', location: '河岸浅滩', present: ['周巡检'], originalText: '“子时卑职拼死游上岸，官印差点都丢了，哪顾得上什么银箱账单。”' },

      { id: 's2_0', npcId: 'n2', timeIndex: 0, summary: '只管出船不碰官银', location: '船行账房', present: ['钱东家'], originalText: '“小人只是租船给官府的买卖人，银箱封验一概没插手，更没签过私押。”' },
      { id: 's2_1', npcId: 'n2', timeIndex: 1, summary: '督促水手按章起航', location: '官船舵楼', present: ['钱东家', '赵老栓'], originalText: '“亥时初小人只在舵楼嘱咐赵老栓小心行船，绝没给过水手半文私银。”' },
      { id: 's2_2', npcId: 'n2', timeIndex: 2, summary: '底舱紧锁无人下去', location: '船舱过道', present: ['钱东家'], originalText: '“亥时三刻雾大得伸手不见五指，小人躲在房里，没看见谁下过底舱。”' },
      { id: 's2_3', npcId: 'n2', timeIndex: 3, summary: '袖中死捂账册', location: '开封府堂下', present: ['钱东家'], originalText: '钱东家紧捂袖口，不肯交出暗藏字据。', locked: true, unlockHint: '他此刻口风正紧，若有人把沉船黑锅甩到他头上，他或许会交出保命字据。' },

      { id: 's3_0', npcId: 'n3', timeIndex: 0, summary: '听见箱内石块碰撞声', location: '官船舱口', present: ['赵老栓', '兵丁'], originalText: '“搬箱上船时小的听见里头闷响，倒不像银锭互碰，倒像粗石磕碰。”' },
      { id: 's3_1', npcId: 'n3', timeIndex: 1, summary: '起航时船身异常轻快', location: '舵楼', present: ['赵老栓'], originalText: '“一解缆绳小的就觉着舵轻，寻常满载十万两银子绝不会走这么飘。”' },
      { id: 's3_2', npcId: 'n3', timeIndex: 2, summary: '浓雾迷眼误撞暗礁', location: '舵楼', present: ['赵老栓', '周巡检'], originalText: '“当夜雾太厚，小的实在看岔了水纹，才不慎撞上河中暗礁。”' },
      { id: 's3_3', npcId: 'n3', timeIndex: 3, summary: '上岸后自行回家歇息', location: '码头渡口', present: ['赵老栓'], originalText: '“游上岸冻得发抖，小的径直回棚屋烤火，没跟东家巡检私下碰过面。”' },
    ],
    ruleTexts: {
      r1: { newSummary: '木塞松动赖船东偷工', newText: '“……木塞确不是撞断的，定是钱东家修船偷工减料，新刷桐油糊弄官府！”', coreFacts: '承认木塞非撞断，但把沉船黑锅全甩给钱东家修船偷工减料。', fallbackDialogue: '周巡检眸光一沉：“这木塞确实平整——准是钱东家修船偷工减料，拿假木塞糊弄官船！”', note: '周巡检改口：承认非触礁，反咬钱东家修船做手脚。' },
      r2: { newSummary: '亲见周巡检拔掉木塞', newText: '“血口喷人！亥时三刻我亲眼看见周巡检提着风灯钻进底舱拔掉了木塞！”', coreFacts: '反咬周巡检，指认亲眼见其亥时三刻提灯下底舱拔掉木塞。', fallbackDialogue: '钱东家急得跳脚：“好个卸磨杀驴！亥时三刻就是周巡检自己钻底舱拔的木塞！”', note: '钱东家反咬：是周巡检亲自下底舱拔掉木塞。' },
      r3: { newSummary: '官银早被调包换石块', newText: '“……吃水簿瞒不住。起航前真银已运去别处，舱里装的不过是压舱石。”', coreFacts: '面对吃水簿无法抵赖，承认起航前官银已被掉包换成石块。', fallbackDialogue: '周巡检额头见汗：“簿子记了吃水线……真银起航前确实已经调换出去了。”', note: '周巡检改口：起航前官银已被调包。' },
      r4: { newSummary: '河道无礁奉令不靠岸', newText: '“那段汴河根本没有暗礁！是周巡检拿刀逼着小的照原路开进深水区！”', coreFacts: '推翻触礁说法，供出该段无暗礁且受周巡检威逼不准靠岸。', fallbackDialogue: '赵老栓扑通跪下：“大人明鉴，那段河哪有暗礁！是周巡检逼着小的把船往深处开！”', note: '赵老栓招认：河道无暗礁，奉周巡检严令行船。' },
      r5: { newSummary: '承认银箱混入石块', newText: '“……老舵工没听错，银箱里确实掺了不少石块充数。”', coreFacts: '被迫承认银箱里装了石块充数。', fallbackDialogue: '周巡检脸色铁青：“老水手耳朵倒尖，箱子里确是装了压舱石。”', note: '周巡检改口：银箱内确系石块。' },
      r6: { newSummary: '认下双押分赃收据', newText: '“那残票确是我的印！是周巡检拉我入伙分赃，银子藏在城南暗仓！”', coreFacts: '承认当票私印，供出与周巡检合谋分赃。', fallbackDialogue: '钱东家抖如筛糠：“双押抵赖不得，是周巡检拉小人签的分赃账单！”', note: '钱东家招认：存在双押官银分赃账单。' },
      r7: { newSummary: '承认收了五十两封口银', newText: '“……小的确实收了封口银，不敢说出无暗礁的实话。”', coreFacts: '承认收受封口银隐瞒河道无暗礁真相。', fallbackDialogue: '赵老栓垂头叹道：“小的收了五十两银子，才替他们瞒下无礁的实情。”', note: '赵老栓改口：收受封口银隐瞒实情。' },
    },
    factHistories: {
      A: [{ book: '《开封府提刑录（本卷演绎）》', versionId: 'a_official', note: '初报记官银随船沉没' }, { book: '《汴河过秤簿（本卷演绎）》', versionId: 'a_truth', note: '记起航吃水异常偏轻' }],
      B: [{ book: '《开封府提刑录（本卷演绎）》', versionId: 'b_official', note: '初报称大雾触礁' }, { book: '《汴河过秤簿（本卷演绎）》', versionId: null, note: '未载' }],
      C: [{ book: '《开封府提刑录（本卷演绎）》', versionId: null, note: '未载' }],
      D: [{ book: '《开封府提刑录（本卷演绎）》', versionId: 'd_official', note: '记舵工雾夜失察' }],
    },
    endings: {
      truth: { stamp: '直笔\n存信', grade: '甲等 · 直笔存信', title: '汴河雪冤，追回官银', body: '四条疑点悉数坐实，官银于城南暗仓起获，主谋伏法。', aftermath: '十万两赈灾银如期抵灾区，汴河渡口再无冤雾。', artKey: 'c2_end_truth' },
      curved: { stamp: '曲笔\n定本', grade: '乙等 · 罗生门结局', title: '大雾触礁，草草结案', body: '你明知沉船藏奸，仍顺势写下天灾触礁。', aftermath: '官银石沉大海，唯余河雾茫茫。', artKey: 'c2_end_official' },
      scapegoat: { stamp: '孤臣\n代过', grade: '乙等 · 替罪羊结局', title: '船东顶罪，主谋脱身', body: '你采信修船偷工之说，令钱东家一人担罪。', aftermath: '幕后武官全身而退，公案徒留遗憾。', artKey: 'c2_end_scapegoat' },
      sealed: { stamp: '残卷\n封存', grade: '丙等 · 千古悬案', title: '雾锁汴河，悬案归档', body: '烛尽未能查明真相，卷宗暂且封存。', aftermath: '提示：先用带桐油新痕的木塞对质周巡检亥时三刻的证词。', artKey: 'c2_end_sealed' },
      partial: { stamp: '疑云\n未尽', grade: '乙等 · 半部实录', title: '查实过半，仍留暗线', body: '你揭开部分骗局，但仍有关键环节悬而未决。', aftermath: '提示：同伙互咬往往能撬开袖中密证。', artKey: 'c2_end_truth' },
    },
  };

  return { blueprint, details };
}

describe('动态素材池自动发现与扩展（严禁硬编码）', () => {
  it('从 PLAYABLE_CASES 自动汇聚全部内置卷宗素材，且与服务端源码扫描结果一致', () => {
    const cases = Object.values(PLAYABLE_CASES);
    const frontPool = buildAssetPoolFromCases(cases);
    const serverPool = loadServerAssetPool();

    expect(frontPool.sourceCaseIds).toEqual(cases.map((c) => c.id));
    expect(frontPool.portraits.length).toBe(cases.length * 3);
    expect(frontPool.timeSlots.length).toBe(cases.length * 4);
    expect(frontPool.openingShots.length).toBe(cases.length * 3);
    expect(frontPool.evidences.length).toBe(cases.length * 3);
    expect(frontPool.bgmThemes.map((x) => x.key)).toEqual(
      Array.from(new Set(cases.map((c) => c.bgmTheme)))
    );

    expect(serverPool.portraits.map((x) => x.key).sort()).toEqual(frontPool.portraits.map((x) => x.key).sort());
    expect(serverPool.evidences.map((x) => x.key).sort()).toEqual(frontPool.evidences.map((x) => x.key).sort());
    expect(serverPool.bgmThemes.map((x) => x.key).sort()).toEqual(frontPool.bgmThemes.map((x) => x.key).sort());
  });

  it('向卷宗列表新增虚构新卷宗时，素材池自动吸纳新立绘、时辰、物证、结局与配乐', () => {
    const baseCount = Object.values(PLAYABLE_CASES).length;
    const mockCase4: CaseDefinition = {
      ...ZHUYING_CASE,
      id: 'case4-chang-an',
      title: '长安灯影',
      bgmTheme: 'snow-palace',
      backdropKey: 'c4_backdrop',
      openingShots: [
        { artKey: 'c4_open_1', caption: '一' },
        { artKey: 'c4_open_2', caption: '二' },
        { artKey: 'c4_open_3', caption: '三' },
      ],
      timeSlots: ZHUYING_CASE.timeSlots.map((s, i) => ({ ...s, artKey: `c4_slot_${i}` })),
      npcs: ZHUYING_CASE.npcs.map((n, i) => ({ ...n, portraitKey: `c4_npc_${i}` })),
      evidences: ZHUYING_CASE.evidences.map((e, i) => ({ ...e, artKey: `c4_ev_${i}` })),
      endings: {
        ...ZHUYING_CASE.endings,
        truth: { ...ZHUYING_CASE.endings.truth, artKey: 'c4_end_truth' },
      },
    };
    const expanded = buildAssetPoolFromCases([...Object.values(PLAYABLE_CASES), mockCase4]);
    expect(expanded.sourceCaseIds).toContain('case4-chang-an');
    expect(expanded.portraits.map((x) => x.key)).toContain('c4_npc_0');
    expect(expanded.timeSlots.map((x) => x.key)).toContain('c4_slot_3');
    expect(expanded.evidences.map((x) => x.key)).toContain('c4_ev_2');
    expect(expanded.endings.truth.map((x) => x.key)).toContain('c4_end_truth');
    expect(expanded.portraits.length).toBe((baseCount + 1) * 3);
  });

  it('清洗非法路径键并保证三位 NPC 绑定互不撞脸的合法立绘', () => {
    const clean = sanitizeAssetPool({
      portraits: [{ key: '../etc/passwd' }, { key: 'npc_jia' }, { key: 'npc_wang' }, { key: 'npc_shen' }],
      timeSlots: [{ key: 'slot_0' }, { key: 'slot_1' }, { key: 'slot_2' }, { key: 'slot_3' }],
      openingShots: [{ key: 'open_1' }, { key: 'open_2' }, { key: 'open_3' }],
      evidences: [{ key: 'ev_axe' }, { key: 'ev_gate' }, { key: 'ev_edict' }],
      endings: { truth: [{ key: 'end_truth' }], curved: [], scapegoat: [], sealed: [], partial: [] },
      backdrops: [{ key: 'cover_desktop' }],
      bgmThemes: [{ key: 'snow-palace' }],
    });
    expect(clean).not.toBeNull();
    expect(clean!.portraits.map((x) => x.key)).not.toContain('../etc/passwd');

    const badCase = structuredClone(ZHUYING_CASE);
    badCase.npcs[0].portraitKey = 'nonexistent';
    badCase.npcs[1].portraitKey = 'npc_jia';
    badCase.npcs[2].portraitKey = 'npc_jia';
    const bound = bindCaseAssets(badCase, clean!);
    expect(new Set(bound.npcs.map((n) => n.portraitKey)).size).toBe(3);
  });
});

describe('防死局逻辑图校验器（validateCaseGraph）', () => {
  const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));

  it('现有全部七卷宗均通过防死局逻辑图校验（含路线 B 假改口），且均可在 6 步内查清全案', () => {
    for (const c of Object.values(PLAYABLE_CASES)) {
      const res = validateCaseGraph(c, { assetPool: pool });
      expect(res.valid, `${c.id} 校验报错：${res.errors.join('; ')}`).toBe(true);
      expect(res.metrics.minStepsToAllTruths).not.toBeNull();
      expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
    }
  });

  it('精准拦截循环依赖环路（requiresRules 死锁）', () => {
    const broken = structuredClone(ZHUYING_CASE);
    broken.contradictions[0].requiresRules = [broken.contradictions[1].id];
    const res = validateCaseGraph(broken, { assetPool: pool });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('循环依赖'))).toBe(true);
  });

  it('精准拦截真相不可达死局', () => {
    const broken = structuredClone(ZHUYING_CASE);
    // 移除所有能解锁 d_truth 的规则与招供路径
    broken.contradictions.forEach((r) => {
      r.unlockFacts = r.unlockFacts.filter((f) => f !== 'd_truth');
    });
    broken.npcs.forEach((n) => {
      n.confessFacts = n.confessFacts.filter((f) => f !== 'd_truth');
      if (n.secretUnlockFacts) n.secretUnlockFacts = n.secretUnlockFacts.filter((f) => f !== 'd_truth');
    });
    const res = validateCaseGraph(broken, { assetPool: pool });
    expect(res.valid).toBe(false);
    expect(res.metrics.missingTruthFactIds).toContain('D');
    expect(res.errors.some((e) => e.includes('死局拦截') && e.includes('D'))).toBe(true);
  });

  it('精准拦截锁卡密档永远无法解锁的死局', () => {
    const broken = structuredClone(ZHUYING_CASE);
    // 抬高王继恩初始口风至 75，且移除所有指认王继恩的规则（即使连戳 3 次口风仍为 75-24=51 > 40，w4 物理不可解锁）
    const wang = broken.npcs.find((n) => n.id === 'wang')!;
    wang.initialGuard = 75;
    broken.contradictions.forEach((r) => {
      if (r.accuseNpcId === 'wang') {
        r.action = 'REVISE_ALIBI';
        delete r.accuseNpcId;
      }
    });
    const res = validateCaseGraph(broken, { assetPool: pool });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('锁定密档') && e.includes('w4'))).toBe(true);
  });

  it('精准拦截 starterPair 开局无法命中的配置', () => {
    const broken = structuredClone(ZHUYING_CASE);
    broken.starterPair = ['j1', 's1'];
    const res = validateCaseGraph(broken, { assetPool: pool });
    expect(res.valid).toBe(false);
    expect(res.metrics.starterPairHits).toBe(false);
    expect(res.errors.some((e) => e.includes('starterPair'))).toBe(true);
  });

  it('精准拦截开局即白给真相的非法配置', () => {
    const broken = structuredClone(ZHUYING_CASE);
    broken.facts[0].initialVersionIds = ['a_truth'];
    const res = validateCaseGraph(broken, { assetPool: pool });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('不得在开局即解锁'))).toBe(true);
  });
});

describe('防刷限流器与并发防护（rateLimiter）', () => {
  it('同 IP 每分钟限拟 1 卷、并发互斥、全局并发上限与超时恢复', () => {
    let clock = 1_000_000;
    const limiter = createGenerateRateLimiter({ windowMs: 60_000, maxGlobalConcurrent: 2, now: () => clock });

    const a1 = limiter.acquire({ ip: '1.1.1.1', hasUserApiKey: false });
    expect(a1.allowed).toBe(true);

    // 同 IP 并发拦截
    const a2 = limiter.acquire({ ip: '1.1.1.1', hasUserApiKey: false });
    expect(a2.allowed).toBe(false);
    expect(a2.code).toBe('IP_IN_FLIGHT');

    // 另一 IP 占满全局 2 并发，第 3 个 IP 拦截
    const b1 = limiter.acquire({ ip: '2.2.2.2', hasUserApiKey: false });
    expect(b1.allowed).toBe(true);
    const c1 = limiter.acquire({ ip: '3.3.3.3', hasUserApiKey: false });
    expect(c1.allowed).toBe(false);
    expect(c1.code).toBe('GLOBAL_BUSY');

    // 释放 1.1.1.1 后，60 秒内仍触发频率限制
    a1.release?.();
    clock += 15_000;
    const a3 = limiter.acquire({ ip: '1.1.1.1', hasUserApiKey: false });
    expect(a3.allowed).toBe(false);
    expect(a3.code).toBe('IP_RATE_LIMITED');
    expect(a3.retryAfterSec).toBe(45);

    // 满 60 秒后放行，且 refundQuota 可退还配额；长耗时请求结束后仍需完整冷却
    clock += 45_000;
    const a4 = limiter.acquire({ ip: '1.1.1.1', hasUserApiKey: false });
    expect(a4.allowed).toBe(true);
    a4.release?.({ refundQuota: true });
    const a5 = limiter.acquire({ ip: '1.1.1.1', hasUserApiKey: false });
    expect(a5.allowed).toBe(true);
    clock += 90_000; // 模拟单次请求耗时超过窗口长度
    a5.release?.();
    const a6 = limiter.acquire({ ip: '1.1.1.1', hasUserApiKey: false });
    expect(a6.allowed).toBe(false);
    expect(a6.code).toBe('IP_RATE_LIMITED');
    expect(a6.retryAfterSec).toBe(60);
    b1.release?.();
  });

  it('玩家自带魔搭 Token 绕过公用 IP 限流与全局并发池', () => {
    const limiter = createGenerateRateLimiter({ windowMs: 60_000, maxGlobalConcurrent: 1 });
    const pub = limiter.acquire({ ip: '9.9.9.9', hasUserApiKey: false });
    expect(pub.allowed).toBe(true);

    // 即使同 IP 正在运行且全局并发已满，带个人 Token 仍直接放行
    const u1 = limiter.acquire({ ip: '9.9.9.9', hasUserApiKey: true });
    const u2 = limiter.acquire({ ip: '9.9.9.9', hasUserApiKey: true });
    expect(u1.allowed).toBe(true);
    expect(u1.bypassed).toBe(true);
    expect(u2.allowed).toBe(true);
    expect(u2.bypassed).toBe(true);
    pub.release?.();
  });

  it('公用额度支持每人每日 1 卷限制（失败退回额度、次日重置、自带 Key 绕过）', () => {
    let clock = 10_000_000;
    const limiter = createGenerateRateLimiter({
      windowMs: 60_000,
      dailyLimit: 1,
      dailyWindowMs: 86_400_000,
      maxGlobalConcurrent: 3,
      now: () => clock,
    });

    // 第一次失败退回每日额度
    const r1 = limiter.acquire({ ip: '8.8.8.8', hasUserApiKey: false });
    expect(r1.allowed).toBe(true);
    r1.release?.({ refundQuota: true });

    // 再次尝试放行并成功消耗当日 1 卷额度
    const r2 = limiter.acquire({ ip: '8.8.8.8', hasUserApiKey: false });
    expect(r2.allowed).toBe(true);
    r2.release?.();

    // 冷却过后当日第 2 卷触发 DAILY_LIMIT_REACHED
    clock += 120_000;
    const r3 = limiter.acquire({ ip: '8.8.8.8', hasUserApiKey: false });
    expect(r3.allowed).toBe(false);
    expect(r3.code).toBe('DAILY_LIMIT_REACHED');

    // 自带 Key 直接绕过每日 1 卷限制
    const rByok = limiter.acquire({ ip: '8.8.8.8', hasUserApiKey: true });
    expect(rByok.allowed).toBe(true);
    expect(rByok.bypassed).toBe(true);

    // 满 24 小时后重置公用额度
    clock += 86_400_000;
    const r4 = limiter.acquire({ ip: '8.8.8.8', hasUserApiKey: false });
    expect(r4.allowed).toBe(true);
    r4.release?.();
  });
});

describe('题材约束与两阶段自拟公案生成流水线', () => {
  const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));

  it('严格约束中国古代历史/公案，拦截科幻与现代欧美越界设想', () => {
    expect(checkPromptGenreCompliance('唐代长安西市胡商骤死案，三名目击者口径矛盾', ANCIENT_CHINA_GENRE).ok).toBe(true);
    expect(checkPromptGenreCompliance('2099年赛博朋克太空飞船谋杀案，AI机器人篡改DNA报告', ANCIENT_CHINA_GENRE).ok).toBe(false);
    expect(checkPromptGenreCompliance('福尔摩斯在伦敦调查信用卡诈骗', ANCIENT_CHINA_GENRE).ok).toBe(false);
  });

  it('两阶段生成通过防死局校验，且产物可直接进入游戏主循环并打出甲上真结局', async () => {
    const { blueprint, details } = makeMockPhaseResponses();
    let callCount = 0;
    const mockFetch = (async () => {
      callCount += 1;
      const content = callCount === 1 ? JSON.stringify(blueprint) : JSON.stringify(details);
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content } }] }),
      };
    }) as unknown as typeof fetch;

    const res = await generateCustomCase(
      { prompt: '北宋嘉祐年间汴河大雾夜，十万两赈灾漕银沉船谜案', eraId: 'song' },
      { MODELSCOPE_API_KEY: 'ms-test-key' },
      { assetPool: pool, fetchImpl: mockFetch }
    );

    expect(res.ok).toBe(true);
    expect(callCount).toBe(2);
    expect(res.meta?.repaired).toBe(false);
    expect(res.validation?.valid).toBe(true);
    expect(res.validation?.metrics.minStepsToAllTruths).toBeLessThanOrEqual(4);

    // 真实代入游戏引擎跑完整通关闭环
    const caseDef = res.caseDef!;
    let state: GameState = { ...createInitialGameState(caseDef), phase: 'playing' };
    const doClash = (a: string, b: string) => applyClash(state, a, b, buildLocalProposal(state, a, b));
    state = doClash('s1_2', 'ev1'); // 解锁 n2 密档 + c_truth + b_scapegoat
    state = doClash('s2_2', 's1_2'); // 解锁 b_truth
    state = doClash('s1_0', 'ev2'); // 解锁 a_truth
    state = doClash('s3_2', 'ev3'); // 解锁 d_truth
    expect(caseDef.facts.every((f) => factStatus(state, f.id) === 'proven')).toBe(true);

    const end = resolveVerdict(state, { A: 'a_truth', B: 'b_truth', C: 'c_truth', D: 'd_truth' });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.truthCount).toBe(4);
  });

  it('首次产出死局时自动触发定向 Repair 修补，修补通过后放行', async () => {
    const { blueprint, details } = makeMockPhaseResponses();
    const brokenBlueprint = structuredClone(blueprint);
    // 故意制造循环依赖死局
    brokenBlueprint.contradictions[0].requiresRules = ['r2'];

    let callCount = 0;
    const mockFetch = (async () => {
      callCount += 1;
      if (callCount === 1) {
        return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify(brokenBlueprint) } }] }) };
      }
      if (callCount === 2) {
        return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify(details) } }] }) };
      }
      // 第 3 次 Repair 返回移除环路后的正确 contradictions
      const repairedContradictions = blueprint.contradictions.map((r) => ({
        ...r,
        ...details.ruleTexts[r.id as keyof typeof details.ruleTexts],
      }));
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: JSON.stringify({ contradictions: repairedContradictions }) } }] }),
      };
    }) as unknown as typeof fetch;

    const res = await generateCustomCase(
      { prompt: '北宋汴河漕银沉船奇案', eraId: 'song' },
      { MODELSCOPE_API_KEY: 'ms-test-key' },
      { assetPool: pool, fetchImpl: mockFetch }
    );
    expect(callCount).toBe(3);
    expect(res.ok).toBe(true);
    expect(res.meta?.repaired).toBe(true);
  });

  it('修补后仍为死局时坚决拦截，不向玩家放行坏卷宗', async () => {
    const { blueprint, details } = makeMockPhaseResponses();
    const brokenBlueprint = structuredClone(blueprint);
    brokenBlueprint.contradictions[0].requiresRules = ['r2'];

    let callCount = 0;
    const mockFetch = (async () => {
      callCount += 1;
      const payload = callCount === 1 ? brokenBlueprint : callCount === 2 ? details : { contradictions: brokenBlueprint.contradictions };
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: JSON.stringify(payload) } }] }),
      };
    }) as unknown as typeof fetch;

    const res = await generateCustomCase(
      { prompt: '北宋汴河漕银沉船奇案', eraId: 'song' },
      { MODELSCOPE_API_KEY: 'ms-test-key' },
      { assetPool: pool, fetchImpl: mockFetch }
    );
    expect(callCount).toBe(3);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(422);
    expect(res.code).toBe('VALIDATION_FAILED');
    expect(res.validationErrors?.length).toBeGreaterThan(0);
  });

  it('无魔搭密钥且配置 GEMINI_API_KEY 时走 Google AI Ultra gemini-4-hydrogen High 本地测试通道，有魔搭密钥时优先走魔搭', async () => {
    const { blueprint, details } = makeMockPhaseResponses();
    const seenUrls: string[] = [];
    const seenThinking: string[] = [];
    let callCount = 0;
    const mockFetch = (async (url: string, init?: RequestInit) => {
      seenUrls.push(String(url));
      const parsedBody = JSON.parse(String(init?.body || '{}'));
      if (parsedBody?.generationConfig?.thinkingConfig?.thinkingLevel) {
        seenThinking.push(parsedBody.generationConfig.thinkingConfig.thinkingLevel);
      }
      callCount += 1;
      const content = callCount === 1 ? JSON.stringify(blueprint) : JSON.stringify(details);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ thought: true, text: 'reasoning...' }, { text: content }] } }],
        }),
      };
    }) as unknown as typeof fetch;

    const res = await generateCustomCase(
      { prompt: '北宋汴河漕银沉船奇案', eraId: 'song' },
      { GEMINI_API_KEY: 'gm-local-ultra', GEMINI_CASE_MODEL: 'gemini-4-hydrogen', GEMINI_THINKING_LEVEL: 'HIGH' },
      { assetPool: pool, fetchImpl: mockFetch }
    );
    expect(res.ok).toBe(true);
    expect(res.meta?.modelName).toBe('gemini-4-hydrogen (HIGH)');
    expect(seenUrls.every((u) => u.includes('models/gemini-4-hydrogen:generateContent'))).toBe(true);
    expect(seenThinking).toEqual(['HIGH', 'HIGH']);
  });

  it('对质提示词对自拟卷宗自定义 NPC ID 使用通用古代公案演技，不串台“晋王府”', () => {
    const msgs = buildMessages({
      caseTitle: '汴河沉银案',
      eraSetting: '北宋嘉祐三年东京汴河',
      interrogatorRole: '开封府推官',
      outcome: 'miss',
      speaker: { id: 'n1', name: '周巡检', title: '押运巡检', crack: 15, guard: 55 },
      cardA: { label: '周巡检 · 戌时二刻', text: '封舱完好' },
      cardB: { label: '物证 · 湿透的当票残角', text: '双押收据' },
    });
    expect(msgs[0].content).not.toContain('晋王府');
  });

  it('支持玩家自带阿里云百炼 API Key、补充背景输入及自动匹配一卷一天气特效', async () => {
    const { blueprint, details } = makeMockPhaseResponses();
    const seenUrls: string[] = [];
    const seenModels: string[] = [];
    let callCount = 0;
    const mockFetch = (async (url: string, init?: RequestInit) => {
      seenUrls.push(String(url));
      const parsedBody = JSON.parse(String(init?.body || '{}'));
      seenModels.push(String(parsedBody.model || ''));
      callCount += 1;
      const content = callCount === 1 ? JSON.stringify(blueprint) : JSON.stringify(details);
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content } }] }),
      };
    }) as unknown as typeof fetch;

    const res = await generateCustomCase(
      {
        prompt: '北宋嘉祐年间汴河大雾夜，十万两赈灾漕银沉船谜案',
        extraContext: '希望老舵工其实曾受巡检威逼',
        eraId: 'song',
        userApiKey: 'sk-dashscope-user-key',
        userProvider: 'dashscope',
        userModel: 'qwen-plus',
      },
      {},
      { assetPool: pool, fetchImpl: mockFetch }
    );
    expect(res.ok).toBe(true);
    expect(res.meta?.usedUserApiKey).toBe(true);
    expect(seenUrls.every((u) => u.includes('dashscope.aliyuncs.com'))).toBe(true);
    expect(seenModels).toEqual(['qwen-plus', 'qwen-plus']);
    expect(res.caseDef?.weatherTheme).toBe('dawn-mist'); // 含「大雾」自动匹配晨雾特效
  });

  it('卷宗游玩最高评级计算与简短印章提取正确排序（甲上·纤毫毕现 > 甲上 > 甲等 > 甲中 > 乙等 > 丙等）', () => {
    expect(extractShortGrade('甲上 · 纤毫毕现')).toBe('甲上');
    expect(extractShortGrade('甲中 · 实录得要')).toBe('甲中');
    expect(extractShortGrade('乙等 · 罗生门结局')).toBe('乙等');

    const base = { stamp: '', title: '', body: '', aftermath: '', artKey: '', totalRules: 9 };
    const sTop = computeRecordRankScore({ ...base, id: 'truth', grade: '甲上 · 纤毫毕现', truthCount: 4, rulesCleared: 9, coveragePct: 100 });
    const sMid = computeRecordRankScore({ ...base, id: 'truth', grade: '甲中 · 实录得要', truthCount: 4, rulesCleared: 4, coveragePct: 44 });
    const sCurved = computeRecordRankScore({ ...base, id: 'curved', grade: '乙等 · 罗生门结局', truthCount: 0, rulesCleared: 5, coveragePct: 56 });
    const sSealed = computeRecordRankScore({ ...base, id: 'sealed', grade: '丙等 · 千古悬案', truthCount: 0, rulesCleared: 0, coveragePct: 0 });
    expect(sTop).toBeGreaterThan(sMid);
    expect(sMid).toBeGreaterThan(sCurved);
    expect(sCurved).toBeGreaterThan(sSealed);
  });
});
