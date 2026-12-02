/**
 * 《羅生門》新玩家体验顺序与防剧透引导规则
 * - 强制新玩家先完成卷宗壹《烛影斧声》（结案到达结局页后解锁全部后续卷宗）
 * - 新手自动引导与“自动填入第一组矛盾卡片试玩”仅限卷宗壹《烛影斧声》可用；
 *   后续章节点击右上角「引导」只展示界面说明，严禁自动填卡或剧透破绽组合。
 */

export const FIRST_CASE_ID = 'zhuying-fusheng';
export const CASE1_DONE_STORAGE_KEY = 'rashomon_case1_completed_v1';

export function isCaseUnlocked(caseId: string, case1Completed: boolean): boolean {
  if (caseId === FIRST_CASE_ID) return true;
  return Boolean(case1Completed);
}

export function shouldAutoOpenTour(caseId: string, tourDone: boolean): boolean {
  return caseId === FIRST_CASE_ID && !tourDone;
}

export function canApplyStarterDemo(caseId: string): boolean {
  return caseId === FIRST_CASE_ID;
}

export function readCase1Completed(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(CASE1_DONE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markCase1Completed(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CASE1_DONE_STORAGE_KEY, '1');
    }
  } catch {
    // 忽略无痕模式写入受限
  }
}
