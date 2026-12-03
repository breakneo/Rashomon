import type { CaseDefinition, EmotionMood, NpcProfile } from './types';

export type ReverseTactic = 'deny' | 'excuse' | 'frame';

export interface ReverseChallenge {
  round: number;
  watchLabel: string;
  ruleId: string;
  mySlipId: string;
  mySlipTimeLabel: string;
  mySlipSummary: string;
  mySlipText: string;
  evidenceId: string;
  evidenceLabel: string;
  evidenceText: string;
  /** 复用现有 50 条预录配音的角色与文本（零新增语音） */
  evidenceVoiceRole: string;
  evidenceVoiceText: string;
  interrogatorPrompt: string;
  keywords: string[];
  quickReplies: { tactic: ReverseTactic; label: string; text: string }[];
}

export interface ReverseTurnRecord {
  round: number;
  watchLabel: string;
  tactic: ReverseTactic;
  tacticLabel: string;
  targetNpcName?: string;
  playerDefense: string;
  verdictTag: '密不透风' | '勉强过关' | '露出马脚' | '自相矛盾';
  coherence: number;
  suspicionDelta: number;
  poiseDelta: number;
  interrogatorReply: string;
  accompliceNpcName?: string;
  accompliceNote?: string;
  engineSource: 'modelscope-api' | 'local-rule-engine';
  modelName?: string;
}

export interface ReverseEnding {
  id: 'escaped' | 'framed' | 'busted';
  stamp: string;
  grade: string;
  title: string;
  body: string;
}

export interface ReverseGameState {
  caseDef: CaseDefinition;
  npc: NpcProfile;
  challenges: ReverseChallenge[];
  roundIndex: number;
  suspicion: number;
  poise: number;
  frameCount: number;
  history: ReverseTurnRecord[];
  ending: ReverseEnding | null;
}

export const TACTIC_META: Record<ReverseTactic, { label: string; hint: string }> = {
  deny: { label: '硬顶撇清', hint: '以礼法或权势强压主审官；言之成理压怀疑最狠，说露馅则怀疑暴涨' },
  excuse: { label: '借口圆谎', hint: '顺势编造时辰、光影或听岔借口；稳妥控场，波动最平缓' },
  frame: { label: '祸水东引', hint: '把矛盾推给同堂另一位证人；易转移焦点，但会惹怒同伙当堂反咬' },
};

const WATCH_BY_ROUND = ['一更', '二更', '四更', '五更'];

function extractKeywords(text: string): string[] {
  const cleaned = text.replace(/[，。！？、“”‘’：；（）《》\s·]/g, ' ');
  const tokens = cleaned.split(/\s+/).filter((t) => t.length >= 2);
  const picks: string[] = [];
  for (const t of tokens) {
    if (t.length <= 4) picks.push(t);
    else {
      picks.push(t.slice(0, 2), t.slice(2, 4));
    }
    if (picks.length >= 10) break;
  }
  return Array.from(new Set(picks));
}

