import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { PLAYABLE_CASES, ZHUYING_CASE } from '../src/cases';
import {
  CN_SHARE_ORIGIN,
  DEFAULT_SHARE_ORIGIN,
  assembleChronicle,
  buildCaseShareUrl,
} from '../src/engine/chronicle';
import {
  ALL_CASE_CATALOG,
  CASE_LOADERS,
  PLAYABLE_CASE_IDS,
  loadCaseById,
} from '../src/cases/catalog';
import { createInitialGameState, resolveVerdict } from '../src/engine/gameReducer';
import { getDailyChallenge } from '../src/services/dailyChallenge';
import {
  __resetMetricsClientForTest,
  resolveMetricsEndpoint,
} from '../src/services/metricsClient';
import {
  getHostPolicy,
  isGoldenAceCase,
  isModelScopeHost,
  isNonCommercialCnHost,
} from '../src/utils/hostPolicy';
import { HomeCover } from '../src/ui/HomeCover';
import { EndingScreen } from '../src/ui/EndingScreen';
import {
  PURE_SEAL_CAPTION,
  PURE_SEAL_COLOPHON_TEXT,
  renderSharePosterCanvas,
  resolveSharePosterVariant,
} from '../src/ui/sharePosterCanvas';
import { createMetricsStore, validateMetricsEvent } from '../server/metricsCore.mjs';
import { createAppServer, resolveMetricsCorsOrigin } from '../server/index.mjs';
import {
  httpRequest,
  joinPath,
  makeTempDir,
  readRepoFile,
  removeDir,
  writeFileUtf8,
} from './_nodeTestHelpers.mjs';

const tempDirs: string[] = [];
afterEach(() => {
  __resetMetricsClientForTest();
  while (tempDirs.length > 0) {
    removeDir(tempDirs.pop());
  }
});

