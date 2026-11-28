import type { ActionType, AiActionProposal, NpcState, RuleValidationResult } from './types';

export interface ValidateContext {
  targetNpc: NpcState;
  allNpcs: NpcState[];
  hitCoreContradiction: boolean;
  usedHardEvidence: boolean;
}

const clamp = (val: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(val)));

/**
 * 确定性规则校验器（RuleValidator）
 * 模型只提出台词与意图提案，所有状态阈值、锁档权限、解锁与认罪均由本模块硬校验裁决。
 */
export function validateAiProposal(
  proposal: AiActionProposal,
  ctx: ValidateContext
): RuleValidationResult {
  const { targetNpc, allNpcs, hitCoreContradiction, usedHardEvidence } = ctx;

  // 1. 钳制单轮数值变化，杜绝模型输出越界数值破坏游戏平衡
  const safeCrackDelta = clamp(proposal.crackDelta, -10, hitCoreContradiction ? 42 : 18);
  const safeGuardDelta = clamp(proposal.guardDelta, -25, 28);
  const nextCrack = clamp(targetNpc.crack + safeCrackDelta, 0, 100);
  const nextGuard = clamp(targetNpc.guard + safeGuardDelta, 0, 100);

  // 2. 硬校验：防备未达 80 红线时，禁止模型提案【闭口不言（锁档）】
  if (proposal.proposedAction === 'LOCK_EVIDENCE' && nextGuard < 80) {
    const fallbackAction: ActionType = hitCoreContradiction ? 'REVISE_ALIBI' : 'EVADE_SOFT';
    return {
      approved: false,
      rejectedReason: `防备仅 ${nextGuard}（未达 80 锁档红线），驳回【闭口锁档】`,
      originalAction: proposal.proposedAction,
      finalAction: fallbackAction,
      appliedCrackDelta: hitCoreContradiction ? Math.max(safeCrackDelta, 24) : safeCrackDelta,
      appliedGuardDelta: safeGuardDelta,
      auditSummary: `拦截越权提案【闭口锁档】（防备 ${nextGuard} < 80）→ 规则层重算为【${actionLabel(
        fallbackAction
      )}】`,
    };
  }

  // 3. 硬校验：破绽未达 75 或无核心矛盾支撑时，禁止模型过早崩溃交底
  if (
    proposal.proposedAction === 'CRACK_CONFESS' &&
    (nextCrack < 75 || (!hitCoreContradiction && !usedHardEvidence))
  ) {
    return {
      approved: false,
      rejectedReason: `破绽 ${nextCrack} 未达 75 阈值或缺乏铁证支撑，驳回【提前交底】`,
      originalAction: proposal.proposedAction,
      finalAction: 'REVISE_ALIBI',
      appliedCrackDelta: safeCrackDelta,
      appliedGuardDelta: safeGuardDelta,
      auditSummary: `拦截早熟提案【彻底动摇】（破绽 ${nextCrack} < 75）→ 降级为【当场改口】`,
    };
  }

  // 4. 硬校验：互相指责（反咬）必须指向其他合法当事人，并按规则压低对方防备以解锁密档
  if (proposal.proposedAction === 'COUNTER_ACCUSE') {
    const victim = allNpcs.find(
      (n) => n.id === proposal.accuseTargetNpcId && n.id !== targetNpc.id
    );
    if (!victim) {
      return {
        approved: false,
        rejectedReason: '指责对象无效或指向自身，驳回【互相推诿】',
        originalAction: proposal.proposedAction,
        finalAction: 'REVISE_ALIBI',
        appliedCrackDelta: safeCrackDelta,
        appliedGuardDelta: safeGuardDelta,
        auditSummary: '拦截无效指责对象 → 规则层转为【当场改口】',
      };
    }
    const victimNextGuard = clamp(victim.guard - 28, 0, 100);
    const unlockedId = !victim.secretUnlocked && victimNextGuard <= 40 ? victim.id : undefined;
    return {
      approved: true,
      originalAction: proposal.proposedAction,
      finalAction: 'COUNTER_ACCUSE',
      appliedCrackDelta: safeCrackDelta,
      appliedGuardDelta: safeGuardDelta,
      unlockedSecretNpcId: unlockedId,
      auditSummary: unlockedId
        ? `校验通过【当场改口并推诿】→ ${victim.name} 防备降至 ${victimNextGuard}（≤40），私密证词已松口解锁`
        : `校验通过【当场改口并推诿】→ ${victim.name} 防备压低至 ${victimNextGuard}，二人口径出现裂痕`,
    };
  }

  // 5. 硬校验：铁证命中且破绽已达 75 时，强制击穿防线交底
  if (
    hitCoreContradiction &&
    usedHardEvidence &&
    nextCrack >= 75 &&
    proposal.proposedAction !== 'CRACK_CONFESS'
  ) {
    return {
      approved: false,
      rejectedReason: `铁证命中且破绽已达 ${nextCrack}（≥75），禁止继续圆谎`,
      originalAction: proposal.proposedAction,
      finalAction: 'CRACK_CONFESS',
      appliedCrackDelta: safeCrackDelta,
      appliedGuardDelta: safeGuardDelta,
      auditSummary: `铁证压顶（破绽 ${nextCrack} ≥ 75）→ 规则层强制触发【彻底动摇交底】`,
    };
  }

  return {
    approved: true,
    originalAction: proposal.proposedAction,
    finalAction: proposal.proposedAction,
    appliedCrackDelta: safeCrackDelta,
    appliedGuardDelta: safeGuardDelta,
    auditSummary: `规则校验通过【${actionLabel(proposal.proposedAction)}】（破绽 ${
      safeCrackDelta >= 0 ? '+' : ''
    }${safeCrackDelta}，防备 ${safeGuardDelta >= 0 ? '+' : ''}${safeGuardDelta}）`,
  };
}

export function actionLabel(action: ActionType): string {
  const map: Record<ActionType, string> = {
    REVISE_ALIBI: '当场改口',
    COUNTER_ACCUSE: '改口并推诿他人',
    LOCK_EVIDENCE: '闭口锁档',
    CRACK_CONFESS: '彻底动摇交底',
    EVADE_SOFT: '含糊搪塞',
  };
  return map[action];
}
