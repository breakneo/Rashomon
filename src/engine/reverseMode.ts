import type { CaseDefinition, EmotionMood, NpcProfile } from './types';

export type ReverseTactic = 'deny' | 'excuse' | 'frame';
export type DilemmaOutcome = 'mutual_hold' | 'first_strike' | 'betrayed' | 'mutual_bite';

export interface AllyBond {
  npcId: string;
  name: string;
  title: string;
  portraitKey: string;
  /** 攻守同盟信任度（0-100）：>=60 攻守同盟，35-59 心生猜忌，<35 反目欲咬 */
  trust: number;
  betrayedCount: number;
}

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
  dilemmaOutcome: DilemmaOutcome;
  dilemmaLabel: string;
  dilemmaSummary: string;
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
  allies: AllyBond[];
  challenges: ReverseChallenge[];
  roundIndex: number;
  suspicion: number;
  poise: number;
  frameCount: number;
  history: ReverseTurnRecord[];
  ending: ReverseEnding | null;
}

export const TACTIC_META: Record<ReverseTactic, { label: string; badge: string; hint: string }> = {
  deny: {
    label: '守盟硬顶',
    badge: '保同盟 · 高风险',
    hint: '不攀咬同伙，以礼法权势正面顶住主审；若同伙亦守口如瓶，可借攻守同盟压低怀疑',
  },
  excuse: {
    label: '巧辞圆谎',
    badge: '保同盟 · 稳妥',
    hint: '不撕破脸，以时辰错看、灯影晃动化解破绽；波动最稳，但若同伙反水仍会受牵连',
  },
  frame: {
    label: '抢先甩锅',
    badge: '背刺 · 囚徒博弈',
    hint: '先发制人祸水东引：若对方尚未反水可立减重嫌金蝉脱壳，但对方信任暴跌后下轮必怒而反咬',
  },
};

export function getAllyStance(trust: number): { label: string; tone: 'ally' | 'wary' | 'hostile' } {
  if (trust >= 60) return { label: '攻守同盟', tone: 'ally' };
  if (trust >= 35) return { label: '心生猜忌', tone: 'wary' };
  return { label: '反目欲咬', tone: 'hostile' };
}

/** 根据当前选中的策略与甩锅对象，动态生成 2 条严丝合缝的参考托词（彻底消除策略与托词重复/冲突） */
export function buildContextualRhetoricChips(
  challenge: ReverseChallenge,
  tactic: ReverseTactic,
  targetNpcName?: string
): { label: string; text: string }[] {
  const shortEv = challenge.evidenceLabel.replace(/^.*?·\s*/, '');
  if (tactic === 'deny') {
    return [
      {
        label: '按制据理硬顶',
        text: `大人明鉴，${challenge.mySlipTimeLabel}本就按制行事，单凭${shortEv}岂能妄加揣测？下官所言句句属实，绝无半点虚妄。`,
      },
      {
        label: '以体统反压',
        text: `此事关乎公门体统与职守规制，岂容断章取义？若无实证定谳，下官恕难认下这等莫须有之过。`,
      },
    ];
  }
  if (tactic === 'excuse') {
    return [
      {
        label: '推说刻漏记岔',
        text: `回大人，当夜变起仓促，${challenge.mySlipTimeLabel}前后人来人往，下官许是一时记岔了先后刻漏，绝非有意欺瞒。`,
      },
      {
        label: '称灯影昏暗误看',
        text: `当时天色晦暗、人声杂乱，${shortEv}所记与下官印象略有出入实属情理之中，下官绝未越雷池半步。`,
      },
    ];
  }
  const target = targetNpcName || '同僚';
  return [
    {
      label: `指${target}趁乱生事`,
      text: `大人切莫被表象蒙蔽！${challenge.mySlipTimeLabel}真正进出要地、最怕此事败露的分明是${target}，他这是贼喊捉贼！`,
    },
    {
      label: `称${target}暗中栽赃`,
      text: `这件${shortEv}背后定有猫腻！${target}早有心抢先脱身，故意拿旧节往我身上泼脏水，请大人即刻严查${target}！`,
    },
  ];
}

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
          label: '守盟按制硬顶',
          text: `大人明鉴，${mySlot.label}本就天色昏暗、人声杂乱，单凭${otherEv ? otherEv.title : '只言片语'}岂能妄定过失？下官所言句句属实，绝无半点虚妄。`,
        },
        {
          tactic: 'excuse',
          label: '推说刻漏听岔',
          text: `回大人，当夜变起仓促，${mySlot.label}前后人来人往，下官许是一时记岔了先后刻漏，但绝未越雷池半步。`,
        },
        {
          tactic: 'frame',
          label: `抢先甩锅${scapegoatName}`,
          text: `大人切莫被表象蒙蔽！当夜真正进出要地、最怕此事败露的分明是${scapegoatName}，他这是贼喊捉贼，故意拿旧节往我身上泼脏水！`,
        },
      ],
    };
  });
}

