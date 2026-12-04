import type { CaseCategory, ClashCutscene, DifficultyTier, GameState } from './types';
import type { CasePlayRecord } from '../services/caseRecordsStore';

/**
 * 《羅生門》新手引导、五更十烛、难度段位与设置导航规则
 * - 全部内置卷宗自由开放选玩（默认首页选中卷宗壹《烛影斧声》）
 * - 新手引导（自动弹窗、顶部「引导」按钮、设置「重看新手引导」、自动填入第一组矛盾卡片）
 *   以及顶部操作提示条均仅限卷宗壹《烛影斧声》可用；后续章节彻底隐藏，避免剧透或干扰。
 * - 非首页阶段的设置弹窗中提供「返回首页」入口。
 */

export const FIRST_CASE_ID = 'zhuying-fusheng';

export function isOnboardingAvailable(caseId: string): boolean {
  return caseId === FIRST_CASE_ID;
}

export function shouldAutoOpenTour(caseId: string, tourDone: boolean): boolean {
  return isOnboardingAvailable(caseId) && !tourDone;
}

export function canApplyStarterDemo(caseId: string): boolean {
  return isOnboardingAvailable(caseId);
}

export function shouldShowStarterHintBar(caseId: string): boolean {
  return isOnboardingAvailable(caseId);
}

/** 开场人物介绍/卷首简报页的「怎么问/烛火/破绽/口风」玩法说明块：仅《烛影斧声》展示，其余全卷不渲染 */
export function shouldShowBriefingRules(caseId: string): boolean {
  return isOnboardingAvailable(caseId);
}

export function shouldShowSettingsGoHome(phase: GameState['phase']): boolean {
  return phase !== 'home';
}

export type CandleUrgencyLevel = 'calm' | 'tense' | 'critical';

export interface CandleUrgencyMeta {
  level: CandleUrgencyLevel;
  /** 残烛告急时的古风沉浸微标（严禁现代系统词） */
  alertBadge?: string;
}

/**
 * 烛火紧迫等级计算（按 10 支基准：6-10 充裕期 calm / 3-5 中局紧绷期 tense / ≤2 残烛告急期 critical）
 */
export function getCandleUrgencyLevel(candles: number, maxCandles = 10): CandleUrgencyLevel {
  const c = Math.max(0, candles);
  if (c <= 2 || maxCandles <= 0) return 'critical';
  const ratio = c / maxCandles;
  if (ratio >= 0.6) return 'calm';
  if (ratio >= 0.3) return 'tense';
  return 'critical';
}

export function getCandleUrgencyMeta(candles: number, maxCandles = 10): CandleUrgencyMeta {
  const c = Math.max(0, candles);
  const level = getCandleUrgencyLevel(c, maxCandles);
  if (level !== 'critical') {
    return { level };
  }
  if (c === 0) return { level, alertBadge: '天明封卷' };
  if (c === 1) return { level, alertBadge: '残烛将尽' };
  return { level, alertBadge: '五更欲曙' };
}

export interface CandleBurnFxInput {
  beforeCandles: number;
  afterCandles: number;
  maxCandles: number;
  tier?: DifficultyTier;
  outcome?: ClashCutscene['outcome'];
  piercedBluff?: boolean;
}

export interface CandleBurnFxState {
  kind: 'burn' | 'miss' | 'free';
  cost: number;
  label: string;
  /** 刚熄灭的烛支索引（0-based） */
  extinguishedIndices: number[];
  /** 问偏骤燃 ≥ 2 烛时触发更强容器震颤与暖红闪冲 */
  heavyShock: boolean;
  milestone?: string;
  durationMs: number;
}

const CN_CANDLE_COUNT = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'];

function formatCandleCountCn(n: number): string {
  return CN_CANDLE_COUNT[n] ?? String(n);
}