/** 为玩家选定的任意 NPC 构造 4 轮真实公堂质询（100% 复用卷宗已有矛盾、物证与预录语音） */
export function buildReverseChallenges(caseDef: CaseDefinition, npcId: string): ReverseChallenge[] {
  const npc = caseDef.npcs.find((n) => n.id === npcId) ?? caseDef.npcs[0];
  const others = caseDef.npcs.filter((n) => n.id !== npc.id);
  const npcSlipIds = new Set(caseDef.slips.filter((s) => s.npcId === npc.id).map((s) => s.id));

  // 优先选针对该 NPC 的矛盾规则，其次选牵涉该 NPC 证词的规则，最后补足至 4 轮
  const primary = caseDef.contradictions.filter((r) => r.speakerNpcId === npc.id);
  const secondary = caseDef.contradictions.filter(
    (r) => r.speakerNpcId !== npc.id && (npcSlipIds.has(r.pair[0]) || npcSlipIds.has(r.pair[1]))
  );
  const fallbackRules = caseDef.contradictions.filter(
    (r) => !primary.includes(r) && !secondary.includes(r)
  );
  const picked = [...primary, ...secondary, ...fallbackRules].slice(0, 4);

  return picked.map((rule, idx) => {
    const [idA, idB] = rule.pair;
    const mySlipId = npcSlipIds.has(idA)
      ? idA
      : npcSlipIds.has(idB)
        ? idB
        : caseDef.slips.find((s) => s.npcId === npc.id && !s.locked)?.id ?? caseDef.slips[0].id;
    const otherId = idA === mySlipId ? idB : idA;
    const mySlip = caseDef.slips.find((s) => s.id === mySlipId) ?? caseDef.slips[0];
    const mySlot = caseDef.timeSlots[mySlip.timeIndex] ?? caseDef.timeSlots[0];

    const otherEv = caseDef.evidences.find((e) => e.id === otherId);
    const otherSlip = caseDef.slips.find((s) => s.id === otherId);
    const otherNpc = otherSlip ? caseDef.npcs.find((n) => n.id === otherSlip.npcId) : null;

    const evidenceLabel = otherEv
      ? `呈堂物证 · ${otherEv.title}`
      : otherSlip && otherNpc
        ? `${otherNpc.name}证词 · ${caseDef.timeSlots[otherSlip.timeIndex]?.label ?? ''}`
        : `公堂卷宗线索`;
    const evidenceText = otherEv
      ? otherEv.detail
      : otherSlip
        ? otherSlip.originalText
        : rule.note;
    const evidenceVoiceRole = otherEv ? 'narrator' : otherSlip?.npcId || 'narrator';
    const evidenceVoiceText = otherEv ? `${otherEv.title}。${otherEv.detail}` : evidenceText;

    const scapegoatName = others[idx % Math.max(1, others.length)]?.name ?? '同僚';
    const interrogatorPrompt = otherEv
      ? `${npc.name}！你口称「${mySlip.summary}」，可案前物证「${otherEv.title}」分明与之抵牾，你作何解释？`
      : `${npc.name}！${otherNpc ? `${otherNpc.name}当堂言称` : '案卷另载'}「${otherSlip?.summary ?? rule.note}」，与你在${mySlot.label}的说法南辕北辙，莫非有人在公堂撒谎？`;

    return {
      round: idx + 1,
      watchLabel: WATCH_BY_ROUND[idx] ?? '五更',
      ruleId: rule.id,
      mySlipId: mySlip.id,
      mySlipTimeLabel: mySlot.label,
      mySlipSummary: mySlip.summary,
      mySlipText: mySlip.originalText,
      evidenceId: otherId,
      evidenceLabel,
      evidenceText,
      evidenceVoiceRole,
      evidenceVoiceText,
      interrogatorPrompt,
      keywords: extractKeywords(`${mySlip.summary} ${evidenceLabel} ${evidenceText} ${scapegoatName}`),
      quickReplies: [
        {
          tactic: 'deny',
          label: '按礼制硬顶',
          text: `大人明鉴，${mySlot.label}本就天色昏暗、人声杂乱，单凭${otherEv ? otherEv.title : '旁人一面之词'}岂能定罪？下官所言句句属实，绝无半点虚妄。`,
        },
        {
          tactic: 'excuse',
          label: '推说时辰听岔',
          text: `回大人，当夜变起仓促，${mySlot.label}前后人来人往，下官许是一时记岔了先后刻漏，但绝未越雷池半步。`,
        },
        {
          tactic: 'frame',
          label: `反咬${scapegoatName}`,
          text: `大人切莫被表象蒙蔽！当夜真正进出要地、最怕此事败露的分明是${scapegoatName}，他这是贼喊捉贼，故意拿旧节往我身上泼脏水！`,
        },
      ],
    };
  });
}

export function createReverseState(caseDef: CaseDefinition, npcId: string): ReverseGameState {
  const npc = caseDef.npcs.find((n) => n.id === npcId) ?? caseDef.npcs[0];
  return {
    caseDef,
    npc,
    challenges: buildReverseChallenges(caseDef, npc.id),
    roundIndex: 0,
    suspicion: 20,
    poise: 75,
    frameCount: 0,
    history: [],
    ending: null,
  };
}

