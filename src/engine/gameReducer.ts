import type {
  AiActionProposal,
  AltContradictionEntry,
  AltContradictionPair,
  CaseDefinition,
  ClashCutscene,
  ClashLog,
  ContradictionRule,
  DifficultyTier,
  EmotionMood,
  GameState,
  NpcState,
  TestimonySlip,
  VerdictEnding,
} from './types';
import { CN_SHARE_ORIGIN, DEFAULT_SHARE_ORIGIN, isNonCommercialCnHost } from '../utils/hostPolicy';
import { validateAiProposal } from './ruleValidator';

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export interface TierRules {
  hitGuardDrop: number;
  accuseGuardDrop: number;
  accuseCrackGain: number;
  missGuardGain: number;
  repeatGuardGain: number;
  confessAt: number;
  lockAt: number;
  secretUnlockAt: number;
  missCandleCost: number;
  allowBluff: boolean;
  bluffBreakGuardMax: number;
  bluffBreakCrackMin: number;
  bluffCrackGain: number;
  bluffGuardDrop: number;
}

/** 标准数值规则（二至五阶默认值，全部由代码结算，模型无权修改） */
export const RULES: TierRules = {
  hitGuardDrop: 8, // 被证据戳穿：口风松动
  accuseGuardDrop: 30, // 被同伙当面指认：口风骤松
  accuseCrackGain: 12,
  missGuardGain: 12, // 问非所问：口风更紧
  repeatGuardGain: 4,
  confessAt: 75,
  lockAt: 80,
  secretUnlockAt: 40,
  missCandleCost: 1,
  allowBluff: true,
  /** 路线 B 默认门控：口风 ≤ 45 或破绽 ≥ 40 时直接击穿吐真话；否则先强行圆谎 */
  bluffBreakGuardMax: 45,
  bluffBreakCrackMin: 40,
  bluffCrackGain: 15,
  bluffGuardDrop: 10,
};

/**
 * 按五阶难度动态返回结算规则：
 * - 全 1~5 阶单次对质最多耗 1 烛（含命中/假改口/问偏/重复；闭口不言与路线 B 乘胜追击免耗 0 烛）
 * - 一阶（或未定义默认 1）：关闭强行圆谎、问错口风 +6、破绽 ≥ 65 招供、口风 ≤ 45 撬密档
 * - 二至五阶：开启强行圆谎、问错口风 +12、破绽 ≥ 75 招供、口风 ≤ 40 撬密档
 */
export function getRulesForTier(tier?: DifficultyTier): TierRules {
  if ((tier ?? 1) === 1) {
    return {
      ...RULES,
      allowBluff: false,
      missCandleCost: 1,
      missGuardGain: 6,
      confessAt: 65,
      secretUnlockAt: 45,
    };
  }
  return { ...RULES, missCandleCost: 1 };
}

export function deriveMood(
  n: Pick<NpcState, 'crack' | 'guard' | 'confessed'>,
  confessAt = RULES.confessAt
): EmotionMood {
  if (n.confessed || n.crack >= confessAt) return 'broken';
  if (n.crack >= 45) return 'sweating';
  if (n.guard >= 70) return 'guarded';
  return 'calm';
}

export function createInitialGameState(caseDef: CaseDefinition): GameState {
  const tierRules = getRulesForTier(caseDef.difficultyTier);
  const npcs: NpcState[] = caseDef.npcs.map(({ initialCrack, initialGuard, ...p }) => ({
    ...p,
    crack: initialCrack,
    guard: initialGuard,
    secretUnlocked: false,
    confessed: false,
    reviseCount: 0,
    memory: [],
    mood: deriveMood({ crack: initialCrack, guard: initialGuard, confessed: false }, tierRules.confessAt),
  }));
  return {
    caseDef,
    phase: 'home',
    candles: caseDef.candles,
    turn: 0,
    npcs,
    slips: caseDef.slips.map((s) => ({ ...s, version: 1, history: [], currentText: s.originalText })),
    selectedIds: [],
    focusedCardId: null,
    usedRuleIds: [],
    bluffedRuleIds: [],
    unlockedVersionIds: caseDef.facts.flatMap((f) => f.initialVersionIds),
    notes: [],
    log: [],
    cutscene: null,
    verdictChoices: {},
    ending: null,
    busy: false,
  };
}

