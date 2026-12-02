import type { GameState } from './types';

/**
 * 《羅生門》新手引导、顶部提示条与设置导航规则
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
