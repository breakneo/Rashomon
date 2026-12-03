import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES } from '../src/cases';
import {
  CASE_CATEGORIES,
  FIRST_CASE_ID,
  MAX_TIER1_PER_CATEGORY,
  MAX_TIER2_PER_CATEGORY,
  MAX_TOTAL_TIER1,
  MAX_TOTAL_TIER2,
  canApplyStarterDemo,
  getDifficultyMeta,
  getWatchInfo,
  isOnboardingAvailable,
  shouldAutoOpenTour,
  shouldShowSettingsGoHome,
  shouldShowStarterHintBar,
} from '../src/engine/progression';
import { buildWeatherParticles } from '../src/ui/WeatherOverlay';
import type { WeatherTheme } from '../src/engine/types';

function pearsonAbs(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  return dx > 0 && dy > 0 ? Math.abs(num / Math.sqrt(dx * dy)) : 0;
}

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

describe('五更十烛、每五卷一阶难度段位与天气粒子独立随机性回归守卫', () => {
  it('全部 10 卷正卷固定 10 支烛火且自由开放；四大门类每类至多 2 一阶 / 2 二阶（总计 ≤ 8+8），类内按难度升序且《烛影斧声》居首', () => {
    expect(ALL_CASE_CATALOG).toHaveLength(10);
    expect(CATALOG_BY_CATEGORY.yiding[0].id).toBe(FIRST_CASE_ID);
    expect(CATALOG_BY_CATEGORY.yiding[0].orderLabel).toBe('易鼎秘档');

    let totalT1 = 0;
    let totalT2 = 0;
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      const t1 = list.filter((c) => c.difficultyTier === 1).length;
      const t2 = list.filter((c) => c.difficultyTier === 2).length;
      expect(t1, `${cat.id} tier1 cap`).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(t2, `${cat.id} tier2 cap`).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
      totalT1 += t1;
      totalT2 += t2;

      for (let i = 0; i < list.length; i++) {
        const card = list[i];
        const def = PLAYABLE_CASES[card.id];
        expect(def, `${card.id} must exist in PLAYABLE_CASES`).toBeDefined();
        expect(card.playable, `${card.id} must never be locked`).toBe(true);
        expect(def.candles, `${card.id} must preserve 10 candles`).toBe(10);
        expect(def.difficultyTier, `${card.id} tier match`).toBe(card.difficultyTier);
        expect(def.category, `${card.id} category match`).toBe(cat.id);
        expect(card.orderLabel).toBe(cat.label);
        expect(card.orderLabel).not.toMatch(/[壹贰叁肆伍陆柒捌玖拾]/);
        const meta = getDifficultyMeta(def.difficultyTier);
        expect(meta.shortLabel).toBeTruthy();

        if (i > 0) {
          const prev = list[i - 1];
          expect(card.difficultyTier ?? 1).toBeGreaterThanOrEqual(prev.difficultyTier ?? 1);
          if ((card.difficultyTier ?? 1) === (prev.difficultyTier ?? 1) && prev.id !== FIRST_CASE_ID) {
            expect(card.eraYear).toBeGreaterThanOrEqual(prev.eraYear);
          }
        }
      }
    }
    expect(totalT1).toBeLessThanOrEqual(MAX_TOTAL_TIER1);
    expect(totalT2).toBeLessThanOrEqual(MAX_TOTAL_TIER2);
    expect(totalT1).toBe(5);
    expect(totalT2).toBe(4);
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

  it('全部 7 类天气粒子横坐标与动画延迟统计独立，杜绝聚拢成条纹或一行一行行进', () => {
    const themes: WeatherTheme[] = ['snow', 'blizzard', 'sleet', 'rain', 'autumn-rain', 'heat-dust', 'dawn-mist'];
    for (const theme of themes) {
      const particles = buildWeatherParticles(theme, 56, 1);
      const xs = particles.map((p) => p.x);
      const delays = particles.map((p) => p.delay);
      const durs = particles.map((p) => p.d);
      // 1) 杜绝横坐标塌缩为少量固定列
      const uniqueBins = new Set(xs.map((x) => Math.round(x / 2)));
      expect(uniqueBins.size, `${theme} x spread`).toBeGreaterThanOrEqual(25);
      // 2) 杜绝 x 与 delay 线性相关导致的“一行一行”波列
      expect(pearsonAbs(xs, delays), `${theme} x-delay corr`).toBeLessThan(0.32);
      expect(pearsonAbs(xs, durs), `${theme} x-duration corr`).toBeLessThan(0.32);
      // 3) 覆盖左中右全屏
      expect(xs.filter((x) => x < 30).length, `${theme} left coverage`).toBeGreaterThanOrEqual(8);
      expect(xs.filter((x) => x >= 30 && x < 70).length, `${theme} center coverage`).toBeGreaterThanOrEqual(12);
      expect(xs.filter((x) => x >= 70).length, `${theme} right coverage`).toBeGreaterThanOrEqual(8);
    }
  });
});