describe('宿主感知与 .cn 非经营性 ICP 硬隔离（hostPolicy）', () => {
  it('准确识别 *.neostudio.cn 与 ?hostMode=cn / ?hostMode=promo', () => {
    expect(isNonCommercialCnHost('neostudio.cn', '')).toBe(true);
    expect(isNonCommercialCnHost('rashomon.neostudio.cn', '')).toBe(true);
    expect(isNonCommercialCnHost('sub.neostudio.cn', '')).toBe(true);
    expect(isNonCommercialCnHost('localhost', '?hostMode=cn')).toBe(true);
    expect(isNonCommercialCnHost('rashomon.breakneo.cv', '?case=zhuying-fusheng&hostMode=cn')).toBe(true);

    expect(isNonCommercialCnHost('rickren-luoshengmen.ms.show', '')).toBe(false);
    expect(isNonCommercialCnHost('www.modelscope.cn', '')).toBe(false);
    expect(isNonCommercialCnHost('rashomon.breakneo.cv', '')).toBe(false);
    expect(isNonCommercialCnHost('localhost', '')).toBe(false);
    expect(isNonCommercialCnHost('rashomon.neostudio.cn', '?hostMode=promo')).toBe(false);

    expect(isModelScopeHost('rickren-luoshengmen.ms.show')).toBe(true);
    expect(isModelScopeHost('www.modelscope.cn')).toBe(true);
    expect(isModelScopeHost('rashomon.breakneo.cv')).toBe(false);

    expect(getHostPolicy('rashomon.neostudio.cn', '')).toEqual({
      isNonCommercialCn: true,
      isModelScope: false,
      showOpenSourcePromo: false,
      showCollectorSurvey: false,
    });
    expect(getHostPolicy('rickren-luoshengmen.ms.show', '')).toEqual({
      isNonCommercialCn: false,
      isModelScope: true,
      showOpenSourcePromo: true,
      showCollectorSurvey: true,
    });

    expect(isGoldenAceCase('yangnaiwu')).toBe(true);
    expect(isGoldenAceCase('gaopingling')).toBe(true);
    expect(isGoldenAceCase('cima')).toBe(true);
    expect(isGoldenAceCase('ganlu-zhibian')).toBe(true);
    expect(isGoldenAceCase('zhuying-fusheng')).toBe(false);
  });

  it('HomeCover 与 EndingScreen 在 .cn 宿主下彻底隐藏商业/典藏版预约/定价/开源推广模块，非 .cn 宿主下正常呈现', () => {
    const dailySpec = getDailyChallenge('2026-12-28', {}, { completions: {}, revealedDate: '' });
    const homeProps = {
      selectedCase: ZHUYING_CASE,
      customCases: [],
      caseRecords: {},
      dailySpec,
      dailyRevealed: false,
      dailyStreak: 0,
      reverseUnlock: { unlocked: false, reason: '先勘破任意一卷', tier1Cleared: 0, tier1Total: 8 },
      onRevealDaily: () => {},
      onStartDaily: () => {},
      onSelectCase: () => {},
      onStart: () => {},
      onStartReverse: () => {},
      onHistory: () => {},
      onOpenStudio: () => {},
      onOpenSettings: () => {},
    };

    const cnHomeHtml = renderToStaticMarkup(
      React.createElement(HomeCover, { ...homeProps, isNonCommercialCn: true })
    );
    expect(cnHomeHtml).not.toContain('AGPLv3');
    expect(cnHomeHtml).not.toContain('GitHub');
    expect(cnHomeHtml).not.toContain('Steam');
    expect(cnHomeHtml).not.toContain('赞助');
    expect(cnHomeHtml).not.toContain('爱发电');

    const promoHomeHtml = renderToStaticMarkup(
      React.createElement(HomeCover, { ...homeProps, isNonCommercialCn: false })
    );
    expect(promoHomeHtml).toContain('32 卷全满编配音');
    expect(promoHomeHtml).toContain('1,719 条原声');
    expect(promoHomeHtml).toContain('AGPLv3 开源免费');
    expect(promoHomeHtml).toContain('https://github.com/breakneo/Rashomon');
    expect(promoHomeHtml).toContain('杨乃武与小白菜');
    expect(promoHomeHtml).toContain('高平陵洛水盟');

    const endedState = resolveVerdict(createInitialGameState(ZHUYING_CASE), {});
    const endingProps = {
      state: endedState,
      onReplay: () => {},
      onHome: () => {},
      onHistory: () => {},
    };

    const cnEndingHtml = renderToStaticMarkup(
      React.createElement(EndingScreen, { ...endingProps, isNonCommercialCn: true })
    );
    expect(cnEndingHtml).toContain('无码纯净印章版');
    expect(cnEndingHtml).not.toContain('史官典藏版');
    expect(cnEndingHtml).not.toContain('早鸟预约');
    expect(cnEndingHtml).not.toContain('定价意愿');
    expect(cnEndingHtml).not.toContain('买断');
    expect(cnEndingHtml).not.toContain('¥18');
    expect(cnEndingHtml).not.toContain('Steam');
    expect(cnEndingHtml).not.toContain('巫蛊之祸');
    expect(cnEndingHtml).not.toContain('赞助');

    const promoEndingHtml = renderToStaticMarkup(
      React.createElement(EndingScreen, { ...endingProps, isNonCommercialCn: false })
    );
    expect(promoEndingHtml).toContain('无码纯净印章版');
    expect(promoEndingHtml).toContain('晒出你的墨涂防剧透定稿卷宗');
    expect(promoEndingHtml).toContain('《史官典藏版》¥0 早鸟预约与定价意愿轻调研');
    expect(promoEndingHtml).toContain('《巫蛊之祸》《袁崇焕》《壬寅宫变》《梃击案》');
    expect(promoEndingHtml).toContain('¥18');
    expect(promoEndingHtml).toContain('¥28');
    expect(promoEndingHtml).toContain('¥38');
    expect(promoEndingHtml).toContain('仅玩免费版');
    expect(promoEndingHtml).toContain('https://github.com/breakneo/Rashomon');
    expect(promoHomeHtml).toContain('cover_mobile.webp');
    expect(promoHomeHtml).toMatch(/fetchpriority="high"/i);
    expect(promoHomeHtml).toContain('decoding="async"');
  });
});

