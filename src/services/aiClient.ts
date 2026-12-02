import type { AiActionProposal, GameState } from '../engine/types';
import { buildLocalProposal, getCardLabel, previewClash, RULES } from '../engine/gameReducer';

export interface ClashRequestPayload {
  state: GameState;
  idA: string;
  idB: string;
  question?: string;
  userApiKey?: string;
}

const cardText = (state: GameState, id: string) =>
  state.slips.find((s) => s.id === id)?.currentText ??
  state.caseDef.evidences.find((e) => e.id === id)?.detail ??
  '';

/**
 * 请求魔搭大模型生成“这个人此刻会怎么说”；
 * 结果是否改口、数值如何变化，完全由规则层决定。
 * 无密钥 / 超时 / 解析失败时自动使用本地台词，游戏照常进行。
 */
export async function requestClashProposal(p: ClashRequestPayload): Promise<AiActionProposal> {
  const { state, idA, idB, question, userApiKey } = p;
  const local = buildLocalProposal(state, idA, idB);
  const { rule, speaker, outcome } = previewClash(state, idA, idB);
  if (!speaker) return local;
  const profile = state.caseDef.npcs.find((n) => n.id === speaker.id)!;
  const willConfess = outcome === 'hit' && rule ? speaker.crack + rule.crackDelta >= RULES.confessAt : false;

  const recentReplies = state.log
    .filter((l) => l.speakerNpcId === speaker.id)
    .slice(-3)
    .map((l) => l.dialogue);
  const coreFacts = willConfess
    ? profile.confessFactsSummary || profile.confessText
    : outcome === 'bluff' && rule?.bluff
      ? rule.bluff.coreFacts || rule.bluff.newText
      : outcome === 'hit' && rule
        ? rule.coreFacts || rule.newText
        : '';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);
    const res = await fetch('/api/clash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        caseTitle: state.caseDef.title,
        eraSetting: state.caseDef.eraSetting || state.caseDef.eraLine,
        interrogatorRole: state.caseDef.interrogatorRole || state.caseDef.playerRole,
        outcome,
        willConfess,
        turn: state.turn + 1,
        speaker: {
          id: speaker.id,
          name: speaker.name,
          title: speaker.title,
          secretMotive: profile.secretMotive,
          crack: speaker.crack,
          guard: speaker.guard,
          memory: speaker.memory,
        },
        cardA: { label: getCardLabel(state, idA), text: cardText(state, idA) },
        cardB: { label: getCardLabel(state, idB), text: cardText(state, idB) },
        question: question?.trim() || '',
        coreFacts,
        recentReplies,
        accuseName: rule?.accuseNpcId ? state.npcs.find((n) => n.id === rule.accuseNpcId)?.name : '',
        userApiKey: userApiKey?.trim() || undefined,
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return local;
    const data = (await res.json()) as {
      ok?: boolean;
      dialogue?: string;
      proposedAction?: AiActionProposal['proposedAction'];
      modelName?: string;
    };
    if (!data.ok || !data.dialogue) return local;
    return {
      speakerNpcId: speaker.id,
      proposedAction: data.proposedAction ?? local.proposedAction,
      dialogue: data.dialogue,
      engineSource: 'modelscope-api',
      modelName: data.modelName || 'Qwen/Qwen3.8-Flash-Next',
    };
  } catch {
    return local;
  }
}

export interface ServerStatus {
  hasServerApiKey: boolean;
  modelName: string;
  hasDashScopeKey: boolean;
  hasLocalTts: boolean;
  asrProvider: string;
  ttsProvider: string;
}

export async function fetchServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return {
        hasServerApiKey: false,
        modelName: '本地推演',
        hasDashScopeKey: false,
        hasLocalTts: false,
        asrProvider: 'modelscope-qwen3-asr',
        ttsProvider: 'browser-speech',
      };
    }
    const d = (await res.json()) as Partial<ServerStatus>;
    return {
      hasServerApiKey: Boolean(d.hasServerApiKey),
      modelName: d.modelName || 'Qwen/Qwen3.8-Flash-Next',
      hasDashScopeKey: Boolean(d.hasDashScopeKey),
      hasLocalTts: Boolean(d.hasLocalTts),
      asrProvider: d.asrProvider || 'modelscope-qwen3-asr',
      ttsProvider: d.ttsProvider || 'browser-speech',
    };
  } catch {
    return {
      hasServerApiKey: false,
      modelName: '本地推演',
      hasDashScopeKey: false,
      hasLocalTts: false,
      asrProvider: 'modelscope-qwen3-asr',
      ttsProvider: 'browser-speech',
    };
  }
}
