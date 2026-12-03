import type { DifficultyTier, GameState } from './types';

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

/** 每五卷一阶难度段位元数据（严禁减少 10 支烛火，仅凭案情结构、假改口层级与互指链逐阶提升） */
export const DIFFICULTY_LADDER: Record<DifficultyTier, DifficultyMeta> = {
  1: {
    tier: 1,
    shortLabel: '一阶',
    title: '一阶 · 初入史馆',
    desc: '单重假改口与明线物证为主，适合熟悉对质、破绽与压低口风节奏',
  },
  2: {
    tier: 2,
    shortLabel: '二阶',
    title: '二阶 · 抽丝剥茧',
    desc: '多人假改口叠加跨人互指链，须善用破绽与口风双轨撬开锁档密证',
  },
  3: {
    tier: 3,
    shortLabel: '三阶',
    title: '三阶 · 暗流涌动',
    desc: '伪证闭环与延迟连环反转交织，需精准识别同伙防线薄弱点',
  },
  4: {
    tier: 4,
    shortLabel: '四阶',
    title: '四阶 · 铁笔问心',
    desc: '高口风多重心理博弈与隐藏史料暗线，每一步对质皆须步步为营',
  },
};

export function getDifficultyMeta(tier?: DifficultyTier): DifficultyMeta {
  return DIFFICULTY_LADDER[tier ?? 1] ?? DIFFICULTY_LADDER[1];
}
