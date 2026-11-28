import type { AiActionProposal, GameState } from '../engine/types';
import { buildLocalProposal, findMatchedContradiction, getCardLabel } from '../engine/gameReducer';

export interface ClashRequestPayload {
  state: GameState;
  idA: string;
  idB: string;
  question?: string;
  userApiKey?: string;
}

/**
 * 统一推理客户端：优先请求服务端转发魔搭 API Inference，
 * 若未配置密钥、网络异常或超时，则自动透明切换本地确定性推演引擎，绝不卡死或崩盘。
 */
export async function requestClashProposal(
  payload: ClashRequestPayload
): Promise<AiActionProposal> {
  const { state, idA, idB, question, userApiKey } = payload;
  const matched = findMatchedContradiction(state.caseDef, idA, idB);
  const localFallback = buildLocalProposal(state, idA, idB, question);

  const slipA = state.slips.find((s) => s.id === idA);
  const slipB = state.slips.find((s) => s.id === idB);
  const targetNpcId = matched?.targetNpcId ?? slipA?.npcId ?? slipB?.npcId ?? state.npcs[0].id;
  const targetNpc = state.npcs.find((n) => n.id === targetNpcId) ?? state.npcs[0];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);

    const res = await fetch('/api/clash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        caseTitle: state.caseDef.title,
        round: state.round,
        maxRounds: state.maxRounds,
        cardALabel: getCardLabel(state, idA),
        cardBLabel: getCardLabel(state, idB),
        cardAText:
          slipA?.currentText ??
          state.caseDef.evidences.find((e) => e.id === idA)?.detail ??
          '',
        cardBText:
          slipB?.currentText ??
          state.caseDef.evidences.find((e) => e.id === idB)?.detail ??
          '',
        question: question?.trim() || '',
        hitCoreContradiction: Boolean(matched?.isCore),
        targetNpc,
        otherNpcs: state.npcs
          .filter((n) => n.id !== targetNpc.id)
          .map((n) => ({ id: n.id, name: n.name, title: n.title, guard: n.guard })),
        suggestedSlipId: matched?.revisedSlipId ?? slipA?.id ?? slipB?.id,
        suggestedAccuseId: matched?.accuseTargetNpcId,
        userApiKey: userApiKey?.trim() || undefined,
      }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      return localFallback;
    }

    const data = (await res.json()) as {
      ok?: boolean;
      proposal?: Partial<AiActionProposal>;
      engineSource?: 'modelscope-api' | 'local-rule-engine';
      modelName?: string;
    };

    if (!data.ok || !data.proposal || !data.proposal.dialogue) {
      return localFallback;
    }

    return {
      ...localFallback,
      ...data.proposal,
      targetNpcId: data.proposal.targetNpcId || localFallback.targetNpcId,
      revisedSlipId: data.proposal.revisedSlipId || localFallback.revisedSlipId,
      accuseTargetNpcId: data.proposal.accuseTargetNpcId || localFallback.accuseTargetNpcId,
      engineSource: data.engineSource || 'modelscope-api',
      modelName: data.modelName || 'Qwen/Qwen3.8-Flash-Next',
    };
  } catch {
    return localFallback;
  }
}

export async function fetchServerStatus(): Promise<{
  hasServerApiKey: boolean;
  modelName: string;
}> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { hasServerApiKey: false, modelName: '本地确定性推演引擎' };
    const data = (await res.json()) as { hasServerApiKey?: boolean; modelName?: string };
    return {
      hasServerApiKey: Boolean(data.hasServerApiKey),
      modelName: data.modelName || 'Qwen/Qwen3.8-Flash-Next',
    };
  } catch {
    return { hasServerApiKey: false, modelName: '本地确定性推演引擎' };
  }
}
