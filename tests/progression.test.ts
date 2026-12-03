import { describe, it, expect } from 'vitest';
import { PLAYABLE_CASES } from '../src/cases';
import {
  FIRST_CASE_ID,
  canApplyStarterDemo,
  isOnboardingAvailable,
  shouldAutoOpenTour,
  shouldShowSettingsGoHome,
  shouldShowStarterHintBar,
} from '../src/engine/progression';

describe('防剧透新手引导、顶部提示条与设置导航规则', () => {
  it('新手引导（可用性/自动弹窗/自动填卡）与顶部提示条仅限卷宗壹《烛影斧声》，其余正卷全部关闭', () => {
    expect(isOnboardingAvailable(FIRST_CASE_ID)).toBe(true);
    expect(shouldAutoOpenTour(FIRST_CASE_ID, false)).toBe(true);
    expect(shouldAutoOpenTour(FIRST_CASE_ID, true)).toBe(false);
    expect(canApplyStarterDemo(FIRST_CASE_ID)).toBe(true);
    expect(shouldShowStarterHintBar(FIRST_CASE_ID)).toBe(true);

    const otherIds = Object.keys(PLAYABLE_CASES).filter((id) => id !== FIRST_CASE_ID);
    expect(otherIds.length).toBeGreaterThanOrEqual(7);
    for (const id of otherIds) {
      expect(isOnboardingAvailable(id), `${id} must disable onboarding completely`).toBe(false);
      expect(shouldAutoOpenTour(id, false), `${id} must not auto-open tour`).toBe(false);
      expect(canApplyStarterDemo(id), `${id} must never auto-fill starter pair`).toBe(false);
      expect(shouldShowStarterHintBar(id), `${id} must not render top starter hint bar`).toBe(false);
    }
  });

  it('设置弹窗中的「返回首页」仅在除首页以外的阶段展示', () => {
    expect(shouldShowSettingsGoHome('home')).toBe(false);
    expect(shouldShowSettingsGoHome('opening')).toBe(true);
    expect(shouldShowSettingsGoHome('briefing')).toBe(true);
    expect(shouldShowSettingsGoHome('playing')).toBe(true);
    expect(shouldShowSettingsGoHome('verdict')).toBe(true);
    expect(shouldShowSettingsGoHome('ended')).toBe(true);
  });
});