function pairMatches(pair: [string, string], a: string, b: string): boolean {
  return (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a);
}

export function normalizeAltPair(entry: AltContradictionEntry): AltContradictionPair {
  return Array.isArray(entry) ? { pair: entry } : entry;
}

export interface RuleMatch {
  rule: ContradictionRule;
  matchedAlt?: AltContradictionPair;
  /** 命中的 altPairs 索引（用于绑定专属 dialogueOverride 静态语音键） */
  matchedAltIndex?: number;
  /** 是否命中补充逻辑矛盾规则（bonusContradictions） */
  isBonus?: boolean;
}

/** 返回本卷全部矛盾规则（核心 9 条在前，零增音补充规则在后） */
export function getAllContradictions(caseDef: CaseDefinition): ContradictionRule[] {
  return caseDef.bonusContradictions?.length
    ? [...caseDef.contradictions, ...caseDef.bonusContradictions]
    : caseDef.contradictions;
}

/** 仅统计已击穿的核心主线规则数（严防触发 bonus 补充规则后出现 10/9 溢出） */
export function countCoreRulesCleared(state: Pick<GameState, 'caseDef' | 'usedRuleIds'>): number {
  const coreIds = new Set(state.caseDef.contradictions.map((r) => r.id));
  return state.usedRuleIds.filter((id) => coreIds.has(id)).length;
}

function matchInRuleList(
  rules: ContradictionRule[],
  usedRuleIds: string[],
  a: string,
  b: string,
  isBonus: boolean
): RuleMatch | undefined {
  for (const c of rules) {
    if (
      pairMatches(c.pair, a, b) &&
      (c.requiresRules ?? []).every((r) => usedRuleIds.includes(r))
    ) {
      return isBonus ? { rule: c, isBonus: true } : { rule: c };
    }
  }
  for (const c of rules) {
    if (!(c.requiresRules ?? []).every((r) => usedRuleIds.includes(r))) continue;
    const alts = c.altPairs ?? [];
    for (let altIdx = 0; altIdx < alts.length; altIdx++) {
      const alt = normalizeAltPair(alts[altIdx]);
      if (
        pairMatches(alt.pair, a, b) &&
        (alt.requiresRules ?? []).every((r) => usedRuleIds.includes(r))
      ) {
        return isBonus
          ? { rule: c, matchedAlt: alt, matchedAltIndex: altIdx, isBonus: true }
          : { rule: c, matchedAlt: alt, matchedAltIndex: altIdx };
      }
    }
  }
  return undefined;
}

/**
 * 匹配当前对质卡片对应的矛盾规则：
 * 1) 核心 contradictions 优先（主 pair -> altPairs）；
 * 2) 若核心规则未命中，再检查零增音补充逻辑规则 bonusContradictions（主 pair -> altPairs）。
 */
export function findRuleMatch(state: GameState, a: string, b: string): RuleMatch | undefined {
  const coreHit = matchInRuleList(state.caseDef.contradictions, state.usedRuleIds, a, b, false);
  if (coreHit) return coreHit;
  if (state.caseDef.bonusContradictions?.length) {
    return matchInRuleList(state.caseDef.bonusContradictions, state.usedRuleIds, a, b, true);
  }
  return undefined;
}

export function findRule(state: GameState, a: string, b: string): ContradictionRule | undefined {
  return findRuleMatch(state, a, b)?.rule;
}

const QUOTE_PAIRS: readonly [string, string][] = [
  ['“', '”'],
  ['「', '」'],
  ['『', '』'],
  ['"', '"'],
];

/** 仅当整段文本被同一对最外层开闭引号完整包裹且中间无成对切换时，剥离最外层配对引号 */
export function stripOuterPairedQuotes(input: string): string {
  let s = input.trim();
  for (let pass = 0; pass < 4; pass++) {
    let stripped = false;
    for (const [open, close] of QUOTE_PAIRS) {
      if (s.length < 2 || !s.startsWith(open) || !s.endsWith(close)) continue;
      if (open === close) {
        if (s.slice(1, -1).includes(open)) continue;
      } else {
        let depth = 0;
        let closesEarly = false;
        for (let i = 0; i < s.length; i++) {
          const ch = s[i];
          if (ch === open) depth += 1;
          else if (ch === close) depth -= 1;
          if (depth === 0 && i < s.length - 1) {
            closesEarly = true;
            break;
          }
          if (depth < 0) {
            closesEarly = true;
            break;
          }
        }
        if (closesEarly || depth !== 0) continue;
      }
      s = s.slice(1, -1).trim();
      stripped = true;
      break;
    }
    if (!stripped) break;
  }
  return s;
}

