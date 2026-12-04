import type { ActionType, RuleValidationResult } from './types';

export interface ValidateContext {
  /** 本次对质是否抓住了真实破绽（含路线 B 门控假改口） */
  outcome: 'hit' | 'bluff' | 'bluff_hold' | 'repeat' | 'miss' | 'locked';
  /** 规则层判定的应有动作（抓住破绽时） */
  ruleAction?: 'REVISE_ALIBI' | 'COUNTER_ACCUSE';
  /** 结算后的破绽 / 口风 */
  crackAfter: number;
  guardAfter: number;
  /** 破绽吐实门槛（默认 75，一阶入门档为 65） */
  confessAt?: number;
}

/**
 * 确定性规则校验器：模型只能提议动作，合法性由阈值裁决。
 * - 破绽 < confessAt（默认 75，一阶 65）时不得吐露实情
 * - 口风 < 80 时不得闭口不言
 * - 路线 B 口风未破/破绽未达标时只允许 DEFLECT_LIE 硬圆谎假改口
 * - 抓住破绽且阈值达标时必须改口（按规则指定的方式）
 * - 说法并不矛盾时只能搪塞或（口风 ≥ 80 时）闭口
 */
export function validateAiProposal(proposed: ActionType, ctx: ValidateContext): RuleValidationResult {
  const { outcome, ruleAction, crackAfter, guardAfter } = ctx;
  const confessAt = ctx.confessAt ?? 75;

  if (proposed === 'CRACK_CONFESS' && crackAfter < confessAt) {
    return {
      approved: false,
      finalAction: outcome === 'hit' && ruleAction ? ruleAction : outcome === 'bluff' ? 'DEFLECT_LIE' : 'EVADE_SOFT',
      rejectedReason: `破绽 ${crackAfter} < ${confessAt}，不允许吐露实情`,
    };
  }
  if (proposed === 'LOCK_EVIDENCE' && guardAfter < 80) {
    return {
      approved: false,
      finalAction: outcome === 'hit' && ruleAction ? ruleAction : outcome === 'bluff' ? 'DEFLECT_LIE' : 'EVADE_SOFT',
      rejectedReason: `口风 ${guardAfter} < 80，不允许闭口不言`,
    };
  }
  if (outcome === 'bluff') {
    return proposed === 'DEFLECT_LIE'
      ? { approved: true, finalAction: 'DEFLECT_LIE' }
      : {
          approved: false,
          finalAction: 'DEFLECT_LIE',
          rejectedReason: '口风未破且破绽未达击穿门槛，角色只可强行圆谎（假口供）',
        };
  }
  if (outcome === 'bluff_hold') {
    return proposed === 'EVADE_SOFT' || proposed === 'DEFLECT_LIE'
      ? { approved: true, finalAction: 'DEFLECT_LIE' }
      : {
          approved: false,
          finalAction: 'DEFLECT_LIE',
          rejectedReason: '口风仍未击穿，角色死守假口供不肯松口',
        };
  }
  if (outcome === 'hit') {
    if (proposed === 'CRACK_CONFESS') return { approved: true, finalAction: proposed };
    if (proposed !== ruleAction) {
      return {
        approved: false,
        finalAction: ruleAction ?? 'REVISE_ALIBI',
        rejectedReason: '证据确凿时必须改口',
      };
    }
    return { approved: true, finalAction: proposed };
  }
  if (outcome === 'locked') {
    return proposed === 'LOCK_EVIDENCE'
      ? { approved: true, finalAction: proposed }
      : { approved: false, finalAction: 'LOCK_EVIDENCE', rejectedReason: '口风 ≥ 80，此人闭口不言' };
  }
  // repeat / miss
  if (proposed === 'REVISE_ALIBI' || proposed === 'COUNTER_ACCUSE' || proposed === 'DEFLECT_LIE') {
    return { approved: false, finalAction: 'EVADE_SOFT', rejectedReason: '说法并不矛盾，不得凭空改口' };
  }
  return { approved: true, finalAction: proposed };
}

export function actionLabel(action: ActionType): string {
  return {
    REVISE_ALIBI: '当场改口',
    COUNTER_ACCUSE: '改口并推给他人',
    DEFLECT_LIE: '强行圆谎（假口供）',
    LOCK_EVIDENCE: '闭口不言',
    CRACK_CONFESS: '吐露实情',
    EVADE_SOFT: '含糊搪塞',
  }[action];
}