/** 根据对质前后余烛差值与结果生成古风扣烛动效状态（纯函数，供顶栏组件与单测共用） */
export function buildCandleBurnFx(input: CandleBurnFxInput): CandleBurnFxState | null {
  const before = Math.max(0, input.beforeCandles);
  const after = Math.max(0, Math.min(before, input.afterCandles));
  const cost = before - after;
  const piercedBluff = Boolean(input.piercedBluff);

  if (cost === 0 && !piercedBluff) {
    return null;
  }

  const extinguishedIndices: number[] = [];
  for (let idx = after; idx < before; idx++) {
    extinguishedIndices.push(idx);
  }

  const isMiss = input.outcome === 'miss';
  const kind: CandleBurnFxState['kind'] =
    piercedBluff && cost === 0 ? 'free' : isMiss || cost >= 2 ? 'miss' : 'burn';
  const heavyShock = kind === 'miss' && cost >= 2;
  const countWord = formatCandleCountCn(cost);

  const label =
    kind === 'free'
      ? '乘胜追击 · 免耗烛火'
      : kind === 'miss'
        ? cost >= 2
          ? `问偏 · 燃去${countWord}烛`
          : `问偏 · 耗去${countWord}烛`
        : cost >= 2
          ? `燃去${countWord}烛`
          : `耗去${countWord}烛`;

  const beforeWatch = getWatchInfo(before, input.maxCandles, input.tier);
  const nextWatch = getWatchInfo(after, input.maxCandles, input.tier);
  const milestone =
    nextWatch.watchIndex > beforeWatch.watchIndex && nextWatch.milestoneBanner
      ? nextWatch.milestoneBanner
      : undefined;

  const durationMs = milestone ? 4400 : heavyShock ? 3000 : 2600;

  return {
    kind,
    cost,
    label,
    extinguishedIndices,
    heavyShock,
    milestone,
    durationMs,
  };
}

export interface WatchInfo {
  watchIndex: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  phaseText: string;
  urgent: boolean;
  milestoneBanner?: string;
}

/** 五更十烛映射：保持每卷 10 支烛火不变，按余烛比例映照五更时序与心理紧迫感 */
export function getWatchInfo(candles: number, maxCandles = 10, tier?: DifficultyTier): WatchInfo {
  const c = Math.max(0, candles);
  if (c === 0) {
    return { watchIndex: 6, label: '天明', phaseText: '天明封卷', urgent: true };
  }
  const ratio = maxCandles > 0 ? c / maxCandles : 0;
  if (ratio > 0.8) {
    return { watchIndex: 1, label: '一更', phaseText: '初更夜起', urgent: false };
  }
  if (ratio > 0.6) {
    return { watchIndex: 2, label: '二更', phaseText: '二更漏深', urgent: false };
  }
  if (ratio > 0.4) {
    return {
      watchIndex: 3,
      label: '三更',
      phaseText: '三更夜半',
      urgent: false,
      milestoneBanner: '三更已至 · 烛火过半，须紧盯矛盾破绽',
    };
  }
  if (ratio > 0.2) {
    return { watchIndex: 4, label: '四更', phaseText: '四更寒重', urgent: false };
  }
  return {
    watchIndex: 5,
    label: '五更',
    phaseText: '五更将晓',
    urgent: true,
    milestoneBanner:
      tier === 1
        ? '五更将晓 · 残烛告急，慎防问非所问空耗残烛！'
        : '五更将晓 · 残烛告急，慎防问非所问骤燃双烛！',
  };
}

export interface DifficultyMeta {
  tier: DifficultyTier;
  shortLabel: string;
  title: string;
  desc: string;
}

/** 五阶难度段位元数据（全阶固定 10 支烛火、绝不锁关；文案纯古风叙事，不暴露数值与机制术语） */
export const DIFFICULTY_LADDER: Record<DifficultyTier, DifficultyMeta> = {
  1: {
    tier: 1,
    shortLabel: '一阶',
    title: '一阶 · 初入史馆',
    desc: '案情脉络较明，证人口风尚浅；卷宗偶附同僚眉批，可资参详。',
  },
  2: {
    tier: 2,
    shortLabel: '二阶',
    title: '二阶 · 试锋问案',
    desc: '证人善辞饰非、进退有度，须细辨真伪虚实，卷边偶有微注可参。',
  },
  3: {
    tier: 3,
    shortLabel: '三阶',
    title: '三阶 · 抽丝剥茧',
    desc: '涉案三方互为掣肘、口风严密，无同僚眉批可凭，全赖史官独断明察。',
  },
  4: {
    tier: 4,
    shortLabel: '四阶',
    title: '四阶 · 暗流涌动',
    desc: '前因后果环环相扣，证词彼此掩护成局，须先寻实据破缺口再逐层击穿。',
  },
  5: {
    tier: 5,
    shortLabel: '五阶',
    title: '五阶 · 铁笔问心',
    desc: '三方供词严丝合缝、微瑕隐于字句之间，非老练史笔难窥全豹。',
  },
};