describe('跨域名埋点扩展（share_export variant + wishlist_intent + CORS + CF Pages Function）', () => {
  it('校验并聚合 share_export variant 与零 PII wishlist_intent（支持 JSONL 重启回放）', () => {
    expect(
      validateMetricsEvent({ event: 'share_export', sessionId: 's1', variant: 'invalid_variant' }).ok
    ).toBe(false);
    expect(
      validateMetricsEvent({ event: 'wishlist_intent', sessionId: 's1' }).ok
    ).toBe(false);
    expect(
      validateMetricsEvent({ event: 'wishlist_intent', sessionId: 's1', priceTier: '99' }).ok
    ).toBe(false);

    // 确认任何意外附带的 PII 字段不会被保留
    const piiAttempt = validateMetricsEvent({
      event: 'wishlist_intent',
      sessionId: 'anon_01',
      priceTier: '28',
      caseId: 'zhuying-fusheng',
      email: 'should-be-dropped@example.com',
      phone: '13800138000',
    });
    expect(piiAttempt.ok).toBe(true);
    if (piiAttempt.ok) {
      expect(piiAttempt.event.priceTier).toBe('28');
      expect('email' in piiAttempt.event).toBe(false);
      expect('phone' in piiAttempt.event).toBe(false);
    }

    const dir = makeTempDir();
    tempDirs.push(dir);
    const logPath = joinPath(dir, 'metrics_v2.jsonl');
    const store = createMetricsStore({ logPath, maxEventsPerMinutePerIp: 100 });

    expect(
      store.record({
        event: 'share_export',
        sessionId: 'u1',
        caseId: 'zhuying-fusheng',
        shareKind: 'poster_png',
        variant: 'ink_smear_pure_seal',
      }).ok
    ).toBe(true);
    expect(
      store.record({
        event: 'share_export',
        sessionId: 'u2',
        caseId: 'cima',
        shareKind: 'poster_png',
        variant: 'pure_seal',
      }).ok
    ).toBe(true);
    expect(
      store.record({
        event: 'wishlist_intent',
        sessionId: 'u1',
        caseId: 'zhuying-fusheng',
        priceTier: '28',
      }).ok
    ).toBe(true);
    expect(
      store.record({
        event: 'wishlist_intent',
        sessionId: 'u2',
        caseId: 'cima',
        priceTier: '38',
      }).ok
    ).toBe(true);
    expect(
      store.record({
        event: 'wishlist_intent',
        sessionId: 'u3',
        caseId: 'yangnaiwu',
        priceTier: 'free_only',
      }).ok
    ).toBe(true);

    const summary = store.getSummary();
    expect(summary.totals.shareVariants).toEqual({
      ink_smear_pure_seal: 1,
      pure_seal: 1,
    });
    expect(summary.wishlistIntent).toEqual({
      total: 3,
      uniqueSessions: 3,
      byPriceTier: { '18': 0, '28': 1, '38': 1, free_only: 1 },
    });
    expect(summary.totals.wishlistIntent).toEqual(summary.wishlistIntent);

    // JSONL 重启回放一致
    const replayed = createMetricsStore({ logPath });
    expect(replayed.getSummary().wishlistIntent).toEqual(summary.wishlistIntent);
    expect(replayed.getSummary().totals.shareVariants).toEqual(summary.totals.shareVariants);
  });

  it('resolveMetricsCorsOrigin 白名单与 resolveMetricsEndpoint 行为正确', () => {
    expect(resolveMetricsCorsOrigin('https://rashomon.breakneo.cv')).toBe('https://rashomon.breakneo.cv');
    expect(resolveMetricsCorsOrigin('https://rashomon.neostudio.cn')).toBe('https://rashomon.neostudio.cn');
    expect(resolveMetricsCorsOrigin('https://rickren-luoshengmen.ms.show')).toBe('https://rickren-luoshengmen.ms.show');
    expect(resolveMetricsCorsOrigin('http://localhost:5173')).toBe('http://localhost:5173');
    expect(resolveMetricsCorsOrigin('https://evil-domain.example.com')).toBeNull();

    expect(resolveMetricsEndpoint()).toBe('/api/metrics/event');
    expect(resolveMetricsEndpoint('https://rickren-luoshengmen.ms.show/api/metrics/event')).toBe(
      'https://rickren-luoshengmen.ms.show/api/metrics/event'
    );
  });

  it('HTTP 集成：CORS 预检、跨源上报及 /robots.txt /sitemap.xml /llms.txt 正确直出（不落入 SPA 回退）', async () => {
    const dir = makeTempDir();
    tempDirs.push(dir);
    writeFileUtf8(joinPath(dir, 'index.html'), '<!doctype html><title>SPA</title>');
    writeFileUtf8(joinPath(dir, 'robots.txt'), readRepoFile('public/robots.txt'));
    writeFileUtf8(joinPath(dir, 'sitemap.xml'), readRepoFile('public/sitemap.xml'));
    writeFileUtf8(joinPath(dir, 'llms.txt'), readRepoFile('public/llms.txt'));

    const server = createAppServer({
      distDir: dir,
      env: { METRICS_LOG_PATH: joinPath(dir, 'http_v2.jsonl') },
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const optAllowed = await httpRequest(port, 'OPTIONS', '/api/metrics/event', {
        headers: { Origin: 'https://rashomon.breakneo.cv' },
      });
      expect(optAllowed.status).toBe(204);
      expect(optAllowed.headers['access-control-allow-origin']).toBe('https://rashomon.breakneo.cv');

      const optBlocked = await httpRequest(port, 'OPTIONS', '/api/metrics/event', {
        headers: { Origin: 'https://evil.example.org' },
      });
      expect(optBlocked.status).toBe(204);
      expect(optBlocked.headers['access-control-allow-origin']).toBeUndefined();

      const postWishlist = await httpRequest(port, 'POST', '/api/metrics/event', {
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://rashomon.breakneo.cv',
        },
        body: JSON.stringify({
          event: 'wishlist_intent',
          sessionId: 'cors_s1',
          caseId: 'zhuying-fusheng',
          priceTier: '28',
        }),
      });
      expect(postWishlist.status).toBe(202);
      expect(postWishlist.headers['access-control-allow-origin']).toBe('https://rashomon.breakneo.cv');

      const summaryRes = await httpRequest(port, 'GET', '/api/metrics/summary');
      expect(summaryRes.status).toBe(200);
      const summaryJson = JSON.parse(summaryRes.body);
      expect(summaryJson.wishlistIntent.total).toBe(1);
      expect(summaryJson.wishlistIntent.byPriceTier['28']).toBe(1);
      // BUG-05：公开汇总接口严禁泄露宿主机 logPath 文件路径
      expect(summaryJson.persistence).toEqual({ enabled: true, degraded: false });
      expect('logPath' in summaryJson.persistence).toBe(false);
      expect(summaryRes.body).not.toContain('logPath');
      expect(summaryRes.body).not.toContain('http_v2.jsonl');

      const robots = await httpRequest(port, 'GET', '/robots.txt');
      expect(robots.status).toBe(200);
      expect(robots.headers['content-type']).toContain('text/plain');
      expect(robots.body).toContain('User-agent: *');
      expect(robots.body).toContain('Sitemap: https://rashomon.breakneo.cv/sitemap.xml');

      const sitemap = await httpRequest(port, 'GET', '/sitemap.xml');
      expect(sitemap.status).toBe(200);
      expect(sitemap.headers['content-type']).toContain('application/xml');
      expect(sitemap.body).toContain('<urlset');
      expect(sitemap.body).toContain('zhuying-fusheng');

      const llms = await httpRequest(port, 'GET', '/llms.txt');
      expect(llms.status).toBe(200);
      expect(llms.headers['content-type']).toContain('text/plain');
      expect(llms.body).toContain('1,719');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('Cloudflare Pages Function（functions/api/metrics/event.js）合法请求返回 202 JSON，非法请求返回 400 JSON', async () => {
    const cfModPath = '../functions/api/metrics/event.js';
    const cfMod = (await import(/* @vite-ignore */ cfModPath)) as {
      onRequestOptions: (ctx: unknown) => Promise<Response>;
      onRequestPost: (ctx: unknown) => Promise<Response>;
    };

    const optRes = await cfMod.onRequestOptions({
      request: new Request('https://rashomon.breakneo.cv/api/metrics/event', {
        method: 'OPTIONS',
        headers: { Origin: 'https://rashomon.breakneo.cv' },
      }),
    });
    expect(optRes.status).toBe(204);
    expect(optRes.headers.get('Access-Control-Allow-Origin')).toBe('https://rashomon.breakneo.cv');

    const okRes = await cfMod.onRequestPost({
      request: new Request('https://rashomon.breakneo.cv/api/metrics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://rashomon.breakneo.cv' },
        body: JSON.stringify({ event: 'landing', sessionId: 'cf_s1' }),
      }),
      env: { METRICS_DISABLE_FORWARD: '1' },
    });
    expect(okRes.status).toBe(202);
    expect(okRes.headers.get('Content-Type')).toContain('application/json');
    expect(await okRes.json()).toMatchObject({ ok: true, forwarded: false });

    const badRes = await cfMod.onRequestPost({
      request: new Request('https://rashomon.breakneo.cv/api/metrics/event', {
        method: 'POST',
        body: JSON.stringify({ event: 'bad_event', sessionId: 'cf_s1' }),
      }),
      env: { METRICS_DISABLE_FORWARD: '1' },
    });
    expect(badRes.status).toBe(400);
  });
});

describe('9:16 分享长图「无码纯净印章版」Canvas 渲染验证', () => {
  it('resolveSharePosterVariant 覆盖全部 4 种自由组合，pureSeal=true 时彻底移除二维码与网址', () => {
    expect(resolveSharePosterVariant(false, false)).toBe('full');
    expect(resolveSharePosterVariant(true, false)).toBe('ink_smear');
    expect(resolveSharePosterVariant(false, true)).toBe('pure_seal');
    expect(resolveSharePosterVariant(true, true)).toBe('ink_smear_pure_seal');

    const drawnTexts: string[] = [];
    const makeMockCtx = () => {
      const grad = { addColorStop: () => {} };
      return {
        scale: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        rotate: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        arc: () => {},
        fill: () => {},
        stroke: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        drawImage: () => {},
        fillText: (text: string) => drawnTexts.push(String(text)),
        measureText: (txt: string) => ({ width: txt.length * 10 }),
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        font: '',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        textAlign: 'left',
        textBaseline: 'alphabetic',
        shadowColor: '',
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
      };
    };

    const prevDoc = (globalThis as unknown as { document?: unknown }).document;
    (globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => makeMockCtx() }),
    };

    try {
      const ended = resolveVerdict(createInitialGameState(ZHUYING_CASE), {});
      const doc = assembleChronicle(ended);

      // pureSeal=false 含扫码文案与短链，且严格 9:16（900×1600）
      drawnTexts.length = 0;
      const fullCanvas = renderSharePosterCanvas(doc, { redacted: false, pureSeal: false, scale: 2 });
      expect(fullCanvas.width).toBe(900);
      expect(fullCanvas.height).toBe(1600);
      expect(fullCanvas.width / fullCanvas.height).toBeCloseTo(9 / 16, 6);
      expect(drawnTexts).toContain('扫码重勘此夜');
      expect(drawnTexts).toContain(doc.shortShareUrl);

      // pureSeal=true（含墨涂组合）彻底移除二维码与短链，改为朱砂勘印，同样严格 9:16
      for (const redacted of [false, true]) {
        drawnTexts.length = 0;
        const pureCanvas = renderSharePosterCanvas(doc, { redacted, pureSeal: true, scale: 2 });
        expect(pureCanvas.width).toBe(900);
        expect(pureCanvas.height).toBe(1600);
        expect(drawnTexts).not.toContain('扫码重勘此夜');
        expect(drawnTexts).not.toContain(doc.shortShareUrl);
        expect(drawnTexts.some((t) => /https?:\/\/|ms\.show|breakneo\.cv|neostudio\.cn/i.test(t))).toBe(false);
        expect(drawnTexts).toContain(PURE_SEAL_CAPTION);
        expect(drawnTexts).toContain(PURE_SEAL_COLOPHON_TEXT);
      }
    } finally {
      (globalThis as unknown as { document?: unknown }).document = prevDoc;
    }
  });
});

