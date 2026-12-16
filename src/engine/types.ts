/**
 * 《罗生门》v2 核心领域类型
 * 设计原则：模型只负责“说什么”（台词与措辞），数值、解锁、结案全部由确定性规则层计算。
 */

export type ActionType =
  | 'REVISE_ALIBI' // 当场改口：覆写该时辰证词
  | 'COUNTER_ACCUSE' // 改口并把责任推给另一人
  | 'DEFLECT_LIE' // 口风未破时的强行圆谎：改出二阶假口供，不解锁真相
  | 'LOCK_EVIDENCE' // 闭口不言（仅口风 ≥ 80 时允许）
  | 'CRACK_CONFESS' // 吐露实情（一阶破绽 ≥ 65、二至五阶破绽 ≥ 75 时允许）
  | 'EVADE_SOFT'; // 含糊搪塞（说法并不矛盾）

export type EmotionMood = 'calm' | 'guarded' | 'sweating' | 'broken';
export type BgmTheme =
  | 'snow-palace'
  | 'rain-alley'
  | 'court-mist'
  | 'qin-desert'
  | 'changan-dawn'
  | 'tang-palace'
  | 'fengboting'
  | 'lianghuai-salt'
  | 'donghai-drought'
  | 'jinling-rain'
  | 'chaocuo-snow'
  | 'jinglong-palace'
  | 'tongzhou-rain'
  | 'bianjing-market'
  | 'shanyang-snow'
  | 'wutai-rain'
  | 'yuqian-sleet'
  | 'hongfuyuan-rain'
  | 'zhenping-rain'
  | 'hongdong-mist'
  | 'yingtai-rain'
  | 'beique-sleet'
  | 'ayun-rain'
  | 'yanzhi-mist'
  | 'panyu-rain'
  | 'kongyin-rain'
  | 'wupenji-rain'
  | 'yangnaiwu-snow'
  | 'shenxiaoxia-snow'
  | 'dingyou-sleet'
  | 'gaopingling-snow'
  | 'cima-rain';
export type WeatherTheme = 'snow' | 'blizzard' | 'sleet' | 'rain' | 'autumn-rain' | 'heat-dust' | 'dawn-mist';
export type DifficultyTier = 1 | 2 | 3 | 4 | 5;
export type CaseCategory = 'yiding' | 'chaotang' | 'junxian' | 'baiguan';

/** 四个关键疑点之一的“说法版本” */
export interface FactVersion {
  id: string;
  text: string;
  /** 是否为本卷设定的真相 */
  isTruth: boolean;
  /** 是否为体面的官方口径 */
  isOfficial?: boolean;
  /** 选择此版本意味着把责任推给某人（替罪羊结局） */
  scapegoat?: boolean;
}

export interface HistoryStance {
  book: string;
  /** 与该书记载一致的版本 id；null 表示史书未载；'other' 表示史书另有说法 */
  versionId: string | null;
  note: string;
}

export interface KeyFact {
  id: string;
  question: string;
  /** 开局即可选的版本 id */
  initialVersionIds: string[];
  versions: FactVersion[];
  history: HistoryStance[];
}

export interface GlossaryItem {
  term: string;
  meaning: string;
}

export interface HistoricalRecord {
  id: string;
  bookTitle: string;
  authorEra: string;
  stanceLabel: string;
  excerpt: string;
  modernNote: string;
}

/** 案中未提审但贯穿卷宗的关键关联人物（开篇简介页展示画像与小传） */
export interface RelatedFigure {
  id: string;
  name: string;
  title: string;
  relationTag: string;
  portraitKey: string;
  bio: string;
}

export interface NpcProfile {
  id: string;
  name: string;
  title: string;
  shortDesc: string;
  /** 真实历史人物 / 本卷虚构 */
  historical: boolean;
  portraitKey: string;
  initialCrack: number;
  initialGuard: number;
  secretMotive: string;
  /** 口风被同伙压低至阈值以下时解锁的私密证词（一阶 ≤45，二至五阶 ≤40） */
  secretSlipId?: string;
  secretUnlockSummary?: string;
  secretUnlockText?: string;
  secretUnlockFacts?: string[];
  /** 破绽达到阈值时吐露的实情（一阶 ≥65，二至五阶 ≥75） */
  confessText: string;
  /** 给模型演绎用的第三人称实情要点（防照抄原句） */
  confessFactsSummary?: string;
  confessFacts: string[];
}