export function getReverseMood(suspicion: number, poise: number): EmotionMood {
  if (suspicion >= 82 || poise <= 25) return 'broken';
  if (suspicion >= 58 || poise <= 48) return 'sweating';
  if (suspicion >= 35) return 'guarded';
  return 'calm';
}

/** 本地确定性裁判（无 API Key 或网络超时时的即时公平兜底） */
export function evaluateReverseTurnLocal(
  state: ReverseGameState,
  tactic: ReverseTactic,
  rawDefense: string,
  targetNpcId?: string
): Omit<ReverseTurnRecord, 'round' | 'watchLabel' | 'tactic' | 'tacticLabel' | 'targetNpcName' | 'playerDefense' | 'accompliceNpcName'> {
  const challenge = state.challenges[state.roundIndex];
  const defense = rawDefense.trim();
  const len = defense.length;
  const repeated = state.history.some((h) => h.playerDefense.trim() === defense);
  const hitKeywords = challenge.keywords.filter((kw) => kw.length >= 2 && defense.includes(kw)).length;
  const targetNpc = state.caseDef.npcs.find((n) => n.id === targetNpcId);
  const mentionsTarget = Boolean(targetNpc && defense.includes(targetNpc.name));

  let coherence = 48;
  if (len < 8) coherence -= 24;
  else if (len >= 18 && len <= 120) coherence += 16;
  else if (len > 120) coherence += 10;

  coherence += Math.min(24, hitKeywords * 7);
  if (tactic === 'frame' && mentionsTarget) coherence += 10;
  if (repeated) coherence -= 28;
  if (state.poise >= 70) coherence += 4;
  if (state.poise <= 35) coherence -= 6;
  coherence = Math.max(8, Math.min(96, coherence));

  let suspicionDelta = 16;
  let poiseDelta = -4;
  if (tactic === 'deny') {
    if (coherence >= 72) {
      suspicionDelta = -4;
      poiseDelta = 8;
    } else if (coherence >= 54) {
      suspicionDelta = 12;
      poiseDelta = -4;
    } else {
      suspicionDelta = 28;
      poiseDelta = -14;
    }
  } else if (tactic === 'excuse') {
    if (coherence >= 70) {
      suspicionDelta = 4;
      poiseDelta = 4;
    } else if (coherence >= 50) {
      suspicionDelta = 12;
      poiseDelta = -4;
    } else {
      suspicionDelta = 22;
      poiseDelta = -10;
    }
  } else {
    // frame 祸水东引
    if (coherence >= 68) {
      suspicionDelta = -2;
      poiseDelta = 2;
    } else if (coherence >= 50) {
      suspicionDelta = 10;
      poiseDelta = -6;
    } else {
      suspicionDelta = 25;
      poiseDelta = -12;
    }
  }

  const verdictTag: ReverseTurnRecord['verdictTag'] =
    coherence >= 78 ? '密不透风' : coherence >= 58 ? '勉强过关' : coherence >= 38 ? '露出马脚' : '自相矛盾';

  const interrogatorReply =
    verdictTag === '密不透风'
      ? `主审官凝视良久，指节轻叩案卷：“你这番说辞倒是滴水不漏。暂且记档，可本官倒要看看，下一件物证你还能否圆得过去！”`
      : verdictTag === '勉强过关'
        ? `主审官冷哼一声，挥笔圈下眉批：“听上去似有几分道理，却仍留着含糊之处。你既不肯吐实，便再听本官下一问！”`
        : verdictTag === '露出马脚'
          ? `主审官猛拍惊堂木：“前言不搭后语！${challenge.evidenceLabel}铁证当前，你竟还敢拿空话搪塞，额头冷汗都瞒不住了！”`
          : `主审官厉声喝断：“一派胡言！${repeated ? '来来回回只背旧词，' : ''}你这几句辩解反倒坐实了心虚，本官已记你重嫌！”`;

  const accompliceNote =
    tactic === 'frame' && targetNpc
      ? `血口喷人！你休想拉我垫背！`
      : verdictTag === '密不透风'
        ? `他竟连这关都蒙混过去了……`
        : verdictTag === '自相矛盾'
          ? `糟了，他自己先露怯了！`
          : `且看大人信不信这套鬼话。`;

  return {
    verdictTag,
    coherence,
    suspicionDelta,
    poiseDelta,
    interrogatorReply,
    accompliceNote,
    engineSource: 'local-rule-engine',
  };
}