export function getDifficultyMeta(tier?: DifficultyTier): DifficultyMeta {
  return DIFFICULTY_LADDER[tier ?? 1] ?? DIFFICULTY_LADDER[1];
}

export interface StuckHintResult {
  level: 'two-step' | 'direction';
  /** 默认展示的同僚眉批文案 */
  text: string;
  /** 第一层同僚眉批：隐晦点出涉事人物或物证间的疑窦 */
  directionText: string;
  /** 第二层卷边细注（仅一阶提供）：点明时辰或物证以便顺藤摸瓜 */
  exactText?: string;
  /** 对应规则 ID，供 UI 换回合或破题后自动重置展开态 */
  ruleId: string;
}

/**
 * 分阶卷边「同僚眉批 / 案头细注」：
 * - 一阶（全一阶 4 卷）：累计 2 次问偏或余烛 ≤ 6 且真相未齐时出现，先呈同僚眉批，可续阅卷边细注。
 * - 二阶：累计 3 次问偏或余烛 ≤ 3 且真相未齐时，仅呈一层同僚眉批，无续阅细注。
 * - 三至五阶：返回 null，全赖史官独断明察。
 */
export function getStuckHint(state: GameState): StuckHintResult | null {
  const tier = state.caseDef.difficultyTier ?? 1;
  if (tier > 2) return null;
  const provenAll = state.caseDef.facts.every((f) => {
    const truth = f.versions.find((v) => v.isTruth);
    return truth ? state.unlockedVersionIds.includes(truth.id) : true;
  });
  if (provenAll) return null;

  const missCount = state.log.filter((l) => l.outcome === 'miss').length;
  const shouldOffer =
    tier === 1
      ? missCount >= 2 || state.candles <= 6
      : missCount >= 3 || state.candles <= 3;
  if (!shouldOffer) return null;

  const lockedIds = new Set(state.slips.filter((s) => s.locked).map((s) => s.id));
  const candidates = state.caseDef.contradictions.filter((r) => {
    if (state.usedRuleIds.includes(r.id)) return false;
    if (lockedIds.has(r.pair[0]) || lockedIds.has(r.pair[1])) return false;
    if (r.requiresRules?.some((req) => !state.usedRuleIds.includes(req))) return false;
    return true;
  });
  if (candidates.length === 0) return null;

  // 优先挑能推进新真相或已过门控的规则
  const pick =
    candidates.find((r) =>
      r.unlockFacts.some((vid) => !state.unlockedVersionIds.includes(vid))
    ) ?? candidates[0];

  type PairPart =
    | { kind: 'slip'; npcId: string; npcName: string; slotLabel: string }
    | { kind: 'evidence'; title: string }
    | { kind: 'other'; title: string };

  const resolvePart = (id: string): PairPart => {
    const slip = state.slips.find((s) => s.id === id);
    if (slip) {
      const npc = state.npcs.find((n) => n.id === slip.npcId);
      const slot = state.caseDef.timeSlots[slip.timeIndex];
      return {
        kind: 'slip',
        npcId: slip.npcId,
        npcName: npc?.name ?? '证人',
        slotLabel: slot?.label ?? '当日',
      };
    }
    const ev = state.caseDef.evidences.find((e) => e.id === id);
    if (ev) {
      return { kind: 'evidence', title: ev.title };
    }
    return { kind: 'other', title: id };
  };

  const partA = resolvePart(pick.pair[0]);
  const partB = resolvePart(pick.pair[1]);

  let directionText: string;
  let exactText: string;

  if (
    (partA.kind === 'slip' && partB.kind === 'evidence') ||
    (partA.kind === 'evidence' && partB.kind === 'slip')
  ) {
    const slipPart = partA.kind === 'slip' ? partA : (partB as Extract<PairPart, { kind: 'slip' }>);
    const evPart = partA.kind === 'evidence' ? partA : (partB as Extract<PairPart, { kind: 'evidence' }>);
    directionText = `同僚眉批：「${slipPart.npcName}所陈与『${evPart.title}』之间，细察似微有龃龉。」`;
    exactText = `卷边细注：「${slipPart.npcName}于${slipPart.slotLabel}所供，若与『${evPart.title}』并案互校，恐难自圆其说。」`;
  } else if (partA.kind === 'slip' && partB.kind === 'slip') {
    if (partA.npcId === partB.npcId) {
      directionText = `同僚眉批：「${partA.npcName}前后供词似难尽合，细味其间恐见破绽。」`;
      exactText = `卷边细注：「${partA.npcName}于${partA.slotLabel}与${partB.slotLabel}两处所陈并观，其间颇觉首尾难顾。」`;
    } else {
      directionText = `同僚眉批：「${partA.npcName}与${partB.npcName}所言前后颇有出入，耐人寻味。」`;
      exactText = `卷边细注：「${partA.npcName}于${partA.slotLabel}之词，与${partB.npcName}在${partB.slotLabel}所言并观，似乎难以两全。」`;
    }
  } else {
    const titleA = partA.kind === 'slip' ? partA.npcName : partA.title;
    const titleB = partB.kind === 'slip' ? partB.npcName : partB.title;
    directionText = `同僚眉批：「卷中『${titleA}』与『${titleB}』两处颇有出入，耐人寻味。」`;
    exactText = `卷边细注：「将『${titleA}』与『${titleB}』并案细校，似有隐情可寻。」`;
  }

  if (tier === 1) {
    return {
      level: 'two-step',
      text: directionText,
      directionText,
      exactText,
      ruleId: pick.id,
    };
  }
  return {
    level: 'direction',
    text: directionText,
    directionText,
    ruleId: pick.id,
  };
}