/** 清洗台词首尾成对冗余引号、说话人前缀与行首括号舞台指示（严格配对剥离，绝不误删句中引文的末尾闭引号） */
export function sanitizeDialogueDisplay(raw: string): string {
  let s = (raw || '').trim();
  for (let i = 0; i < 6; i++) {
    const prev = s;
    s = stripOuterPairedQuotes(s);
    s = s.replace(/^[（(][^）)]{1,45}[）)]\s*/, '').trim();
    if (/^[^，。！？、；“”"「」『』（）()]{1,18}[：:]/.test(s)) {
      s = s.replace(/^[^，。！？、；“”"「」『』（）()]{1,18}[：:]\s*/, '').trim();
    }
    s = stripOuterPairedQuotes(s);
    if (s === prev) break;
  }
  return s;
}

/** 证词卡底部改口摘要格式化：先彻底清洗首尾成对引号与舞台指示，若含叙述+引文则优先摘引文，再统一包裹一层中文引号 */
export function formatSlipReplySnippet(raw: string, maxLen = 30): string {
  let clean = sanitizeDialogueDisplay(raw);
  if (!clean) return '';
  // 若带叙述动作前缀（如「贾琰冷笑道：“好细心的史官……”」），优先截取引号内对白避免卡片摘要出现双层引号
  const innerQuote = clean.match(/[“「『]([^”」』]+)[”」』]/);
  if (innerQuote?.[1] && clean.indexOf(innerQuote[0]) > 0) {
    clean = innerQuote[1].trim();
  }
  if (clean.length <= maxLen) {
    return `“${clean}”`;
  }
  const body = clean.slice(0, maxLen).replace(/[，、；：,;:。！？…“”"「」『』]+$/, '');
  return `“${body}…”`;
}

export function getCardLabel(state: GameState, id: string): string {
  const slip = state.slips.find((s) => s.id === id);
  if (slip) {
    const npc = state.npcs.find((n) => n.id === slip.npcId);
    return `${npc?.name ?? ''} · ${state.caseDef.timeSlots[slip.timeIndex].label}`;
  }
  const ev = state.caseDef.evidences.find((e) => e.id === id);
  return ev ? `物证 · ${ev.title}` : id;
}

export type ClashOutcome = 'hit' | 'bluff' | 'bluff_hold' | 'repeat' | 'miss' | 'locked';

/** 判断证人是否处于「闭口不言」锁态（未招供且口风达到 lockAt 阈值） */
export function isNpcSilentLocked(
  npc: Pick<NpcState, 'guard' | 'confessed'>,
  tier?: DifficultyTier
): boolean {
  return !npc.confessed && npc.guard >= getRulesForTier(tier).lockAt;
}

/** 判断当前卷宗是否仍存在可由他方证人当面指认以压低目标口风的未触发规则（防软锁死） */
export function canBreakSilenceByAccuse(state: GameState, npcId: string): boolean {
  return getAllContradictions(state.caseDef).some(
    (r) =>
      r.accuseNpcId === npcId &&
      r.speakerNpcId !== npcId &&
      !state.usedRuleIds.includes(r.id)
  );
}

/** 判断路线 B 门控规则当前是否会被该角色“强行圆谎”挡下（一阶关闭强行圆谎，直接返回 false） */
export function isBluffBlocked(
  rule: ContradictionRule,
  speaker: Pick<NpcState, 'guard' | 'crack'>,
  tier?: DifficultyTier
): boolean {
  const tierRules = getRulesForTier(tier);
  if (!tierRules.allowBluff) return false;
  if (!rule.bluff) return false;
  const breakGuardMax = rule.bluff.breakGuardMax ?? tierRules.bluffBreakGuardMax;
  const breakCrackMin = rule.bluff.breakCrackMin ?? tierRules.bluffBreakCrackMin;
  return speaker.guard > breakGuardMax && speaker.crack < breakCrackMin;
}

/** 预判一次对质的结果与发言人（供请求模型时组织上下文） */
export function previewClash(state: GameState, a: string, b: string) {
  const tier = state.caseDef.difficultyTier;
  const match = findRuleMatch(state, a, b);
  const rule = match?.rule;
  const matchedAlt = match?.matchedAlt;
  const matchedAltIndex = match?.matchedAltIndex;
  const isBonus = Boolean(match?.isBonus);
  const slips = [a, b].map((id) => state.slips.find((s) => s.id === id)).filter((s): s is TestimonySlip => Boolean(s));
  // 跨人双证词判 miss 时：若前选证词已改口(version > 1)而后选证词未改口，优先由未改口者回应，避免已改口者自相矛盾
  let fallbackSpeakerId = slips[0]?.npcId ?? null;
  if (!rule && slips.length === 2 && slips[0].npcId !== slips[1].npcId && slips[0].version > 1 && slips[1].version === 1) {
    fallbackSpeakerId = slips[1].npcId;
  }
  const speakerId = rule?.speakerNpcId ?? fallbackSpeakerId;
  const speaker = state.npcs.find((n) => n.id === speakerId) ?? null;
  let outcome: ClashOutcome;
  if (rule && state.usedRuleIds.includes(rule.id)) {
    outcome = 'repeat';
  } else if (speaker && isNpcSilentLocked(speaker, tier) && (!rule || canBreakSilenceByAccuse(state, speaker.id))) {
    outcome = 'locked';
  } else if (rule && speaker && isBluffBlocked(rule, speaker, tier)) {
    outcome = state.bluffedRuleIds.includes(rule.id) ? 'bluff_hold' : 'bluff';
  } else if (rule) {
    outcome = 'hit';
  } else {
    outcome = 'miss';
  }
  return { rule, matchedAlt, matchedAltIndex, isBonus, speaker, outcome };
}

/** 本地兜底台词：无密钥或模型超时时使用 */
export function buildLocalProposal(state: GameState, a: string, b: string): AiActionProposal {
  const tierRules = getRulesForTier(state.caseDef.difficultyTier);
  const { rule, matchedAlt, speaker, outcome } = previewClash(state, a, b);
  const base = { engineSource: 'local-rule-engine' as const, modelName: '本地推演' };
  if (!speaker) {
    return { ...base, speakerNpcId: '', proposedAction: 'EVADE_SOFT', dialogue: '这两件物证彼此并不冲突，需要拿去对照某个人的说法。' };
  }
  if (outcome === 'bluff' && rule?.bluff) {
    return {
      ...base,
      speakerNpcId: speaker.id,
      proposedAction: 'DEFLECT_LIE',
      dialogue: rule.bluff.fallbackDialogue,
    };
  }
  if (outcome === 'bluff_hold' && rule?.bluff) {
    return {
      ...base,
      speakerNpcId: speaker.id,
      proposedAction: 'DEFLECT_LIE',
      dialogue: `${speaker.name}冷哼一声：“本官适才已把道理讲透了！你若拿不出旁的实据、也压不住本官，单拿这旧纸反复来问又有何用？”`,
    };
  }
  if (outcome === 'hit' && rule) {
    const willConfess = !speaker.confessed && speaker.crack + rule.crackDelta >= tierRules.confessAt;
    return {
      ...base,
      speakerNpcId: speaker.id,
      proposedAction: willConfess ? 'CRACK_CONFESS' : rule.action,
      // 始终保留当前命中规则的专属改口台词（若由带 dialogueOverride 的等效对子命中则优先用覆写台词，避免提及未出示证物）
      dialogue: matchedAlt?.dialogueOverride ?? rule.fallbackDialogue,
    };
  }
  if (outcome === 'repeat') {
    const lines = [
      `${speaker.name}皱眉：“这件事方才已经说清楚了，大人何必反复追问？”`,
      `${speaker.name}叹道：“同样的证词方才不是刚辨过一回？换个新鲜由头吧，史官大人。”`,
      `${speaker.name}神色不耐：“说过的话不再赘言，大人若无新证，莫要在此空耗烛火。”`,
    ];
    return { ...base, speakerNpcId: speaker.id, proposedAction: 'EVADE_SOFT', dialogue: lines[state.turn % lines.length] };
  }
  if (outcome === 'locked') {
    const lines = [
      `${speaker.name}垂下眼，一言不发。看来不让别人先开口，他是不会再说什么了。`,
      `${speaker.name}袖手冷视，唇线紧抿——此刻他口风正紧，断不肯轻易吐半个字。`,
      `${speaker.name}端起凉茶轻啜一口，不置一词，显然笃定史官尚无实据压他。`,
    ];
    return { ...base, speakerNpcId: speaker.id, proposedAction: 'LOCK_EVIDENCE', dialogue: lines[state.turn % lines.length] };
  }
  const missLines = [
    `${speaker.name}淡淡道：“这两件事扯不到一处，大人若无实据，在下无话可说。”`,
    `${speaker.name}略一拱手：“风马牛不相及的两桩事，史官大人莫不是把卷宗拿串了行？”`,
    `${speaker.name}嗤笑一声：“这等牵强附会，也好拿来质问？还请史官再细勘一番吧。”`,
  ];
  return { ...base, speakerNpcId: speaker.id, proposedAction: 'EVADE_SOFT', dialogue: missLines[state.turn % missLines.length] };
}

/** 结算一次对质：数值、改口、解锁、笔记全部在此确定 */
export function applyClash(state: GameState, a: string, b: string, proposal: AiActionProposal, question?: string): GameState {
  const tierRules = getRulesForTier(state.caseDef.difficultyTier);
  const { rule, matchedAlt, matchedAltIndex, isBonus, speaker, outcome } = previewClash(state, a, b);
  const pairLabels: [string, string] = [getCardLabel(state, a), getCardLabel(state, b)];
  const turn = state.turn + 1;
  let npcs = state.npcs.map((n) => ({ ...n }));
  let slips = state.slips.map((s) => ({ ...s }));
  const notes = [...state.notes];
  const unlocked = new Set(state.unlockedVersionIds);
  const newFacts: string[] = [];
  const customCutsceneKey =
    outcome === 'hit' && rule
      ? matchedAlt?.dialogueOverride && matchedAltIndex !== undefined
        ? `${state.caseDef.id}:alt:${rule.id}:${matchedAltIndex}`
        : isBonus
          ? `${state.caseDef.id}:rule:${rule.id}`
          : undefined
      : undefined;
  const cut: ClashCutscene = {
    speakerNpcId: speaker?.id ?? '',
    outcome,
    ruleId: rule?.id,
    headline: '',
    dialogue: proposal.dialogue,
    newFacts,
    ...(outcome === 'hit' && (matchedAlt?.dialogueOverride || isBonus) ? { suppressRuleVoice: true } : {}),
    ...(customCutsceneKey ? { customCutsceneKey } : {}),
  };
  const unlockFact = (id: string) => {
    if (!unlocked.has(id)) {
      unlocked.add(id);
      newFacts.push(id);
    }
  };
  const get = (id: string) => npcs.find((n) => n.id === id)!;

  let candleCost = 1;
  let nextBluffedRuleIds = state.bluffedRuleIds;
  if (speaker) {
    const sp = get(speaker.id);
    if (outcome === 'hit' && rule) {
      const wasBluffed = state.bluffedRuleIds.includes(rule.id);
      if (wasBluffed) {
        candleCost = 0; // 乘胜追击：回头击穿曾强行圆谎的证词不额外消耗烛火
        cut.piercedBluff = true;
        nextBluffedRuleIds = state.bluffedRuleIds.filter((id) => id !== rule.id);
      }
      sp.crack = clamp(sp.crack + rule.crackDelta);
      sp.guard = clamp(sp.guard - tierRules.hitGuardDrop);
      sp.reviseCount += 1;
      const slip = slips.find((s) => s.id === rule.revisedSlipId)!;
      slip.history = [...slip.history, slip.summary];
      slip.summary = rule.newSummary;
      slip.currentText = rule.newText;
      slip.version += 1;
      slip.bluffed = false;
      slip.lastReply = proposal.dialogue;
      rule.unlockFacts.forEach(unlockFact);
      notes.push(rule.note);
      cut.headline = wasBluffed
        ? `${sp.name}托词被戳穿${rule.action === 'COUNTER_ACCUSE' ? '，仓皇推责' : '，被迫吐实'}`
        : rule.action === 'COUNTER_ACCUSE'
          ? `${sp.name}改口，并把责任推给了别人`
          : `${sp.name}被迫改口`;
      if (rule.accuseNpcId) {
        const ac = get(rule.accuseNpcId);
        ac.guard = clamp(ac.guard - tierRules.accuseGuardDrop);
        ac.crack = clamp(ac.crack + tierRules.accuseCrackGain);
        cut.accusedNpcId = ac.id;
      }
    } else if (outcome === 'bluff' && rule?.bluff) {
      const crackGain = rule.bluff.crackDelta ?? tierRules.bluffCrackGain;
      const guardDrop = rule.bluff.guardDrop ?? tierRules.bluffGuardDrop;
      sp.crack = clamp(sp.crack + crackGain);
      sp.guard = clamp(sp.guard - guardDrop);
      sp.reviseCount += 1;
      const slip = slips.find((s) => s.id === rule.revisedSlipId)!;
      slip.history = [...slip.history, slip.summary];
      slip.summary = rule.bluff.newSummary;
      slip.currentText = rule.bluff.newText;
      slip.version += 1;
      slip.bluffed = true;
      slip.lastReply = proposal.dialogue;
      notes.push(rule.bluff.note);
      nextBluffedRuleIds = [...state.bluffedRuleIds, rule.id];
      // 克制设计：不直白点破“仍在说谎”或暴露数值公式，仅由无“查实”标签、从容神态与史官微批注提供线索
      cut.headline = `${sp.name}改口辩解`;
    } else if (outcome === 'bluff_hold' && rule?.bluff) {
      cut.headline = `${sp.name}神色未动`;
      cut.bluffHint = '此人此刻口风犹紧，单凭旧证难令其吐实。';
    } else if (outcome === 'repeat') {
      sp.guard = clamp(sp.guard + tierRules.repeatGuardGain);
      cut.headline = '此事已经问过了';
    } else if (outcome === 'locked') {
      candleCost = 0; // 闭口不言绝不白白消耗烛火
      cut.headline = `${sp.name}闭口不言`;
    } else {
      sp.guard = clamp(sp.guard + tierRules.missGuardGain);
      candleCost = Math.min(1, tierRules.missCandleCost);
      cut.headline = '这两处说法并不矛盾';
    }
    // 问偏/重复/闭口拒答句绝不写入证词卡底部摘要，保持卡面干净
    sp.memory = [...sp.memory.slice(-5), `第${turn}次对质：${pairLabels.join(' × ')}`];
  } else {
    candleCost = Math.min(1, tierRules.missCandleCost);
    cut.headline = '两件物证本身并不矛盾';
  }
  // 硬底线护栏：单次对质无论全 1~5 阶任意分支，扣烛严格不超过 1 支
  candleCost = Math.max(0, Math.min(1, candleCost));

  // 被同伙指认后口风 ≤ secretUnlockAt：为自保交出私密证词
  npcs.forEach((n) => {
    if (!n.secretUnlocked && n.secretSlipId && n.guard <= tierRules.secretUnlockAt) {
      n.secretUnlocked = true;
      const s = slips.find((x) => x.id === n.secretSlipId)!;
      s.locked = false;
      s.history = [...s.history, s.summary];
      s.summary = n.secretUnlockSummary ?? s.summary;
      s.currentText = n.secretUnlockText ?? s.currentText;
      s.version += 1;
      (n.secretUnlockFacts ?? []).forEach(unlockFact);
      notes.push(`${n.name}口风尽失，为自保交出了藏着的东西。`);
      cut.unlockedSecretNpcId = n.id;
    }
  });

  // 破绽 ≥ confessAt：吐露实情（同一证人仅首次跨越阈值时附带展示一次通用招供词，绝不吞掉后续命中规则回复）
  npcs.forEach((n) => {
    if (!n.confessed && n.crack >= tierRules.confessAt) {
      n.confessed = true;
      n.confessFacts.forEach(unlockFact);
      notes.push(`${n.name}心理防线崩溃，吐露了实情。`);
      if (!cut.confessedNpcId || (speaker && n.id === speaker.id)) {
        cut.confessedNpcId = n.id;
        cut.confessDialogue = n.confessText;
        cut.confessNpcName = n.name;
      }
      if (speaker && n.id === speaker.id) cut.headline = `${n.name}吐露了实情`;
    }
  });

  npcs = npcs.map((n) => ({ ...n, mood: deriveMood(n, tierRules.confessAt) }));

  const sp = speaker ? npcs.find((n) => n.id === speaker.id)! : null;
  const verdict = validateAiProposal(proposal.proposedAction, {
    outcome,
    ruleAction: rule?.action,
    crackAfter: sp?.crack ?? 0,
    guardAfter: sp?.guard ?? 0,
    confessAt: tierRules.confessAt,
  });
  // 模型若越权提议吐露实情或假改口时提前说漏嘴，改用规则兜底台词，严防泄密
  if (!verdict.approved && outcome === 'bluff' && rule?.bluff) {
    cut.dialogue = rule.bluff.fallbackDialogue;
  } else if (!verdict.approved && proposal.proposedAction === 'CRACK_CONFESS' && rule) {
    cut.dialogue = matchedAlt?.dialogueOverride ?? rule.fallbackDialogue;
  }

  const entry: ClashLog = {
    turn,
    pairLabels,
    speakerNpcId: speaker?.id ?? '',
    outcome,
    dialogue: cut.dialogue,
    note: question?.trim() || undefined,
    engineSource: proposal.engineSource,
    modelName: proposal.modelName,
    proposedAction: proposal.proposedAction,
    finalAction: verdict.finalAction,
    approved: verdict.approved,
    rejectedReason: verdict.rejectedReason,
  };

  return {
    ...state,
    turn,
    candles: Math.max(0, state.candles - candleCost),
    npcs,
    slips,
    notes,
    unlockedVersionIds: [...unlocked],
    usedRuleIds: rule && outcome === 'hit' ? [...state.usedRuleIds, rule.id] : state.usedRuleIds,
    bluffedRuleIds: nextBluffedRuleIds,
    selectedIds: [],
    log: [...state.log, entry],
    cutscene: cut,
    busy: false,
  };
}

/** 疑点状态：未查 / 有说法 / 已查实 */
export function factStatus(state: GameState, factId: string): 'open' | 'claims' | 'proven' {
  const f = state.caseDef.facts.find((x) => x.id === factId)!;
  const truth = f.versions.find((v) => v.isTruth)!;
  if (state.unlockedVersionIds.includes(truth.id)) return 'proven';
  return f.versions.filter((v) => state.unlockedVersionIds.includes(v.id)).length > 1 ? 'claims' : 'open';
}

export const DOUBT = 'doubt';

/** 结案：按玩家逐条写下的版本，确定性计算结局、真相还原度与疑窦勘破度 */
export function resolveVerdict(state: GameState, choices: Record<string, string>): GameState {
  const { facts, endings, contradictions } = state.caseDef;
  let truthCount = 0;
  let doubt = 0;
  let curvedKnown = 0;
  let scapegoat = false;
  facts.forEach((f) => {
    const pick = choices[f.id] ?? DOUBT;
    const v = f.versions.find((x) => x.id === pick);
    const truth = f.versions.find((x) => x.isTruth)!;
    if (!v) doubt += 1;
    else if (v.isTruth) truthCount += 1;
    else {
      if (v.scapegoat) scapegoat = true;
      if (v.isOfficial && state.unlockedVersionIds.includes(truth.id)) curvedKnown += 1;
    }
  });
  const totalRules = contradictions.length;
  const rulesCleared = countCoreRulesCleared(state);
  const coveragePct = totalRules > 0 ? Math.round((rulesCleared / totalRules) * 100) : 0;

  let id: VerdictEnding['id'];
  if (truthCount === facts.length) id = 'truth';
  else if (scapegoat) id = 'scapegoat';
  else if (curvedKnown >= 2) id = 'curved';
  else if (truthCount === 0 || (doubt >= 2 && truthCount <= 1)) id = 'sealed';
  else id = 'partial';
  const e = endings[id];
  // 评级联动：4/4 真相且疑窦勘破达标（≥6/9）或余烛充裕且全面勘破评甲上；低勘破速通评甲中
  let grade = e.grade;
  if (id === 'truth') {
    if (rulesCleared >= totalRules) grade = '甲上 · 纤毫毕现';
    else if (rulesCleared >= 6 && state.candles >= 2) grade = '甲上 · 铁笔直书';
    else if (rulesCleared >= 6) grade = '甲等 · 铁笔直书';
    else grade = '甲中 · 实录得要';
  }
  return {
    ...state,
    phase: 'ended',
    verdictChoices: choices,
    ending: { id, ...e, grade, truthCount, rulesCleared, totalRules, coveragePct },
  };
}

const SHARE_HOOKS: Record<VerdictEnding['id'], string> = {
  truth: '我连撬三人口供，把这一夜的真相写进了秘阁复本——可正史最终只留了一句。',
  curved: '其实我查出了真相，落笔时却写了最体面的那一版。换作你，会怎么写？',
  scapegoat: '案卷已合，有人替所有人扛了罪——但我总觉得少了最关键的一环。',
  sealed: '一夜烛火燃尽，三张嘴滴水不漏……这一夜的真相，我没撬开。',
  partial: '撬开了一半口供，另一半仍埋在旧案里——谁能用更少烛火查个水落石出？',
};

export interface ShareLocationOverride {
  origin?: string;
  hostname?: string;
  search?: string;
}

/** 宿主感知纯文字战绩试玩链接：.cn/hostMode=cn 锁定 neostudio.cn，非本地优先当前 origin，默认回退 breakneo.cv */
export function resolveSharePlayOrigin(runtimeLoc?: ShareLocationOverride): string {
  const locOrigin =
    runtimeLoc?.origin !== undefined
      ? runtimeLoc.origin
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  const locHost =
    runtimeLoc?.hostname !== undefined
      ? runtimeLoc.hostname
      : typeof window !== 'undefined'
        ? window.location.hostname
        : '';
  const locSearch =
    runtimeLoc?.search !== undefined
      ? runtimeLoc.search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';

  const isLocal = !locHost || /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(locHost);
  const nonCommercialCn = isNonCommercialCnHost(locHost, locSearch);

  if (nonCommercialCn) {
    return !isLocal &&
      /^https?:/.test(locOrigin) &&
      (locHost === 'neostudio.cn' || locHost.endsWith('.neostudio.cn'))
      ? locOrigin.replace(/\/$/, '')
      : CN_SHARE_ORIGIN;
  }
  if (!isLocal && /^https?:/.test(locOrigin)) {
    return locOrigin.replace(/\/$/, '');
  }
  return DEFAULT_SHARE_ORIGIN;
}

/** 防剧透战绩分享卡（不含任何题目细节与剧情关键词，带宿主感知在线试玩导流） */
export function buildShareText(state: GameState, runtimeLoc?: ShareLocationOverride): string {
  const { facts, orderLabel, title } = state.caseDef;
  const grid = facts
    .map((f) => {
      const v = f.versions.find((x) => x.id === state.verdictChoices[f.id]);
      return v?.isTruth ? '🟩' : v ? '🟨' : '⬜';
    })
    .join('');
  const endingId = state.ending?.id ?? 'partial';
  const t = state.ending?.truthCount ?? 0;
  const rc = state.ending?.rulesCleared ?? countCoreRulesCleared(state);
  const tr = state.ending?.totalRules ?? state.caseDef.contradictions.length;
  const pct = state.ending?.coveragePct ?? (tr > 0 ? Math.round((rc / tr) * 100) : 0);
  const stamp = state.ending?.stamp.replace(/\n/g, '') ?? '未定';
  const grade = state.ending?.grade ?? '';
  const hook = SHARE_HOOKS[endingId];
  const playUrl = resolveSharePlayOrigin(runtimeLoc);

  return [
    `【羅生門 · ${orderLabel}《${title}》】`,
    '一桩旧案，各执一词。今夜由我执笔——',
    '',
    `📜 卷宗疑点：${grid}（还原 ${t}/${facts.length}）`,
    `🔎 疑窦勘破：${rc}/${tr}（${pct}%）`,
    `🕯️ 共 ${state.turn} 次对质｜余烛 ${state.candles} 支｜${grade}`,
    `🔴 定案印记：「${stamp}」`,
    '',
    `“${hook}”`,
    '',
    '你敢接过这支史笔吗？试试你能用几支烛火撬开三张嘴：',
    `👉 在线试玩：${playUrl}`,
    `#羅生門 #${title} #AI推理游戏`,
  ].join('\n');
}