describe('SEO/GEO 资产、门面 README、魔搭母版与 GTM v2 工厂口径一致性', () => {
  it('index.html 含合法 canonical 与 VideoGame + FAQPage JSON-LD，且不含硬编码错指魔搭的静态 og:url', async () => {
    const html = readRepoFile('index.html');
    expect(html).not.toContain('property="og:url"');
    expect(html).toContain('<link rel="canonical" href="https://rashomon.breakneo.cv/" />');
    expect(html).toContain('property="og:image" content="https://rashomon.breakneo.cv/art/cover_desktop.jpg"');
    expect(html).toContain('name="twitter:image" content="https://rashomon.breakneo.cv/art/cover_desktop.jpg"');
    expect(html).toContain('"image": "https://rashomon.breakneo.cv/art/cover_desktop.jpg"');
    expect(html).toContain('href="/art/cover_mobile.webp?v=__ART_VER__"');
    expect(html).toContain('href="/art/cover_desktop.webp?v=__ART_VER__"');
    expect(html).toContain('fetchpriority="high"');
    expect(html).toContain('1,719');
    expect(html).toContain('AGPLv3');

    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      statSync: (p: URL) => { size: number };
    };
    const mobileWebpSize = fsMod.statSync(new URL('../public/art/cover_mobile.webp', import.meta.url)).size;
    const desktopWebpSize = fsMod.statSync(new URL('../public/art/cover_desktop.webp', import.meta.url)).size;
    expect(mobileWebpSize).toBeGreaterThan(10_000);
    expect(mobileWebpSize).toBeLessThan(65 * 1024);
    expect(desktopWebpSize).toBeGreaterThan(20_000);
    expect(desktopWebpSize).toBeLessThan(150 * 1024);

    const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(ldMatch).not.toBeNull();
    const ld = JSON.parse(ldMatch![1]);
    const types = (ld['@graph'] as Array<{ '@type': string }>).map((n) => n['@type']);
    expect(types).toContain('VideoGame');
    expect(types).toContain('FAQPage');
  });

  it('BUG-05：buildCaseShareUrl 按当前运行宿主动态生成二维码链接，.cn 隔离态严禁落入魔搭地址', () => {
    expect(DEFAULT_SHARE_ORIGIN).toBe('https://rashomon.breakneo.cv');
    expect(CN_SHARE_ORIGIN).toBe('https://rashomon.neostudio.cn');

    expect(
      buildCaseShareUrl('zhuying-fusheng', { origin: 'http://127.0.0.1:7860', hostname: '127.0.0.1', search: '' }).fullUrl
    ).toBe('https://rashomon.breakneo.cv/?case=zhuying-fusheng');
    expect(
      buildCaseShareUrl('zhuying-fusheng', { origin: 'http://localhost:5173', hostname: 'localhost', search: '?hostMode=cn' }).fullUrl
    ).toBe('https://rashomon.neostudio.cn/?case=zhuying-fusheng');
    expect(
      buildCaseShareUrl('cima', { origin: 'https://rashomon.neostudio.cn', hostname: 'rashomon.neostudio.cn', search: '' }).fullUrl
    ).toBe('https://rashomon.neostudio.cn/?case=cima');
    expect(
      buildCaseShareUrl('cima', { origin: 'https://rickren-luoshengmen.ms.show', hostname: 'rickren-luoshengmen.ms.show', search: '' }).fullUrl
    ).toBe('https://rickren-luoshengmen.ms.show/?case=cima');
  });

  it('BUG-06：轻量目录索引覆盖全 32 卷且按卷动态 loadCaseById 均可正确加载', async () => {
    expect(ALL_CASE_CATALOG.length).toBe(32);
    expect(PLAYABLE_CASE_IDS.length).toBe(32);
    expect(Object.keys(CASE_LOADERS).length).toBe(32);

    const sampleIds = ['zhuying-fusheng', 'yangnaiwu', 'gaopingling', 'cima', 'ganlu-zhibian'];
    for (const id of sampleIds) {
      const def = await loadCaseById(id);
      expect(def.id).toBe(id);
      expect(def.npcs.length).toBe(3);
      expect(def.facts.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('sitemap.xml 与 llms.txt 覆盖全 32 卷，README 与魔搭母版数字一致且零个人邮箱泄露', () => {
    const sitemap = readRepoFile('public/sitemap.xml');
    const llms = readRepoFile('public/llms.txt');
    const readme = readRepoFile('README.md');
    const msReadme = readRepoFile('docs/modelscope-studio-README.md');

    for (const caseId of Object.keys(PLAYABLE_CASES)) {
      expect(sitemap, `sitemap.xml missing ${caseId}`).toContain(`?case=${caseId}`);
      expect(llms, `llms.txt missing ${caseId}`).toContain(caseId);
    }

    for (const docText of [llms, readme, msReadme]) {
      expect(docText).toContain('1,719');
      expect(docText).toContain('hi@breakneo.cv');
      expect(docText).not.toMatch(/@gmail\.com/i);
      expect(docText).not.toContain('1,290+');
    }

    expect(msReadme.startsWith('---\ntitle: 羅生門 · 古风公案对质\nemoji: ⛩️\ncolorFrom: red\ncolorTo: yellow\nsdk: docker\napp_port: 7860\npinned: false\n---')).toBe(true);
  });

  it('scripts/gtm/ v2.0 工厂清除内部标签词与过时口径，防配音截断硬断言生效，Cover B 零剧透', async () => {
    const xhsScript = readRepoFile('scripts/gtm/render_xhs_cards.mjs');
    const vidScript = readRepoFile('scripts/gtm/render_short_video.mjs');

    expect(xhsScript).not.toContain('25 卷');
    expect(xhsScript).not.toContain('25卷');
    expect(vidScript).not.toContain('25 卷');
    expect(vidScript).not.toContain('25卷');

    // BUG-02：严禁宣发物料残留内部词
    expect(vidScript).not.toContain('0秒当堂暴击');
    expect(xhsScript).not.toContain('（无码纯净版）');

    expect(xhsScript).toContain('01_cover_a_painting.png');
    expect(xhsScript).toContain('01_cover_b_ink_chronicle.png');
    expect(xhsScript).toContain('1,719');
    expect(vidScript).toContain('synthesizeGavelSfx');
    expect(vidScript).toContain('戳穿·当堂改口');
    expect(vidScript).toContain('candlesLeft: 2');

    // BUG-01：防再犯硬断言——任意幕时长不足 voiceDuration + delay + 0.35s 必须抛错
    const vidModPath = '../scripts/gtm/render_short_video.mjs';
    const vidMod = (await import(/* @vite-ignore */ vidModPath)) as {
      assertBeatDurationsSafe: (beats: Array<{ id: string; voiceDuration: number; duration: number; gavelSfx?: number }>) => void;
      computeSafeBeatDuration: (voiceDur: number, gavelSfx?: number) => number;
    };
    expect(() =>
      vidMod.assertBeatDurationsSafe([{ id: 'b1', voiceDuration: 15.0, duration: 12.0, gavelSfx: 1.0 }])
    ).toThrow(/严禁截断配音/);
    expect(() =>
      vidMod.assertBeatDurationsSafe([{ id: 'b2', voiceDuration: 15.0, duration: 15.4, gavelSfx: 1.0 }])
    ).toThrow(/严禁截断配音/);
    expect(() =>
      vidMod.assertBeatDurationsSafe([
        { id: 'b3', voiceDuration: 15.0, duration: vidMod.computeSafeBeatDuration(15.0, 1.0), gavelSfx: 1.0 },
      ])
    ).not.toThrow();

    // BUG-02：黄金 5 卷 Cover B 明文严禁泄露核心真凶/手法剧透词
    const xhsModPath = '../scripts/gtm/render_xhs_cards.mjs';
    const xhsMod = (await import(/* @vite-ignore */ xhsModPath)) as {
      COVER_B_SUSPENSE_CLAUSES: Record<string, Array<{ clause: string; redact: string }>>;
    };
    const bannedSpoilers = ['涂蜜伪造', '核心共谋', '流火病毙', '皂角水洗针', '酷刑炮制', '妄报'];
    for (const caseKey of ['zhuying-fusheng', 'yangnaiwu', 'gaopingling', 'cima', 'ganlu-zhibian']) {
      const clauses = xhsMod.COVER_B_SUSPENSE_CLAUSES[caseKey];
      expect(clauses?.length).toBe(4);
      for (const item of clauses) {
        expect(item.clause).toContain(item.redact);
        const visibleText = item.clause.replace(item.redact, '');
        for (const spoiler of bannedSpoilers) {
          expect(visibleText, `${caseKey} Cover B leaked spoiler "${spoiler}"`).not.toContain(spoiler);
        }
      }
    }
  });
});