export interface CaseCategoryMeta {
  id: CaseCategory;
  label: string;
  shortPrefix: string;
  desc: string;
}

/** 公案四大门类（与「案头自拟」在首页平级并列） */
export const CASE_CATEGORIES: CaseCategoryMeta[] = [
  { id: 'yiding', label: '易鼎秘档', shortPrefix: '秘档', desc: '正史留名、牵动皇权与朝代更迭的宫廷秘变' },
  { id: 'chaotang', label: '朝堂大狱', shortPrefix: '大狱', desc: '史料确凿的政治冤狱、权臣倾轧与反腐要案' },
  { id: 'junxian', label: '郡县奇冤', shortPrefix: '奇冤', desc: '载入正史循吏传与法志的地方司法奇案' },
  { id: 'baiguan', label: '稗官公案', shortPrefix: '公案', desc: '话本戏曲与民间笔记流传的经典悬案' },
];

export const MAX_TIER1_PER_CATEGORY = 2;
export const MAX_TIER2_PER_CATEGORY = 2;
export const MAX_TOTAL_TIER1 = CASE_CATEGORIES.length * MAX_TIER1_PER_CATEGORY; // 8
export const MAX_TOTAL_TIER2 = CASE_CATEGORIES.length * MAX_TIER2_PER_CATEGORY; // 8

/** 分类内排序：难度阶梯由浅入深（一阶→五阶），《烛影斧声》固定首位，同阶内按朝代纪年由早到晚 */
export function sortCategoryCases<T extends { id: string; difficultyTier?: DifficultyTier; eraYear: number }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const ta = a.difficultyTier ?? 1;
    const tb = b.difficultyTier ?? 1;
    if (ta !== tb) return ta - tb;
    if (a.id === FIRST_CASE_ID) return -1;
    if (b.id === FIRST_CASE_ID) return 1;
    return a.eraYear - b.eraYear;
  });
}

export interface CatalogTierEntry {
  id: string;
  category?: CaseCategory;
  difficultyTier?: DifficultyTier;
}

/** 判定某卷宗是否已达「完美通关」（4/4 真结局且全矛盾疑窦 100% 勘破） */
export function isPerfectCaseRecord(rec?: CasePlayRecord): boolean {
  if (!rec) return false;
  return rec.bestEndingId === 'truth' && rec.totalRules > 0 && rec.bestRulesCleared >= rec.totalRules;
}

