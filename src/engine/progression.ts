import type { CaseCategory, DifficultyTier, GameState } from './types';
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

export function shouldShowSettingsGoHome(phase: GameState['phase']): boolean {
  return phase !== 'home';
}

export interface WatchInfo {
  watchIndex: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  phaseText: string;
  urgent: boolean;
  milestoneBanner?: string;
}

/** 五更十烛映射：保持每卷 10 支烛火不变，按余烛比例映照五更时序与心理紧迫感 */
export function getWatchInfo(candles: number, maxCandles = 10): WatchInfo {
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
    milestoneBanner: '五更将晓 · 残烛告急，慎防问非所问骤燃双烛！',
  };
}

export interface DifficultyMeta {
  tier: DifficultyTier;
  shortLabel: string;
  title: string;
  desc: string;
}

/** 每五卷一阶难度段位元数据（全阶固定 10 支烛火、绝不锁关；靠案情逻辑与结构设计而非扣费数值拉开梯度） */
export const DIFFICULTY_LADDER: Record<DifficultyTier, DifficultyMeta> = {
  1: {
    tier: 1,
    shortLabel: '一阶',
    title: '一阶 · 初入史馆',
    desc: '案情明线清晰、容错宽松；卷宗壹配专属引导与卡关锦囊，一阶其余卷卡关亦提供方向点拨',
  },
  2: {
    tier: 2,
    shortLabel: '二阶',
    title: '二阶 · 抽丝剥茧',
    desc: '无卡关提示，标准跨人互指压口风与锁档撬证，须独立辨析 2+1 假改口与隐藏连环',
  },
  3: {
    tier: 3,
    shortLabel: '三阶',
    title: '三阶 · 暗流涌动',
    desc: '引入双人时间线伪证闭环与 2-3 层因果链，须先以物证破局再跨时辰击穿同盟',
  },
  4: {
    tier: 4,
    shortLabel: '四阶',
    title: '四阶 · 铁笔问心',
    desc: '三方证词三角互锁与暗藏史实微瑕的复合口供交织，全凭缜密推理冲刺纤毫毕现',
  },
};

export function getDifficultyMeta(tier?: DifficultyTier): DifficultyMeta {
  return DIFFICULTY_LADDER[tier ?? 1] ?? DIFFICULTY_LADDER[1];
}

export interface StuckHintResult {
  level: 'exact' | 'direction';
  text: string;
}

/**
 * 一阶防卡关「史官锦囊」：
 * - 卷宗壹《烛影斧声》（最简单新手卷）：累计 2 次问偏或余烛 ≤ 5 且真相未齐时，可主动点看一条具体可破的矛盾组合，绝不卡死新手。
 * - 一阶其余卷（卷 2-5）：累计 3 次问偏或余烛 ≤ 3 且真相未齐时，仅提供「涉事人物/物证」方向点拨，保持推理乐趣。
 * - 二阶及以上（卷 6+）：不提供卡关提示，完全依靠玩家独立推理。
 */
export function getStuckHint(state: GameState): StuckHintResult | null {
  const tier = state.caseDef.difficultyTier ?? 1;
  if (tier > 1) return null;
  const provenAll = state.caseDef.facts.every((f) => {
    const truth = f.versions.find((v) => v.isTruth);
    return truth ? state.unlockedVersionIds.includes(truth.id) : true;
  });
  if (provenAll) return null;

  const isCase1 = state.caseDef.id === FIRST_CASE_ID;
  const missCount = state.log.filter((l) => l.outcome === 'miss').length;
  const shouldOffer = isCase1
    ? missCount >= 2 || state.candles <= 5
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

  // 优先挑能推进新真相或已过假改口门控的规则
  const pick =
    candidates.find((r) =>
      r.unlockFacts.some((vid) => !state.unlockedVersionIds.includes(vid))
    ) ?? candidates[0];

  const labelOf = (id: string, brief = false) => {
    const slip = state.slips.find((s) => s.id === id);
    if (slip) {
      const npc = state.npcs.find((n) => n.id === slip.npcId);
      const slot = state.caseDef.timeSlots[slip.timeIndex];
      return brief ? `${npc?.name ?? '证人'}口供` : `${npc?.name ?? ''} · ${slot?.label ?? ''}`;
    }
    const ev = state.caseDef.evidences.find((e) => e.id === id);
    return ev ? (brief ? `物证「${ev.title}」` : `物证 · ${ev.title}`) : id;
  };

  if (isCase1) {
    return {
      level: 'exact',
      text: `史官锦囊：不妨试着拿「${labelOf(pick.pair[0])}」去对「${labelOf(pick.pair[1])}」。`,
    };
  }
  return {
    level: 'direction',
    text: `一阶点拨：不妨重点比对「${labelOf(pick.pair[0], true)}」与「${labelOf(pick.pair[1], true)}」之间的出入。`,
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

/** 分类内排序：难度阶梯由浅入深（一阶→四阶），《烛影斧声》固定首位，同阶内按朝代纪年由早到晚 */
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
 * 计算玩家当前已达到的难度阶段（一~四阶）：
 * - 初始为一阶；玩过至少 5 卷（或当前全部不足 5 卷时的全部）一阶正卷晋升二阶；
 * - 玩过至少 5 卷（或当前全部）二阶正卷晋升三阶；玩过至少 5 卷（或当前全部）三阶正卷晋升四阶。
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
} {
  const byTier = (t: DifficultyTier) => catalog.filter((c) => (c.difficultyTier ?? 1) === t);
  const t1 = byTier(1);
  const t2 = byTier(2);
  const t3 = byTier(3);

  const tier1Cleared = t1.filter((c) => Boolean(caseRecords[c.id])).length;
  const tier2Cleared = t2.filter((c) => Boolean(caseRecords[c.id])).length;
  const tier3Cleared = t3.filter((c) => Boolean(caseRecords[c.id])).length;

  const tier1Required = Math.min(5, t1.length);
  const tier2Required = Math.min(5, t2.length);
  const tier3Required = Math.min(5, t3.length);

  let unlockedTier: DifficultyTier = 1;
  if (tier1Required > 0 && tier1Cleared >= tier1Required) {
    unlockedTier = 2;
    if (tier2Required > 0 && tier2Cleared >= tier2Required) {
      unlockedTier = 3;
      if (tier3Required > 0 && tier3Cleared >= tier3Required) {
        unlockedTier = 4;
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
