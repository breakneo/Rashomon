/**
 * 《罗生门》核心领域类型定义
 * 所有状态推进、改口覆写、密档解锁与结局裁定均由纯 TypeScript 确定性规则层校验执行。
 */

export type ActionType =
  | 'REVISE_ALIBI'      // 当场改口：覆写时间轴证词签
  | 'COUNTER_ACCUSE'    // 互相指责：动摇目标人物并降低其防备
  | 'LOCK_EVIDENCE'     // 闭口不言：防备 >= 80 时锁死私密档
  | 'CRACK_CONFESS'     // 彻底动摇：破绽 >= 75 且铁证命中时吐露隐情
  | 'EVADE_SOFT';       // 敷衍搪塞：未命中关键矛盾时的常规回应

export type EmotionMood = 'calm' | 'guarded' | 'sweating' | 'broken';

export type BgmTheme = 'snow-palace' | 'rain-alley' | 'court-mist';

export interface HistoricalRecord {
  id: string;
  bookTitle: string;
  authorEra: string;
  stanceLabel: string;
  excerpt: string;
  modernNote: string;
}

export interface NpcProfile {
  id: string;
  name: string;
  title: string;
  shortDesc: string;
  portraitVariant: 'scholar' | 'eunuch' | 'guard';
  accentColor: string;
  secretMotive: string;
  initialCrack: number;
  initialGuard: number;
  secretSlipId: string;
  secretUnlockText: string;
  secretUnlockSummary: string;
  confessText: string;
}

export interface NpcState {
  id: string;
  name: string;
  title: string;
  shortDesc: string;
  portraitVariant: 'scholar' | 'eunuch' | 'guard';
  accentColor: string;
  secretMotive: string;
  /** 破绽值 0-100 */
  crack: number;
  /** 防备值 0-100 */
  guard: number;
  /** 是否已撬开私密证词 */
  secretUnlocked: boolean;
  /** 是否已彻底动摇交底 */
  confessed: boolean;
  /** 已被迫改口次数 */
  reviseCount: number;
  /** 被他人指责次数 */
  accusedCount: number;
  /** 本局记忆（用于传给大模型维持上下文连贯） */
  memory: string[];
  /** 当前面部情绪状态（驱动动态头像） */
  mood: EmotionMood;
}

export interface TestimonySlip {
  id: string;
  npcId: string;
  timeIndex: number; // 0..3
  timeLabel: string;
  version: number; // 1=原话, 2=改口, 3=再改口
  summary: string;
  originalText: string;
  currentText: string;
  icon: string;
  locked?: boolean;
  unlockHint?: string;
}

export interface EvidenceCard {
  id: string;
  title: string;
  shortLabel: string;
  icon: string;
  detail: string;
  contradictsSlipIds: string[];
}

export interface ContradictionRule {
  id: string;
  pair: [string, string];
  targetNpcId: string;
  revisedSlipId: string;
  isCore: boolean;
  defaultAction: ActionType;
  accuseTargetNpcId?: string;
  newSummary: string;
  newText: string;
  fallbackDialogue: string;
  crackDelta: number;
  guardDelta: number;
}

export interface VerdictOption {
  id: string;
  label: string;
  subtitle: string;
  stampText: string;
}

export interface EndingResult {
  id: 'truth' | 'rashomon_power' | 'rashomon_scapegoat' | 'sealed';
  stamp: string;
  grade: string;
  title: string;
  verdictBody: string;
  aftermath: string;
  accuracy: number;
}

export interface CaseDefinition {
  id: string;
  orderLabel: string;
  title: string;
  eraLine: string;
  subtitle: string;
  playerRole: string;
  introQuote: string;
  openingLines: [string, string, string];
  bgmTheme: BgmTheme;
  bgmTitle: string;
  historicalIntro: string;
  historicalRecords: HistoricalRecord[];
  maxRounds: number;
  timeSlots: { label: string; caption: string }[];
  npcs: NpcProfile[];
  slips: TestimonySlip[];
  evidences: EvidenceCard[];
  contradictions: ContradictionRule[];
  verdictOptions: VerdictOption[];
}

export interface AiActionProposal {
  targetNpcId: string;
  proposedAction: ActionType;
  dialogue: string;
  revisedSummary?: string;
  revisedText?: string;
  revisedSlipId?: string;
  accuseTargetNpcId?: string;
  crackDelta: number;
  guardDelta: number;
  engineSource: 'modelscope-api' | 'local-rule-engine';
  modelName?: string;
}

export interface RuleValidationResult {
  approved: boolean;
  rejectedReason?: string;
  originalAction: ActionType;
  finalAction: ActionType;
  appliedCrackDelta: number;
  appliedGuardDelta: number;
  unlockedSecretNpcId?: string;
  auditSummary: string;
}

export interface AuditEntry {
  round: number;
  pairLabels: [string, string];
  question?: string;
  targetNpcName: string;
  engineSource: 'modelscope-api' | 'local-rule-engine';
  modelName?: string;
  originalAction: ActionType;
  finalAction: ActionType;
  approved: boolean;
  rejectedReason?: string;
  auditSummary: string;
  dialogue: string;
}

export interface GameState {
  caseDef: CaseDefinition;
  phase: 'home' | 'opening' | 'briefing' | 'playing' | 'verdict' | 'ended';
  round: number;
  maxRounds: number;
  npcs: NpcState[];
  slips: TestimonySlip[];
  selectedIds: string[];
  focusedCardId: string | null;
  lastSpeaker: string;
  lastHeadline: string;
  lastDialogue: string;
  lastActionNpcId: string | null;
  lastAccuseLink: { fromNpcId: string; toNpcId: string } | null;
  auditLog: AuditEntry[];
  matchedRuleIds: string[];
  chosenVerdictId: string | null;
  ending: EndingResult | null;
  engineMode: 'modelscope-api' | 'local-rule-engine';
  modelName: string;
  busy: boolean;
}
