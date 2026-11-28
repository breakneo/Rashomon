/**
 * 《罗生门》核心领域类型定义
 * 所有状态流转均由纯 TypeScript 确定性规则层（RuleValidator）裁决。
 */

export type ActionType =
  | 'REVISE_ALIBI'      // 当庭朱批改口：覆写时间轴供词签
  | 'COUNTER_ACCUSE'    // 反咬甩锅：降低目标当事人戒备/互信并暴露新裂痕
  | 'LOCK_EVIDENCE'     // 缄口锁档：戒备 >= 80 时锁死自身私密格
  | 'CRACK_CONFESS'     // 防线崩溃：破绽 >= 75 且命中铁证时吐出核心真相
  | 'EVADE_SOFT';       // 轻微搪塞：未命中核心矛盾时的常规回应

export interface NpcState {
  id: string;
  name: string;
  role: string;
  secretMotive: string;
  /** 破绽值 0-100：达到 75 且命中核心证据可触发崩溃认罪 */
  crack: number;
  /** 戒备值 0-100：达到 80 允许 AI 提案锁死私密档 */
  guard: number;
  /** 是否已被迫解锁私密档案格 */
  secretUnlocked: boolean;
  /** 是否已崩溃交底 */
  confessed: boolean;
  /** 已改口次数 */
  reviseCount: number;
  /** 被反咬次数 */
  accusedCount: number;
  /** 角色短期记忆（记录玩家历史撞词与承诺） */
  memory: string[];
}

export interface TestimonySlip {
  id: string;
  npcId: string;
  timeIndex: number; // 0..3 对应四个更漏时辰
  timeLabel: string;
  version: number; // 1=初供, 2=改口②, 3=改口③
  originalText: string;
  currentText: string;
  tag: string;
  locked?: boolean;
  unlockHint?: string;
}

export interface EvidenceCard {
  id: string;
  title: string;
  detail: string;
  /** 铁证对应的关键冲突供词 ID 列表 */
  contradictsSlipIds: string[];
}

/** 大模型（或本地规则推演器）提出的原始战术提案 */
export interface AiActionProposal {
  targetNpcId: string;
  proposedAction: ActionType;
  dialogue: string;
  revisedText?: string;
  revisedSlipId?: string;
  accuseTargetNpcId?: string;
  crackDelta: number;
  guardDelta: number;
  engineSource: 'modelscope-api' | 'local-rule-engine';
  modelName?: string;
}

/** 经律法规则层校验后的最终生效结果与审计记录 */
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
