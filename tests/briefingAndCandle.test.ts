import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PLAYABLE_CASES, getCaseById } from '../src/cases';
import { createInitialGameState } from '../src/engine/gameReducer';
import {
  FIRST_CASE_ID,
  buildCandleBurnFx,
  getCandleUrgencyLevel,
  getCandleUrgencyMeta,
  getWatchInfo,
  shouldShowBriefingRules,
} from '../src/engine/progression';
import { BriefingPanel } from '../src/ui/BriefingPanel';
import { CandleBar } from '../src/ui/CandleBar';

describe('开场人物介绍页玩法说明精准门控（仅《烛影斧声》保留）', () => {
  it('shouldShowBriefingRules 仅对 zhuying-fusheng 返回 true，其余全卷与自拟卷均返回 false', () => {
    expect(shouldShowBriefingRules(FIRST_CASE_ID)).toBe(true);
    const otherIds = Object.keys(PLAYABLE_CASES).filter((id) => id !== FIRST_CASE_ID);
    expect(otherIds.length).toBeGreaterThanOrEqual(24);
    for (const id of otherIds) {
      expect(shouldShowBriefingRules(id), `${id} should hide briefing rules`).toBe(false);
    }
    expect(shouldShowBriefingRules('custom-demo-001')).toBe(false);
  });

  it('《烛影斧声》人物介绍页完整保留玩法说明、案情背景、人物简介与开始勘问按钮', () => {
    const def = getCaseById(FIRST_CASE_ID);
    const st = createInitialGameState(def);
    const html = renderToStaticMarkup(
      React.createElement(BriefingPanel, { caseDef: def, npcs: st.npcs, onStart: () => {} })
    );
    expect(html).toContain('class="briefing-rules"');
    expect(html).toContain('<b>怎么问</b>');
    expect(html).toContain('<b>烛火</b>');
    expect(html).toContain('<b>破绽</b>');
    expect(html).toContain('<b>口风</b>');
    expect(html).toContain(def.mission);
    if (def.briefingSummary) expect(html).toContain(def.briefingSummary);
    for (const npc of st.npcs) expect(html).toContain(npc.name);
    expect(html).toContain('开始勘问');
  });

  it('非《烛影斧声》正卷（含《十五贯》《景龙毒饼案》《瀛台暴崩案》等全部 24 卷）及自拟卷不渲染玩法说明块，但完整保留背景与人物', () => {
    const spotCheckIds = ['shiwuguan', 'jinglong', 'yingtai'];
    for (const id of spotCheckIds) {
      expect(PLAYABLE_CASES[id], `${id} must exist`).toBeDefined();
    }

    const otherIds = Object.keys(PLAYABLE_CASES).filter((id) => id !== FIRST_CASE_ID);
    for (const id of otherIds) {
      const def = getCaseById(id);
      const st = createInitialGameState(def);
      const html = renderToStaticMarkup(
        React.createElement(BriefingPanel, { caseDef: def, npcs: st.npcs, onStart: () => {} })
      );
      expect(html, `${id} must not render briefing-rules`).not.toContain('briefing-rules');
      expect(html, `${id} must not render 怎么问`).not.toContain('<b>怎么问</b>');
      expect(html, `${id} must preserve mission`).toContain(def.mission);
      for (const npc of st.npcs) {
        expect(html, `${id} must preserve npc ${npc.name}`).toContain(npc.name);
      }
      expect(html, `${id} must preserve start button`).toContain('开始勘问');
    }

    // 自拟卷宗同样不渲染玩法说明块
    const base = getCaseById('shiwuguan');
    const customDef = { ...base, id: 'custom-test-case', title: '自拟测试卷' };
    const customState = createInitialGameState(customDef);
    const customHtml = renderToStaticMarkup(
      React.createElement(BriefingPanel, { caseDef: customDef, npcs: customState.npcs, onStart: () => {} })
    );
    expect(customHtml).not.toContain('briefing-rules');
    expect(customHtml).not.toContain('<b>怎么问</b>');
    expect(customHtml).toContain('开始勘问');
  });
});