export interface NpcState extends Omit<NpcProfile, 'initialCrack' | 'initialGuard'> {
  crack: number;
  guard: number;
  secretUnlocked: boolean;
  confessed: boolean;
  reviseCount: number;
  memory: string[];
  mood: EmotionMood;
}

export interface TestimonySlip {
  id: string;
  npcId: string;
  timeIndex: number;
  version: number;
  summary: string;
  /** 历次说法（摘要），用于改口后划线保留旧说法 */
  history: string[];
  originalText: string;
  currentText: string;
  location: string;
  present: string[];
  /** 最近一次被对质时此人的回应（即使没改口也显示在卡上） */
  lastReply?: string;
  /** 是否处于“硬圆谎假口供”状态（路线 B 门控未击穿，可压低口风/积累破绽后再次击穿） */
  bluffed?: boolean;
  locked?: boolean;
  unlockHint?: string;
}

export interface EvidenceCard {
  id: string;
  title: string;
  shortLabel: string;
  artKey: string;
  detail: string;
}

/** 路线 B：口风未破且破绽未达标时的“硬圆谎假改口”分支 */
export interface ContradictionBluffBranch {
  /** 目标口风 ≤ breakGuardMax 时直接击穿（默认 45） */
  breakGuardMax?: number;
  /** 目标破绽 ≥ breakCrackMin 时直接击穿（默认 40） */
  breakCrackMin?: number;
  newSummary: string;
  newText: string;
  coreFacts?: string;
  fallbackDialogue: string;
  crackDelta?: number;
  guardDrop?: number;
  note: string;
}

/** 等效替代对质对子（命中同一条规则，零增音、不破坏 1599 条 TTS 定编） */
export interface AltContradictionPair {
  pair: [string, string];
  /** 可选：仅当这些前置规则已真正击穿（在 usedRuleIds 中）时，该替代对子才生效 */
  requiresRules?: string[];
  /** 可选：通过该替代对子命中时的专属台词（避免提及未出示的密笺/物证） */
  dialogueOverride?: string;
  /** 可选：给 AI 生成台词时的核心事实意图覆写（避免 AI 提及未出示的密笺/物证） */
  coreFactsOverride?: string;
}

export type AltContradictionEntry = [string, string] | AltContradictionPair;

export interface ContradictionRule {
  id: string;
  pair: [string, string];
  /** 可选：等价的额外合理对质卡组（命中本规则但不重复计入总规则数与语音定编） */
  altPairs?: AltContradictionEntry[];
  /** 需要先触发过某些推理才成立（形成连环推理） */
  requiresRules?: string[];
  /** 被戳穿、需要回应并改口的人 */
  speakerNpcId: string;
  revisedSlipId: string;
  action: 'REVISE_ALIBI' | 'COUNTER_ACCUSE';
  accuseNpcId?: string;
  newSummary: string;
  newText: string;
  /** 给模型即兴演绎的第三人称核心事实要点（不提供成品原话，防复读） */
  coreFacts?: string;
  fallbackDialogue: string;
  crackDelta: number;
  unlockFacts: string[];
  /** 本次推理的一句话笔记，记入勘录笔记 */
  note: string;
  /** 可选：路线 B 门控假改口分支（口风仍紧且破绽未过阈值时先吐防御性假口供） */
  bluff?: ContradictionBluffBranch;
}

export interface VerdictEnding {
  id: 'truth' | 'curved' | 'scapegoat' | 'sealed' | 'partial';
  stamp: string;
  grade: string;
  title: string;
  body: string;
  aftermath: string;
  artKey: string;
}