/**
 * 计算玩家当前已达到的难度阶段（一~五阶）：
 * - 初始为一阶；玩过至少 5 卷（或当前该阶全部不足 5 卷时的全部）当前阶正卷晋升下一阶，直至五阶。
 */
export function getPlayerStageProgress(
  caseRecords: Record<string, CasePlayRecord>,
  catalog: CatalogTierEntry[]
): {
  unlockedTier: DifficultyTier;
  tier1Cleared: number;
  tier1Required: number;
  tier1Total: number;
  tier2Cleared: number;
  tier2Required: number;
  tier2Total: number;
  tier3Cleared: number;
  tier3Required: number;
  tier3Total: number;
  tier4Cleared: number;
  tier4Required: number;
  tier4Total: number;
} {
  const byTier = (t: DifficultyTier) => catalog.filter((c) => (c.difficultyTier ?? 1) === t);
  const t1 = byTier(1);
  const t2 = byTier(2);
  const t3 = byTier(3);
  const t4 = byTier(4);

  const tier1Cleared = t1.filter((c) => Boolean(caseRecords[c.id])).length;
  const tier2Cleared = t2.filter((c) => Boolean(caseRecords[c.id])).length;
  const tier3Cleared = t3.filter((c) => Boolean(caseRecords[c.id])).length;
  const tier4Cleared = t4.filter((c) => Boolean(caseRecords[c.id])).length;

  const tier1Required = Math.min(5, t1.length);
  const tier2Required = Math.min(5, t2.length);
  const tier3Required = Math.min(5, t3.length);
  const tier4Required = Math.min(5, t4.length);

  let unlockedTier: DifficultyTier = 1;
  if (tier1Required > 0 && tier1Cleared >= tier1Required) {
    unlockedTier = 2;
    if (tier2Required > 0 && tier2Cleared >= tier2Required) {
      unlockedTier = 3;
      if (tier3Required > 0 && tier3Cleared >= tier3Required) {
        unlockedTier = 4;
        if (tier4Required > 0 && tier4Cleared >= tier4Required) {
          unlockedTier = 5;
        }
      }
    }
  }

  return {
    unlockedTier,
    tier1Cleared,
    tier1Required,
    tier1Total: t1.length,
    tier2Cleared,
    tier2Required,
    tier2Total: t2.length,
    tier3Cleared,
    tier3Required,
    tier3Total: t3.length,
    tier4Cleared,
    tier4Required,
    tier4Total: t4.length,
  };
}

export interface ReverseUnlockStatus {
  unlocked: boolean;
  reason?: string;
  tier1Cleared: number;
  tier1Total: number;
}

export const REVERSE_TIER1_REQUIRED = 3;

/**
 * 「易位自辩」双重开启门槛：
 * 1) 须先玩过至少 3 卷一阶正卷（不限结局）方可开启易位自辩模式；
 * 2) 仅可对玩家已玩过（不限结局）的卷宗开启易位自辩。
 */
export function getReverseUnlockStatus(
  caseId: string,
  caseRecords: Record<string, CasePlayRecord>,
  catalog: CatalogTierEntry[]
): ReverseUnlockStatus {
  const prog = getPlayerStageProgress(caseRecords, catalog);
  const required = Math.min(REVERSE_TIER1_REQUIRED, prog.tier1Total);
  if (required > 0 && prog.tier1Cleared < required) {
    return {
      unlocked: false,
      reason: `须先玩过 ${required} 卷一阶正卷（当前 ${prog.tier1Cleared}/${required}，不限结局）方可开启易位自辩`,
      tier1Cleared: prog.tier1Cleared,
      tier1Total: required,
    };
  }
  if (!caseRecords[caseId]) {
    return {
      unlocked: false,
      reason: '须先以史官身份玩过本卷（任意结局），方可开启本卷「易位自辩」',
      tier1Cleared: prog.tier1Cleared,
      tier1Total: required,
    };
  }
  return {
    unlocked: true,
    tier1Cleared: prog.tier1Cleared,
    tier1Total: required,
  };
}
