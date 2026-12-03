import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, PLAYABLE_CASES } from '../src/cases';
import {
  FIRST_CASE_ID,
  canApplyStarterDemo,
  getDifficultyMeta,
  getWatchInfo,
  isOnboardingAvailable,
  shouldAutoOpenTour,
  shouldShowSettingsGoHome,
  shouldShowStarterHintBar,
} from '../src/engine/progression';
import { weatherRange } from '../src/ui/WeatherOverlay';

describe('防剧透新手引导、顶部提示条与设置导航规则', () => {
  it('新手引导（可用性/自动弹窗/自动填卡）与顶部提示条仅限卷宗壹《烛影斧声》，其余正卷全部关闭', () => {
    expect(isOnboardingAvailable(FIRST_CASE_ID)).toBe(true);
    expect(shouldAutoOpenTour(FIRST_CASE_ID, false)).toBe(true);
    expect(shouldAutoOpenTour(FIRST_CASE_ID, true)).toBe(false);
    expect(canApplyStarterDemo(FIRST_CASE_ID)).toBe(true);
    expect(shouldShowStarterHintBar(FIRST_CASE_ID)).toBe(true);

    const otherIds = Object.keys(PLAYABLE_CASES).filter((id) => id !== FIRST_CASE_ID);
    expect(otherIds.length).toBeGreaterThanOrEqual(9);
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

describe('五更十烛、每五卷一阶难度段位与天气粒子分布回归守卫', () => {
  it('全部 10 卷正卷均固定 10 支烛火且直接开放选玩，每五卷准确晋升一阶', () => {
    expect(ALL_CASE_CATALOG).toHaveLength(10);
    ALL_CASE_CATALOG.forEach((card, index) => {
      const def = PLAYABLE_CASES[card.id];
      expect(def, `${card.id} must exist in PLAYABLE_CASES`).toBeDefined();
      expect(card.playable, `${card.id} must never be locked`).toBe(true);
      expect(def.candles, `${card.id} must preserve 10 candles`).toBe(10);
      const expectedTier = index < 5 ? 1 : 2;
      expect(def.difficultyTier, `${card.id} caseDef difficultyTier`).toBe(expectedTier);
      expect(card.difficultyTier, `${card.id} catalog difficultyTier`).toBe(expectedTier);
      const meta = getDifficultyMeta(def.difficultyTier);
      expect(meta.shortLabel).toBe(expectedTier === 1 ? '一阶' : '二阶');
    });
  });

  it('五更十烛时序映射与三更/五更警示节点准确', () => {
    expect(getWatchInfo(10, 10)).toMatchObject({ watchIndex: 1, label: '一更', urgent: false });
    expect(getWatchInfo(9, 10)).toMatchObject({ watchIndex: 1, label: '一更', urgent: false });
    expect(getWatchInfo(8, 10)).toMatchObject({ watchIndex: 2, label: '二更', urgent: false });
    expect(getWatchInfo(6, 10)).toMatchObject({ watchIndex: 3, label: '三更', urgent: false });
    expect(getWatchInfo(6, 10).milestoneBanner).toContain('三更');
    expect(getWatchInfo(4, 10)).toMatchObject({ watchIndex: 4, label: '四更', urgent: false });
    expect(getWatchInfo(2, 10)).toMatchObject({ watchIndex: 5, label: '五更', urgent: true });
    expect(getWatchInfo(2, 10).milestoneBanner).toContain('五更');
    expect(getWatchInfo(1, 10)).toMatchObject({ watchIndex: 5, label: '五更', urgent: true });
    expect(getWatchInfo(0, 10)).toMatchObject({ watchIndex: 6, label: '天明', urgent: true });
  });

  it('卷宗陆暴风雪等天气粒子横向坐标均匀分布，彻底杜绝 3 条斜线聚拢回归', () => {
    const xs = Array.from({ length: 52 }, (_, i) => Math.round(weatherRange(i, -6, 114, 0.13)));
    const uniqueBins = new Set(xs);
    expect(uniqueBins.size).toBeGreaterThanOrEqual(40);
    // 验证左右全屏覆盖（左半屏、中屏、右半屏均有充足雪花）
    expect(xs.filter((x) => x < 30).length).toBeGreaterThanOrEqual(12);
    expect(xs.filter((x) => x >= 30 && x < 75).length).toBeGreaterThanOrEqual(15);
    expect(xs.filter((x) => x >= 75).length).toBeGreaterThanOrEqual(12);
  });
});