export interface CaseDefinition {
  id: string;
  orderLabel: string;
  title: string;
  eraLine: string;
  playerRole: string;
  mission: string;
  /** 开篇剧情介绍页的剧情背景简述（供展示与旁白播报，不含角色清单） */
  briefingSummary?: string;
  /** 开局对质上手引导的推荐第一组卡片与提示 */
  starterPair?: [string, string];
  starterHint?: string;
  /** 执笔落案页引导语、时代背景与卷宗书名（供多卷宗动态渲染与大模型提示词使用） */
  verdictLead?: string;
  eraSetting?: string;
  interrogatorRole?: string;
  caseBookTitle?: string;
  backdropKey?: string;
  openingShots: { artKey: string; caption: string }[];
  bgmTheme: BgmTheme;
  /** 首页与开场动画专属气候特效主题（按历史真实季节与天气匹配） */
  weatherTheme?: WeatherTheme;
  /** 五阶难度段位（1~5 阶，全阶固定 10 烛；一阶无假改口/宽松阈值/两段式锦囊，二至五阶逐级递增） */
  difficultyTier?: DifficultyTier;
  /** 公案四大分类：易鼎秘档 / 朝堂大狱 / 郡县奇冤 / 稗官公案 */
  category?: CaseCategory;
  /** 案发公元纪年（公元前用负数，用于同阶内按朝代先后排序） */
  eraYear?: number;
  historicalIntro: string;
  historicalRecords: HistoricalRecord[];
  glossary: GlossaryItem[];
  candles: number;
  timeSlots: { label: string; clock: string; caption: string; artKey: string }[];
  npcs: NpcProfile[];
  /** 未提审的关键关联人物（在开篇人物简介页一并展示画像与小传） */
  relatedFigures?: RelatedFigure[];
  slips: Omit<TestimonySlip, 'history' | 'currentText' | 'version' | 'lastReply'>[];
  evidences: EvidenceCard[];
  contradictions: ContradictionRule[];
  /** 可选：零增音补充逻辑矛盾规则（覆盖未接入 9 条主规则的撒谎卡，不计入 9/9 必查进度分母与 1599 条 TTS 队列） */
  bonusContradictions?: ContradictionRule[];
  facts: KeyFact[];
  endings: Record<VerdictEnding['id'], Omit<VerdictEnding, 'id'>>;
}

export interface AiActionProposal {
  speakerNpcId: string;
  proposedAction: ActionType;
  dialogue: string;
  revisedText?: string;
  revisedSummary?: string;
  engineSource: 'modelscope-api' | 'local-rule-engine';
  modelName?: string;
}

export interface RuleValidationResult {
  approved: boolean;
  finalAction: ActionType;
  rejectedReason?: string;
}

export interface ClashLog {
  turn: number;
  pairLabels: [string, string];
  speakerNpcId: string;
  outcome: 'hit' | 'bluff' | 'bluff_hold' | 'repeat' | 'miss' | 'locked';
  dialogue: string;
  note?: string;
  engineSource: 'modelscope-api' | 'local-rule-engine';
  modelName?: string;
  proposedAction: ActionType;
  finalAction: ActionType;
  approved: boolean;
  rejectedReason?: string;
}

/** 本轮对质结果，用于过场动画 */
export interface ClashCutscene {
  speakerNpcId: string;
  outcome: ClashLog['outcome'];
  ruleId?: string;
  headline: string;
  dialogue: string;
  newFacts: string[];
  unlockedSecretNpcId?: string;
  confessedNpcId?: string;
  /** 首次跨越招供阈值时附带展示的崩盘招供词（绝不吞掉当前规则专属改口回复，且同一证人最多展示一次） */
  confessDialogue?: string;
  confessNpcName?: string;
  accusedNpcId?: string;
  /** 本次为回头击穿曾被假口供敷衍的规则（触发乘胜追击免耗烛火） */
  piercedBluff?: boolean;
  /** 路线 B 假口供策略提示（告知口风/破绽门槛） */
  bluffHint?: string;
  /** 通过带 dialogueOverride 的等效对质对子或补充规则命中时置 true，禁止回退播放不匹配的原主线规则预录语音（零 404、防声画穿帮） */
  suppressRuleVoice?: boolean;
  /** 可选：补充矛盾（bonusContradictions）或等效对子覆写台词（altPairs.dialogueOverride）的专属静态语音键；仅当物理 MP3 已落盘映射时播放，否则保持静默 */
  customCutsceneKey?: string;
}

export interface GameState {
  caseDef: CaseDefinition;
  phase: 'home' | 'opening' | 'briefing' | 'playing' | 'verdict' | 'ended';
  candles: number;
  turn: number;
  npcs: NpcState[];
  slips: TestimonySlip[];
  selectedIds: string[];
  focusedCardId: string | null;
  usedRuleIds: string[];
  /** 已触发过路线 B 硬圆谎假改口、但尚未真正击穿的规则 ID */
  bluffedRuleIds: string[];
  /** 已撬出的版本 id（按疑点汇总可选项） */
  unlockedVersionIds: string[];
  notes: string[];
  log: ClashLog[];
  cutscene: ClashCutscene | null;
  verdictChoices: Record<string, string>;
  ending: (VerdictEnding & {
    truthCount: number;
    rulesCleared: number;
    totalRules: number;
    coveragePct: number;
  }) | null;
  busy: boolean;
}