export function createReverseState(caseDef: CaseDefinition, npcId: string): ReverseGameState {
  const npc = caseDef.npcs.find((n) => n.id === npcId) ?? caseDef.npcs[0];
  const allies: AllyBond[] = caseDef.npcs
    .filter((n) => n.id !== npc.id)
    .map((n, idx) => ({
      npcId: n.id,
      name: n.name,
      title: n.title,
      portraitKey: n.portraitKey,
      // 城府越深（initialGuard 越高）的同伙初始越容易心生戒备
      trust: n.initialGuard >= 60 ? 52 : 64 - idx * 4,
      betrayedCount: 0,
    }));
  return {
    caseDef,
    npc,
    allies,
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

/**
 * 囚徒困境四象限结算：
 * 根据玩家策略（守盟 vs 抢先甩锅）与同伙当轮暗中抉择（沉默护盘 vs 抢先反水），计算博弈收益修正与信任变化。
 */
export function resolvePrisonersDilemma(
  state: ReverseGameState,
  tactic: ReverseTactic,
  targetNpcId?: string
): {
  outcome: DilemmaOutcome;
  label: string;
  summary: string;
  suspicionMod: number;
  poiseMod: number;
  allyNpcId: string;
  allyName: string;
  trustDelta: number;
  fallbackAccompliceNote: string;
} {
  const focusAlly =
    state.allies.find((a) => a.npcId === targetNpcId) ??
    [...state.allies].sort((a, b) => a.trust - b.trust)[0];
  const allyName = focusAlly?.name ?? '同僚';
  const allyNpcId = focusAlly?.npcId ?? '';
  const trust = focusAlly?.trust ?? 55;

  // 同伙暗中决定是否反水：信任 < 38 必反水；信任 < 54 且玩家已高危（怀疑 >= 55）或进入第 3/4 轮后容易抢先自保反水
  const allyDefects =
    trust < 38 ||
    (trust < 54 && (state.suspicion >= 55 || state.roundIndex >= 2));

  const playerDefects = tactic === 'frame';

  if (!playerDefects && !allyDefects) {
    return {
      outcome: 'mutual_hold',
      label: '双双守盟',
      summary: `你未攀咬同僚，${allyName}亦沉默护盘，主审难以挑拨内讧（怀疑 -6，同盟信任 +8）`,
      suspicionMod: -6,
      poiseMod: 4,
      allyNpcId,
      allyName,
      trustDelta: 8,
      fallbackAccompliceNote: '暗自颔首，口风稳住未露破绽',
    };
  }

  if (playerDefects && !allyDefects) {
    return {
      outcome: 'first_strike',
      label: '抢先脱身',
      summary: `趁${allyName}尚在观望时抢先祸水东引，成功引开主审视线（怀疑 -10，但${allyName}信任暴跌 -36，下轮恐怒而反咬）`,
      suspicionMod: -10,
      poiseMod: 4,
      allyNpcId,
      allyName,
      trustDelta: -36,
      fallbackAccompliceNote: '骤然变色，怒瞪你竟敢抢先过河拆桥！',
    };
  }

  if (!playerDefects && allyDefects) {
    return {
      outcome: 'betrayed',
      label: '遭盟背刺',
      summary: `你仍欲保全同盟，${allyName}却怕被牵连抢先递眼色撇清，令你独扛主审火力（怀疑 +10，同盟信任 -16）`,
      suspicionMod: 10,
      poiseMod: -6,
      allyNpcId,
      allyName,
      trustDelta: -16,
      fallbackAccompliceNote: '轻咳撇清，暗将矛头引向你处',
    };
  }

  return {
    outcome: 'mutual_bite',
    label: '公堂互咬',
    summary: `你与${allyName}同时撕破脸皮互泼脏水，主审反倒坐收渔利看清二人心虚（怀疑 +4，双方彻底反目）`,
    suspicionMod: 4,
    poiseMod: -4,
    allyNpcId,
    allyName,
    trustDelta: -24,
    fallbackAccompliceNote: '拍案怒斥：好个狗咬狗，谁也别想脱身！',
  };
}

/** 本地确定性裁判（无云端算力或超时时的公平兜底） */
export function evaluateReverseTurnLocal(
  state: ReverseGameState,
  tactic: ReverseTactic,
  rawDefense: string,
  targetNpcId?: string
): Omit<
  ReverseTurnRecord,
  | 'round'
  | 'watchLabel'
  | 'tactic'
  | 'tacticLabel'
  | 'targetNpcName'
  | 'playerDefense'
  | 'accompliceNpcName'
  | 'dilemmaOutcome'
  | 'dilemmaLabel'
  | 'dilemmaSummary'
> {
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
      suspicionDelta = -2;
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
      suspicionDelta = 5;
      poiseDelta = 4;
    } else if (coherence >= 50) {
      suspicionDelta = 12;
      poiseDelta = -4;
    } else {
      suspicionDelta = 22;
      poiseDelta = -10;
    }
  } else {
    if (coherence >= 68) {
      suspicionDelta = 4;
      poiseDelta = 2;
    } else if (coherence >= 50) {
      suspicionDelta = 12;
      poiseDelta = -6;
    } else {
      suspicionDelta = 26;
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

  return {
    verdictTag,
    coherence,
    suspicionDelta,
    poiseDelta,
    interrogatorReply,
    accompliceNote: '',
    engineSource: 'local-rule-engine',
  };
}

export function applyReverseTurn(
  state: ReverseGameState,
  input: {
    tactic: ReverseTactic;
    playerDefense: string;
    targetNpcId?: string;
    result: Omit<
      ReverseTurnRecord,
      | 'round'
      | 'watchLabel'
      | 'tactic'
      | 'tacticLabel'
      | 'targetNpcName'
      | 'playerDefense'
      | 'accompliceNpcName'
      | 'dilemmaOutcome'
      | 'dilemmaLabel'
      | 'dilemmaSummary'
    >;
  }
): ReverseGameState {
  const challenge = state.challenges[state.roundIndex];
  if (!challenge || state.ending) return state;

  const dilemma = resolvePrisonersDilemma(state, input.tactic, input.targetNpcId);
  const totalSuspicionDelta = input.result.suspicionDelta + dilemma.suspicionMod;
  const totalPoiseDelta = input.result.poiseDelta + dilemma.poiseMod;

  const nextSuspicion = Math.max(0, Math.min(100, state.suspicion + totalSuspicionDelta));
  const nextPoise = Math.max(0, Math.min(100, state.poise + totalPoiseDelta));
  const nextFrameCount = state.frameCount + (input.tactic === 'frame' ? 1 : 0);

  const nextAllies = state.allies.map((a) => {
    if (a.npcId !== dilemma.allyNpcId) return a;
    return {
      ...a,
      trust: Math.max(0, Math.min(100, a.trust + dilemma.trustDelta)),
      betrayedCount: a.betrayedCount + (input.tactic === 'frame' ? 1 : 0),
    };
  });

  const record: ReverseTurnRecord = {
    round: challenge.round,
    watchLabel: challenge.watchLabel,
    tactic: input.tactic,
    tacticLabel: TACTIC_META[input.tactic].label,
    targetNpcName: input.tactic === 'frame' ? dilemma.allyName : undefined,
    playerDefense: input.playerDefense.trim(),
    verdictTag: input.result.verdictTag,
    coherence: input.result.coherence,
    suspicionDelta: totalSuspicionDelta,
    poiseDelta: totalPoiseDelta,
    dilemmaOutcome: dilemma.outcome,
    dilemmaLabel: dilemma.label,
    dilemmaSummary: dilemma.summary,
    interrogatorReply: input.result.interrogatorReply,
    accompliceNpcName: dilemma.allyName,
    accompliceNote: input.result.accompliceNote || dilemma.fallbackAccompliceNote,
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
      body: `熬不到五更天明，你的重重托词终被当堂主审层层剥穿。${state.caseDef.caseBookTitle || '史册'}如实记下你在公堂上的失态与破绽，再无脱身余地。`,
    };
  } else if (isLastRound) {
    if (nextSuspicion < 65) {
      ending = {
        id: 'escaped',
        stamp: '金蝉\n脱壳',
        grade: '甲等 · 全身而退',
        title: '巧舌脱身，全身而退',
        body: `五更鸡鸣，烛火燃尽。你化身${state.npc.name}在四轮铁证与同僚暗算间进退有度，成功洗脱重嫌、金蝉脱壳！百年之后，${state.caseDef.caseBookTitle || '史册'}上干干净净，竟未沾染你半点墨迹。`,
      };
    } else {
      ending = {
        id: 'framed',
        stamp: '借刀\n脱身',
        grade: '乙等 · 祸水东引',
        title: '惊险过关，疑云另嫁',
        body: `虽在公堂上数度险象环生，你仍借${nextFrameCount > 0 ? '抢先甩锅与囚徒博弈' : '曲辞回护'}熬至天明。主审官满腹疑窦却苦无必杀铁证，只得暂搁卷宗，留待后世评说。`,
      };
    }
  }

  return {
    ...state,
    allies: nextAllies,
    roundIndex: isLastRound ? state.roundIndex : nextRoundIndex,
    suspicion: nextSuspicion,
    poise: nextPoise,
    frameCount: nextFrameCount,
    history: [...state.history, record],
    ending,
  };
}