export function applyReverseTurn(
  state: ReverseGameState,
  input: {
    tactic: ReverseTactic;
    playerDefense: string;
    targetNpcId?: string;
    result: Omit<ReverseTurnRecord, 'round' | 'watchLabel' | 'tactic' | 'tacticLabel' | 'targetNpcName' | 'playerDefense' | 'accompliceNpcName'>;
  }
): ReverseGameState {
  const challenge = state.challenges[state.roundIndex];
  if (!challenge || state.ending) return state;

  const others = state.caseDef.npcs.filter((n) => n.id !== state.npc.id);
  const targetNpc = input.targetNpcId ? state.caseDef.npcs.find((n) => n.id === input.targetNpcId) : others[0];

  const nextSuspicion = Math.max(0, Math.min(100, state.suspicion + input.result.suspicionDelta));
  const nextPoise = Math.max(0, Math.min(100, state.poise + input.result.poiseDelta));
  const nextFrameCount = state.frameCount + (input.tactic === 'frame' ? 1 : 0);

  const record: ReverseTurnRecord = {
    round: challenge.round,
    watchLabel: challenge.watchLabel,
    tactic: input.tactic,
    tacticLabel: TACTIC_META[input.tactic].label,
    targetNpcName: input.tactic === 'frame' ? targetNpc?.name : undefined,
    playerDefense: input.playerDefense.trim(),
    verdictTag: input.result.verdictTag,
    coherence: input.result.coherence,
    suspicionDelta: input.result.suspicionDelta,
    poiseDelta: input.result.poiseDelta,
    interrogatorReply: input.result.interrogatorReply,
    accompliceNpcName: targetNpc?.name,
    accompliceNote: input.result.accompliceNote,
    engineSource: input.result.engineSource,
    modelName: input.result.modelName,
  };

  const nextRoundIndex = state.roundIndex + 1;
  const isLastRound = nextRoundIndex >= state.challenges.length;
  let ending: ReverseEnding | null = null;

  if (nextSuspicion >= 100) {
    ending = {
      id: 'busted',
      stamp: '当堂\n伏诛',
      grade: '丙等 · 铁证如山',
      title: '辞穷理屈，当堂画押',
      body: `熬不到五更天明，你的重重谎言终被 AI 主审官层层剥穿。${state.caseDef.caseBookTitle || '史册'}如实记下你在公堂上的失态与破绽，这桩旧案再无翻身余地。`,
    };
  } else if (isLastRound) {
    if (nextSuspicion < 65) {
      ending = {
        id: 'escaped',
        stamp: '瞒天\n过海',
        grade: '甲等 · 执词乱史',
        title: '巧舌如簧，史笔蒙尘',
        body: `五更鸡鸣，烛火燃尽。你以${state.npc.name}之身在四轮铁证夹击下始终稳住阵脚，竟令主审官无从下笔！百年之后，后人读到的已是经你亲口篡改的官样文章。`,
      };
    } else {
      ending = {
        id: 'framed',
        stamp: '借刀\n脱身',
        grade: '乙等 · 祸水东引',
        title: '惊险过关，疑云另嫁',
        body: `虽在公堂上数度险象环生，你仍借${nextFrameCount > 0 ? '祸水东引之策' : '含糊托词'}撑至天明。主审官满腹疑窦却苦无必杀铁证，只得暂搁卷宗，留待后世评说。`,
      };
    }
  }

  return {
    ...state,
    roundIndex: isLastRound ? state.roundIndex : nextRoundIndex,
    suspicion: nextSuspicion,
    poise: nextPoise,
    frameCount: nextFrameCount,
    history: [...state.history, record],
    ending,
  };
}
