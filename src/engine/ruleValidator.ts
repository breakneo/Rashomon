import type { ActionType, AiActionProposal, NpcState, RuleValidationResult } from './types';

export interface ValidateContext {
  targetNpc: NpcState;
  allNpcs: NpcState[];
  hitCoreContradiction: boolean;
  usedHardEvidence: boolean;
}

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(val)));

/**
 * 确定性律法规则仲裁器（RuleValidator）
 * 硬原则：大模型只负责提案与台词，行动合法性与阈值门控 100% 由代码裁决。
 */
export function validateAiProposal(
  proposal: AiActionProposal,
  ctx: ValidateContext
): RuleValidationResult {
  const { targetNpc, allNpcs, hitCoreContradiction, usedHardEvidence } = ctx;

  // 1. 限制单轮数值增量范围，防止模型幻觉一次把数值拉爆或归零
  const safeCrackDelta = clamp(proposal.crackDelta, -10, hitCoreContradiction ? 45 : 20);
  const safeGuardDelta = clamp(proposal.guardDelta, -25, 30);
  const nextCrack = clamp(targetNpc.crack + safeCrackDelta, 0, 100);
  const nextGuard = clamp(targetNpc.guard + safeGuardDelta, 0, 100);

  // 2. 硬校验：LOCK_EVIDENCE（缄口锁档）必须满足戒备 >= 80
  if (proposal.proposedAction === 'LOCK_EVIDENCE' && nextGuard < 80) {
    const fallbackAction = hitCoreContradiction ? 'REVISE_ALIBI' : 'EVADE_SOFT';
    return {
      approved: false,
      rejectedReason: `戒备值仅 ${nextGuard}（未达 80 锁档红线），驳回【缄口锁档】`,
      originalAction: proposal.proposedAction,
      finalAction: fallbackAction,
      appliedCrackDelta: hitCoreContradiction ? Math.max(safeCrackDelta, 24) : safeCrackDelta,
      appliedGuardDelta: safeGuardDelta,
      auditSummary: `拦截越权提案【缄口锁档】（戒备 ${nextGuard} < 80）→ 规则层强制重算为【${
        fallbackAction === 'REVISE_ALIBI' ? '朱批改口' : '试探搪塞'
      }】`,
    };
  }

  // 3. 硬校验：CRACK_CONFESS（防线崩溃认罪）必须满足破绽 >= 75 且至少命中核心矛盾或铁证
  if (proposal.proposedAction === 'CRACK_CONFESS' && (nextCrack < 75 || (!hitCoreContradiction && !usedHardEvidence))) {
    return {
      approved: false,
      rejectedReason: `破绽 ${nextCrack} 未达 75 阈值或缺乏铁证支撑，驳回【提前认罪】`,
      originalAction: proposal.proposedAction,
      finalAction: 'REVISE_ALIBI',
      appliedCrackDelta: safeCrackDelta,
      appliedGuardDelta: safeGuardDelta,
      auditSummary: `拦截早熟提案【防线崩溃】（破绽 ${nextCrack} < 75）→ 降级为【朱批改口】继续博弈`,
    };
  }

  // 4. 硬校验：COUNTER_ACCUSE（反咬甩锅）目标必须为另一位合法当事人，且会触发动摇降戒备
  if (proposal.proposedAction === 'COUNTER_ACCUSE') {
    const victim = allNpcs.find(
      (n) => n.id === proposal.accuseTargetNpcId && n.id !== targetNpc.id
    );
    if (!victim) {
      return {
        approved: false,
        rejectedReason: '反咬目标无效或指向自身，驳回【反咬甩锅】',
        originalAction: proposal.proposedAction,
        finalAction: 'REVISE_ALIBI',
        appliedCrackDelta: safeCrackDelta,
        appliedGuardDelta: safeGuardDelta,
        auditSummary: '拦截无效反咬目标 → 规则层转为【朱批改口】',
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
        ? `核验通过【反咬甩锅】→ ${victim.name} 戒备骤降至 ${victimNextGuard}（≤40），私密档已解锁！`
        : `核验通过【反咬甩锅】→ ${victim.name} 戒备压低至 ${victimNextGuard}，产生阵营裂痕`,
    };
  }

  // 5. 硬校验：若破绽已 >= 75 且命中铁证，强制升格为崩溃认罪
  if (hitCoreContradiction && usedHardEvidence && nextCrack >= 75 && proposal.proposedAction !== 'CRACK_CONFESS') {
    return {
      approved: false,
      rejectedReason: `铁证命中且破绽已达 ${nextCrack}（≥75），禁止继续圆谎`,
      originalAction: proposal.proposedAction,
      finalAction: 'CRACK_CONFESS',
      appliedCrackDelta: safeCrackDelta,
      appliedGuardDelta: safeGuardDelta,
      auditSummary: `铁证封喉（破绽 ${nextCrack} ≥ 75）→ 规则层强制触发【防线崩溃交底】`,
    };
  }

  return {
    approved: true,
    originalAction: proposal.proposedAction,
    finalAction: proposal.proposedAction,
    appliedCrackDelta: safeCrackDelta,
    appliedGuardDelta: safeGuardDelta,
    auditSummary: `规则核验通过【${actionLabel(proposal.proposedAction)}】（破绽 ${
      safeCrackDelta >= 0 ? '+' : ''
    }${safeCrackDelta}，戒备 ${safeGuardDelta >= 0 ? '+' : ''}${safeGuardDelta}）`,
  };
}

export function actionLabel(action: ActionType): string {
  const map: Record<ActionType, string> = {
    REVISE_ALIBI: '朱批改口',
    COUNTER_ACCUSE: '反咬甩锅',
    LOCK_EVIDENCE: '缄口锁档',
    CRACK_CONFESS: '防线崩溃',
    EVADE_SOFT: '试探搪塞',
  };
  return map[action];
}