describe('对质页烛火分级紧迫感与扣烛差值状态逻辑', () => {
  it('烛火紧迫等级准确划分为 calm (6-10) / tense (3-5) / critical (<=2)，且残烛微标纯古风无现代系统词', () => {
    for (const c of [10, 9, 8, 7, 6]) {
      expect(getCandleUrgencyLevel(c, 10)).toBe('calm');
      expect(getCandleUrgencyMeta(c, 10)).toEqual({ level: 'calm' });
    }
    for (const c of [5, 4, 3]) {
      expect(getCandleUrgencyLevel(c, 10)).toBe('tense');
      expect(getCandleUrgencyMeta(c, 10)).toEqual({ level: 'tense' });
    }

    const u2 = getCandleUrgencyMeta(2, 10);
    const u1 = getCandleUrgencyMeta(1, 10);
    const u0 = getCandleUrgencyMeta(0, 10);
    expect(u2).toEqual({ level: 'critical', alertBadge: '五更欲曙' });
    expect(u1).toEqual({ level: 'critical', alertBadge: '残烛将尽' });
    expect(u0).toEqual({ level: 'critical', alertBadge: '天明封卷' });

    for (const badge of [u2.alertBadge, u1.alertBadge, u0.alertBadge]) {
      expect(badge).not.toMatch(/HP|系统|警告|血量|临界|错误|Error|Warning/i);
    }
  });

  it('buildCandleBurnFx 准确计算命中耗1烛、全阶问偏耗1烛、乘胜追击免耗及更次节点', () => {
    // 常规命中耗 1 烛
    const burn1 = buildCandleBurnFx({
      beforeCandles: 10,
      afterCandles: 9,
      maxCandles: 10,
      tier: 2,
      outcome: 'hit',
    });
    expect(burn1).toMatchObject({
      kind: 'burn',
      cost: 1,
      label: '耗去一烛',
      extinguishedIndices: [9],
      heavyShock: false,
    });
    expect(burn1?.milestone).toBeUndefined();

    // 二至五阶问偏同样仅耗 1 烛（7 -> 6，跨入三更）
    const missTier3 = buildCandleBurnFx({
      beforeCandles: 7,
      afterCandles: 6,
      maxCandles: 10,
      tier: 3,
      outcome: 'miss',
    });
    expect(missTier3).toMatchObject({
      kind: 'miss',
      cost: 1,
      label: '问偏 · 耗去一烛',
      extinguishedIndices: [6],
      heavyShock: false,
    });
    expect(missTier3?.milestone).toContain('三更');

    // 一阶问偏仅耗 1 烛（不触发 heavyShock）
    const tier1Miss = buildCandleBurnFx({
      beforeCandles: 9,
      afterCandles: 8,
      maxCandles: 10,
      tier: 1,
      outcome: 'miss',
    });
    expect(tier1Miss).toMatchObject({
      kind: 'miss',
      cost: 1,
      label: '问偏 · 耗去一烛',
      extinguishedIndices: [8],
      heavyShock: false,
    });

    // 乘胜追击免耗烛火
    const freeFx = buildCandleBurnFx({
      beforeCandles: 5,
      afterCandles: 5,
      maxCandles: 10,
      tier: 3,
      outcome: 'hit',
      piercedBluff: true,
    });
    expect(freeFx).toMatchObject({
      kind: 'free',
      cost: 0,
      label: '乘胜追击 · 免耗烛火',
      extinguishedIndices: [],
      heavyShock: false,
    });

    // 无消耗时返回 null
    expect(
      buildCandleBurnFx({
        beforeCandles: 5,
        afterCandles: 5,
        maxCandles: 10,
        tier: 2,
        outcome: 'locked',
      })
    ).toBeNull();

    // 踏入五更残烛告急节点（3 -> 2）
    const intoFifth = buildCandleBurnFx({
      beforeCandles: 3,
      afterCandles: 2,
      maxCandles: 10,
      tier: 3,
      outcome: 'miss',
    });
    expect(intoFifth?.milestone).toContain('五更');
    expect(intoFifth?.milestone).not.toContain('双烛');
    expect(intoFifth?.extinguishedIndices).toEqual([2]);
  });

  it('CandleBar 组件渲染分层焰芯错峰相位、断烟余烬与三级紧迫样式', () => {
    // 充裕期：8 支燃烛应各自带有不同的 --flame-delay，杜绝同步摆动
    const calmHtml = renderToStaticMarkup(
      React.createElement(CandleBar, {
        candles: 8,
        maxCandles: 10,
        watchInfo: getWatchInfo(8, 10, 2),
        urgency: getCandleUrgencyMeta(8, 10),
        missCandleCost: 1,
        fx: null,
      })
    );
    expect(calmHtml).toContain('urgency-calm');
    expect(calmHtml).toContain('data-tour="candles"');
    expect(calmHtml).not.toContain('再耗一烛');
    const delays = [...calmHtml.matchAll(/--flame-delay:([^;"]+)/g)].map((m) => m[1]);
    expect(delays).toHaveLength(10);
    expect(new Set(delays).size).toBeGreaterThanOrEqual(8);
    expect(calmHtml).not.toContain('candle-alert-pill');

    // 中局紧绷期（4 烛）
    const tenseHtml = renderToStaticMarkup(
      React.createElement(CandleBar, {
        candles: 4,
        maxCandles: 10,
        watchInfo: getWatchInfo(4, 10, 2),
        urgency: getCandleUrgencyMeta(4, 10),
        missCandleCost: 1,
        fx: null,
      })
    );
    expect(tenseHtml).toContain('urgency-tense');
    expect(tenseHtml).not.toContain('candle-alert-pill');

    // 残烛告急 + 问偏断烟反馈（2 -> 1）
    const fx = buildCandleBurnFx({
      beforeCandles: 2,
      afterCandles: 1,
      maxCandles: 10,
      tier: 3,
      outcome: 'miss',
    })!;
    const criticalHtml = renderToStaticMarkup(
      React.createElement(CandleBar, {
        candles: 1,
        maxCandles: 10,
        watchInfo: getWatchInfo(1, 10, 3),
        urgency: getCandleUrgencyMeta(1, 10),
        missCandleCost: 1,
        fx: { ...fx, seq: 1 },
      })
    );
    expect(criticalHtml).toContain('urgency-critical');
    expect(criticalHtml).toContain('shake-mild');
    expect(criticalHtml).toContain('candles-flash mild');
    expect(criticalHtml).toContain('candle-snuff-flame');
    expect(criticalHtml).toContain('candle-ember');
    expect(criticalHtml).toContain('candle-smoke wisp-a');
    expect(criticalHtml).toContain('candle-smoke wisp-b');
    expect(criticalHtml).toContain('残烛将尽');
    expect(criticalHtml).toContain('问偏 · 耗去一烛');
    expect(criticalHtml).not.toContain('两烛');
    expect((criticalHtml.match(/candle-unit extinguishing/g) ?? []).length).toBe(1);
    expect((criticalHtml.match(/candle-unit lit/g) ?? []).length).toBe(1);
  });
});

async function loadUiSources(): Promise<{ appSource: string; cssSource: string }> {
  const fsModuleName = 'node:fs';
  const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
    readFileSync: (p: URL, enc: 'utf8') => string;
  };
  return {
    appSource:
      fsMod.readFileSync(new URL('../src/ui/App.tsx', import.meta.url), 'utf8') +
      '\n' +
      fsMod.readFileSync(new URL('../src/ui/GameSession.tsx', import.meta.url), 'utf8'),
    cssSource: fsMod.readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8'),
  };
}

describe('对质页顶部含蜡烛状态条固定吸顶与防遮挡护栏', () => {
  const extractRuleBlock = (cssSource: string, selectorPattern: RegExp): string => {
    const match = cssSource.match(selectorPattern);
    expect(match, `CSS rule matching ${selectorPattern} should exist`).not.toBeNull();
    return match![0];
  };

  const extractZIndex = (cssSource: string, selectorPattern: RegExp): number => {
    const block = extractRuleBlock(cssSource, selectorPattern);
    const zMatch = block.match(/z-index\s*:\s*(\d+)/);
    expect(zMatch, `z-index should exist in ${selectorPattern}`).not.toBeNull();
    return Number(zMatch![1]);
  };

  it('App.tsx 在对质页为包含 CandleBar 的顶栏挂载 topbar-sticky 类并同步 --sticky-topbar-h', async () => {
    const { appSource } = await loadUiSources();
    expect(appSource).toContain("className={`topbar ${state.phase === 'playing' ? 'topbar-sticky' : ''}`}");
    expect(appSource).toContain("data-sticky={state.phase === 'playing' ? 'true' : undefined}");
    expect(appSource).toContain("'--sticky-topbar-h'");
    expect(appSource).toContain('<CandleBar');
  });

  it('父容器 .app 不使用会破坏 sticky 的 overflow: hidden/auto，且对质页取消多余顶距避免顶部漏字', async () => {
    const { cssSource } = await loadUiSources();
    const appBlock = extractRuleBlock(cssSource, /\.app\s*\{[^}]+\}/);
    expect(appBlock).toContain('overflow-x: clip');
    expect(appBlock).not.toMatch(/overflow\s*:\s*(hidden|auto|scroll)/);
    expect(cssSource).toMatch(/\.app\.phase-playing\s*\{\s*padding-top:\s*0;\s*\}/);
  });

  it('.topbar.topbar-sticky 具备吸顶定位、安全区、不透字深底、底部阴影及 overflow: visible 防裁切', async () => {
    const { cssSource } = await loadUiSources();
    const stickyBlock = extractRuleBlock(cssSource, /\.topbar\.topbar-sticky\s*\{[^}]+\}/);
    expect(stickyBlock).toContain('position: sticky');
    expect(stickyBlock).toContain('top: 0');
    expect(stickyBlock).toContain('overflow: visible');
    expect(stickyBlock).toContain('env(safe-area-inset-top)');
    expect(stickyBlock).toContain('backdrop-filter:');
    expect(stickyBlock).toContain('box-shadow:');
    expect(stickyBlock).toContain('background:');

    const candlesBlock = extractRuleBlock(cssSource, /^\.candles\s*\{[^}]+\}/m);
    expect(candlesBlock).toContain('overflow: visible');
    expect(candlesBlock).not.toMatch(/overflow\s*:\s*(hidden|clip)/);
  });

  it('固定状态条 z-index 高于滚动内容与操作坞，且严格低于移动端抽屉、过场、模态框与引导遮罩', async () => {
    const { cssSource } = await loadUiSources();
    const topbarZ = extractZIndex(cssSource, /\.topbar\.topbar-sticky\s*\{[^}]+\}/);
    const mobileTabsZ = extractZIndex(cssSource, /\.mobile-tabs\s*\{[^}]*position:\s*sticky[^}]+\}/);
    const vignetteZ = extractZIndex(cssSource, /\.stage-candle-vignette\s*\{[^}]+\}/);
    const dockZ = extractZIndex(cssSource, /\.dock\s*\{[^}]+\}/);
    const mobileNotesDrawerZ = extractZIndex(cssSource, /\.notes,\s*\.phase-playing \.notes\s*\{[^}]+\}/);
    const cineZ = extractZIndex(cssSource, /\.cine\s*\{[^}]+\}/);
    const cutZ = extractZIndex(cssSource, /\.cut\s*\{[^}]+\}/);
    const modalZ = extractZIndex(cssSource, /\.modal\s*\{[^}]+\}/);
    const tourZ = extractZIndex(cssSource, /\.tour-root\s*\{[^}]+\}/);
    const glossZ = extractZIndex(cssSource, /\.gloss-pop\s*\{[^}]+\}/);

    expect(topbarZ).toBeGreaterThan(mobileTabsZ);
    expect(topbarZ).toBeGreaterThan(vignetteZ);
    expect(topbarZ).toBeGreaterThan(dockZ);

    expect(topbarZ).toBeLessThan(mobileNotesDrawerZ);
    expect(topbarZ).toBeLessThan(cineZ);
    expect(topbarZ).toBeLessThan(cutZ);
    expect(topbarZ).toBeLessThan(modalZ);
    expect(topbarZ).toBeLessThan(tourZ);
    expect(topbarZ).toBeLessThan(glossZ);
  });

  it('桌面端侧边笔记、移动端分签栏与更次横幅均依据 --sticky-topbar-h 顺接对齐，不与固定顶栏重叠', async () => {
    const { cssSource } = await loadUiSources();
    const desktopNotesBlock = extractRuleBlock(cssSource, /\.phase-playing \.notes\s*\{[^}]+\}/);
    expect(desktopNotesBlock).toContain('var(--sticky-topbar-h');

    const mobileTabsBlock = extractRuleBlock(cssSource, /\.mobile-tabs\s*\{[^}]*position:\s*sticky[^}]+\}/);
    expect(mobileTabsBlock).toContain('var(--sticky-topbar-h');

    const watchBannerBlock = extractRuleBlock(cssSource, /\.watch-banner\s*\{[^}]+\}/);
    expect(watchBannerBlock).toContain('var(--sticky-topbar-h');
  });
});
