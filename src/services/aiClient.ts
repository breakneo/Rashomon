import type { AiActionProposal, CaseDefinition, DifficultyTier, GameState } from '../engine/types';
import { buildLocalProposal, getCardLabel, getRulesForTier, previewClash } from '../engine/gameReducer';
import { PLAYABLE_CASES } from '../cases';
import { buildAssetPoolFromCases } from '../../server/assetPoolCore.mjs';
import { DEFAULT_GENRE_ID } from '../../server/genreConfig.mjs';
import type { CaseValidationResult } from '../../server/caseValidator.mjs';

export type UserLlmProvider = 'modelscope' | 'dashscope';

export interface ClashRequestPayload {
  state: GameState;
  idA: string;
  idB: string;
  question?: string;
  userApiKey?: string;
  userProvider?: UserLlmProvider;
  userModel?: string;
}

const cardText = (state: GameState, id: string) =>
  state.slips.find((s) => s.id === id)?.currentText ??
  state.caseDef.evidences.find((e) => e.id === id)?.detail ??
  '';

/**
 * 请求大模型生成“这个人此刻会怎么说”；
 * 结果是否改口、数值如何变化，完全由规则层决定。
 * 无密钥 / 超时 / 解析失败时自动使用本地台词，游戏照常进行。
 */
export async function requestClashProposal(p: ClashRequestPayload): Promise<AiActionProposal> {
  const { state, idA, idB, question, userApiKey, userProvider, userModel } = p;
  const local = buildLocalProposal(state, idA, idB);
  const { rule, speaker, outcome } = previewClash(state, idA, idB);
  if (!speaker) return local;
  const profile = state.caseDef.npcs.find((n) => n.id === speaker.id)!;
  const tierRules = getRulesForTier(state.caseDef.difficultyTier);
  const willConfess = outcome === 'hit' && rule ? speaker.crack + rule.crackDelta >= tierRules.confessAt : false;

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
    const timer = setTimeout(() => controller.abort(), 48_000);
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
        accuseName: outcome === 'hit' && rule?.accuseNpcId ? state.npcs.find((n) => n.id === rule.accuseNpcId)?.name : '',
        userApiKey: userApiKey?.trim() || undefined,
        userProvider: userProvider || 'modelscope',
        userModel: userModel?.trim() || undefined,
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
  supportsCustomCase?: boolean;
  generateRateLimitSec?: number;
  dailyFreeLimit?: number;
}

export interface GenerateCaseRequest {
  prompt: string;
  extraContext?: string;
  eraId?: string;
  genreId?: string;
  difficultyTier?: DifficultyTier;
  existingTitles?: string[];
  userApiKey?: string;
  userProvider?: UserLlmProvider;
  userModel?: string;
}

export interface GenerateCaseResponse {
  ok: boolean;
  code?: string;
  reason?: string;
  retryAfterSec?: number;
  validationErrors?: string[];
  caseDef?: CaseDefinition;
  validation?: CaseValidationResult;
  meta?: {
    modelName: string;
    genreId: string;
    repaired: boolean;
    usedUserApiKey: boolean;
    elapsedMs: number;
    assetPoolCases: string[];
  };
}

/**
 * 动态汇总当前项目全部可用卷宗素材池并请求后端两阶段生成自拟公案（含防死局图校验）
 */
export async function requestGenerateCase(req: GenerateCaseRequest): Promise<GenerateCaseResponse> {
  const assetPool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 180_000);
    const res = await fetch('/api/generate-case', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt: req.prompt.trim(),
        extraContext: req.extraContext?.trim() || undefined,
        eraId: req.eraId || 'any',
        genreId: req.genreId || DEFAULT_GENRE_ID,
        difficultyTier: req.difficultyTier ?? 1,
        existingTitles: req.existingTitles,
        userApiKey: req.userApiKey?.trim() || undefined,
        userProvider: req.userProvider || 'modelscope',
        userModel: req.userModel?.trim() || undefined,
        assetPool,
      }),
    });
    clearTimeout(timer);
    const data = (await res.json()) as GenerateCaseResponse;
    if (!res.ok && !data.reason) {
      return { ok: false, reason: `拟卷服务暂时忙碌（HTTP ${res.status}），请稍后再试` };
    }
    return data;
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      code: aborted ? 'TIMEOUT' : 'NETWORK_ERROR',
      reason: aborted ? '起草耗时偏长，请重试或略作精简后再试' : '无法连接拟卷服务，请稍后重试',
    };
  }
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
        ttsProvider: 'static-gemini-tts',
        supportsCustomCase: true,
        generateRateLimitSec: 60,
        dailyFreeLimit: 1,
      };
    }
    const d = (await res.json()) as Partial<ServerStatus>;
    return {
      hasServerApiKey: Boolean(d.hasServerApiKey),
      modelName: d.modelName || 'Qwen/Qwen3.8-Flash-Next',
      hasDashScopeKey: Boolean(d.hasDashScopeKey),
      hasLocalTts: Boolean(d.hasLocalTts),
      asrProvider: d.asrProvider || 'modelscope-qwen3-asr',
      ttsProvider: d.ttsProvider || 'static-gemini-tts',
      supportsCustomCase: d.supportsCustomCase !== false,
      generateRateLimitSec: d.generateRateLimitSec ?? 60,
      dailyFreeLimit: d.dailyFreeLimit ?? 1,
    };
  } catch {
    return {
      hasServerApiKey: false,
      modelName: '本地推演',
      hasDashScopeKey: false,
      hasLocalTts: false,
      asrProvider: 'modelscope-qwen3-asr',
      ttsProvider: 'static-gemini-tts',
      supportsCustomCase: false,
      generateRateLimitSec: 60,
      dailyFreeLimit: 1,
    };
  }
}
