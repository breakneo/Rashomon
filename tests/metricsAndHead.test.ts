import { afterEach, describe, expect, it } from 'vitest';
import { PLAYABLE_CASES } from '../src/cases';
import {
  __resetMetricsClientForTest,
  getSessionAttribution,
  parseAttributionFromSearch,
  resolveDirectCaseId,
} from '../src/services/metricsClient';
import {
  authorizeMetricsRequest,
  createMetricsStore,
  validateMetricsEvent,
} from '../server/metricsCore.mjs';
import { createAppServer } from '../server/index.mjs';
import {
  httpRequest,
  joinPath,
  makeTempDir,
  readRepoFile,
  removeDir,
  writeBinaryBytes,
  writeFileUtf8,
} from './_nodeTestHelpers.mjs';

const tempDirs: string[] = [];
afterEach(() => {
  __resetMetricsClientForTest();
  while (tempDirs.length > 0) {
    removeDir(tempDirs.pop());
  }
});

describe('服务端归因与 5 阶漏斗引擎（metricsCore）', () => {
  it('严格白名单校验事件名、sessionId、字段清洗与耗时范围', () => {
    expect(validateMetricsEvent(null).ok).toBe(false);
    expect(validateMetricsEvent({ event: 'evil_event', sessionId: 's1' }).ok).toBe(false);
    expect(validateMetricsEvent({ event: 'landing', sessionId: 'bad id with space' }).ok).toBe(false);
    expect(validateMetricsEvent({ event: 'first_clash_hit', sessionId: 's1', elapsedSec: -5 }).ok).toBe(false);
    expect(validateMetricsEvent({ event: 'first_clash_hit', sessionId: 's1', elapsedSec: 999999 }).ok).toBe(false);

    const okRes = validateMetricsEvent({
      event: 'case_finish',
      sessionId: 'rs_abc_123',
      src: 'xhs<script>',
      post: 'xhs_w1_01',
      caseId: 'zhuying-fusheng',
      device: 'mobile',
      endingType: 'truth',
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.event.src).toBe('xhsscript');
      expect(okRes.event.endingId).toBe('truth');
      expect(okRes.event.endingType).toBe('truth');
      expect(okRes.event.device).toBe('mobile');
    }
  });

  it('精准聚合 totals / byChannel / byPost / byCase 5 阶漏斗转化率并支持 JSONL 重启回放', () => {
    const dir = makeTempDir();
    tempDirs.push(dir);
    const logPath = joinPath(dir, 'metrics.jsonl');

    const store = createMetricsStore({ logPath, maxEventsPerMinutePerIp: 100 });

    // 会话 1（小红书帖子 01）：走完全 5 阶漏斗（90s 内破绽激活）
    for (const ev of [
      { event: 'landing', sessionId: 'u1', src: 'xhs', post: 'xhs_w1_01', caseId: 'zhuying-fusheng', device: 'mobile' },
      { event: 'case_start', sessionId: 'u1', src: 'xhs', post: 'xhs_w1_01', caseId: 'zhuying-fusheng', device: 'mobile' },
      { event: 'first_clash_hit', sessionId: 'u1', src: 'xhs', post: 'xhs_w1_01', caseId: 'zhuying-fusheng', elapsedSec: 72 },
      { event: 'case_finish', sessionId: 'u1', src: 'xhs', post: 'xhs_w1_01', caseId: 'zhuying-fusheng', endingId: 'truth' },
      { event: 'share_export', sessionId: 'u1', src: 'xhs', post: 'xhs_w1_01', caseId: 'zhuying-fusheng', shareKind: 'poster_png' },
    ]) {
      expect(store.record(ev, { ip: '10.0.0.1' }).ok).toBe(true);
    }

    // 会话 2（小红书帖子 01）：启动但未结案
    for (const ev of [
      { event: 'landing', sessionId: 'u2', src: 'xhs', post: 'xhs_w1_01', caseId: 'zhuying-fusheng', device: 'mobile' },
      { event: 'case_start', sessionId: 'u2', src: 'xhs', post: 'xhs_w1_01', caseId: 'zhuying-fusheng', device: 'mobile' },
    ]) {
      expect(store.record(ev, { ip: '10.0.0.2' }).ok).toBe(true);
    }

    // 会话 3（B站帖子 01）：启动、210s 破绽、结案但未分享
    for (const ev of [
      { event: 'landing', sessionId: 'u3', src: 'bili', post: 'bili_w1_01', caseId: 'shaqiu-zhimou', device: 'desktop' },
      { event: 'case_start', sessionId: 'u3', src: 'bili', post: 'bili_w1_01', caseId: 'shaqiu-zhimou', device: 'desktop' },
      { event: 'first_clash_hit', sessionId: 'u3', src: 'bili', post: 'bili_w1_01', caseId: 'shaqiu-zhimou', elapsedSec: 210 },
      { event: 'case_finish', sessionId: 'u3', src: 'bili', post: 'bili_w1_01', caseId: 'shaqiu-zhimou', endingId: 'curved' },
    ]) {
      expect(store.record(ev, { ip: '10.0.0.3' }).ok).toBe(true);
    }

    const summary = store.getSummary();
    expect(summary.totals.uv).toBe(3);
    expect(summary.totals.counts).toEqual({
      landing: 3,
      case_start: 3,
      first_clash_hit: 2,
      case_finish: 2,
      share_export: 1,
    });
    expect(summary.totals.rates.firstClashRate).toBeCloseTo(2 / 3, 3);
    expect(summary.totals.rates.within3MinClashRate).toBeCloseTo(1 / 3, 3);
    expect(summary.totals.rates.finishRate).toBeCloseTo(2 / 3, 3);
    expect(summary.totals.rates.shareRate).toBeCloseTo(0.5, 3);
    expect(summary.totals.avgFirstClashSec).toBe(141);

    expect(summary.byChannel.xhs.uv).toBe(2);
    expect(summary.byChannel.xhs.rates.shareRate).toBe(1);
    expect(summary.byChannel.bili.uv).toBe(1);
    expect(summary.byPost[0].post).toBe('xhs_w1_01');
    expect(summary.byPost[1].post).toBe('bili_w1_01');
    expect(summary.byCase[0].caseId).toBe('zhuying-fusheng');
    expect(summary.byCase[0].endings.truth).toBe(1);

    // 模拟进程重启，从 JSONL 恢复全量统计
    const replayed = createMetricsStore({ logPath });
    expect(replayed.getSummary().totals.uv).toBe(3);
    expect(replayed.getSummary().totals.counts.share_export).toBe(1);
  });

  it('JSONL 路径不可写时优雅降级纯内存聚合，且按 IP 限流生效', () => {
    const dir = makeTempDir();
    tempDirs.push(dir);
    // 将目录本身作为 logPath 触发 appendFileSync 写入错误（EISDIR）
    const store = createMetricsStore({ logPath: dir, maxEventsPerMinutePerIp: 2 });

    const r1 = store.record({ event: 'landing', sessionId: 'mem1' }, { ip: '1.2.3.4' });
    const r2 = store.record({ event: 'case_start', sessionId: 'mem1', caseId: 'zhuying-fusheng' }, { ip: '1.2.3.4' });
    const r3 = store.record({ event: 'case_finish', sessionId: 'mem1', caseId: 'zhuying-fusheng' }, { ip: '1.2.3.4' });

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(false);
    if (!r3.ok) {
      expect(r3.status).toBe(429);
      expect(r3.code).toBe('RATE_LIMITED');
    }

    const summary = store.getSummary();
    expect(summary.persistence.degraded).toBe(true);
    expect(summary.totals.uv).toBe(1);
    expect(summary.totals.counts.case_start).toBe(1);
  });

  it('METRICS_TOKEN 未配置时放行，配置时严格校验 ?token= 与 Bearer 鉴权', () => {
    expect(authorizeMetricsRequest({ url: '/api/metrics/summary', headers: {} }, {}).allowed).toBe(true);

    const env = { METRICS_TOKEN: 'secret-token-2026' };
    expect(authorizeMetricsRequest({ url: '/api/metrics/summary', headers: {} }, env).allowed).toBe(false);
    expect(authorizeMetricsRequest({ url: '/api/metrics/summary?token=wrong', headers: {} }, env).allowed).toBe(false);
    expect(
      authorizeMetricsRequest({ url: '/api/metrics/summary?token=secret-token-2026', headers: {} }, env).allowed
    ).toBe(true);
    expect(
      authorizeMetricsRequest(
        { url: '/api/metrics/summary', headers: { authorization: 'Bearer secret-token-2026' } },
        env
      ).allowed
    ).toBe(true);
  });
});

describe('前端归因解析与 ?case= 单卷直达容错（metricsClient）', () => {
  it('支持 ?src/?post 与 utm_source/utm_campaign 兜底及 sessionStorage 持久化', () => {
    expect(parseAttributionFromSearch('')).toMatchObject({ src: 'direct', post: 'none' });
    expect(parseAttributionFromSearch('?src=xhs&post=xhs_w1_01')).toMatchObject({
      src: 'xhs',
      post: 'xhs_w1_01',
      hasExplicitSrc: true,
      hasExplicitPost: true,
    });
    expect(parseAttributionFromSearch('?utm_source=bili&utm_campaign=bili_w1_02')).toMatchObject({
      src: 'bili',
      post: 'bili_w1_02',
    });

    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    const first = getSessionAttribution('?src=taptap&post=tap_day0', storage);
    expect(first.src).toBe('taptap');
    expect(first.post).toBe('tap_day0');
    expect(first.sessionId).toMatch(/^rs_/);

    // 后续无参跳转仍保留同一匿名会话与渠道归因
    const second = getSessionAttribution('', storage);
    expect(second.sessionId).toBe(first.sessionId);
    expect(second.src).toBe('taptap');
    expect(second.post).toBe('tap_day0');
  });

  it('resolveDirectCaseId 兼容仓库精确 ID 与下划线别名，非法参数静默返回 null', () => {
    const ids = Object.keys(PLAYABLE_CASES);
    expect(resolveDirectCaseId('?case=zhuying-fusheng', ids)).toBe('zhuying-fusheng');
    expect(resolveDirectCaseId('?case=zhuying_fusheng', ids)).toBe('zhuying-fusheng');
    expect(resolveDirectCaseId('?src=xhs&case=SHAQIU_ZHIMOU', ids)).toBe('shaqiu-zhimou');
    expect(resolveDirectCaseId('?case=not_exist_case', ids)).toBeNull();
    expect(resolveDirectCaseId('?src=xhs', ids)).toBeNull();
    expect(resolveDirectCaseId('', ids)).toBeNull();
  });
});

describe('HTTP 集成：HEAD / 返回 200、OG 元标签与 /api/metrics 端到端闭环', () => {
  it('index.html 包含升级后的标题与完整 OpenGraph 标签', () => {
    const html = readRepoFile('index.html');
    expect(html).toContain('羅生門 — 古风历史公案推理游戏 · 32卷真实史料即点即玩');
    expect(html).toContain('property="og:type"');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('property="og:description"');
    expect(html).toContain('property="og:image"');
  });

  it('HEAD / 与静态资源 HEAD 返回 200 且无响应体，/api/metrics/event 与 summary 鉴权联动', async () => {
    const dir = makeTempDir();
    tempDirs.push(dir);
    writeFileUtf8(joinPath(dir, 'index.html'), '<!doctype html><title>test</title>');
    writeBinaryBytes(joinPath(dir, 'art/cover_desktop.jpg'), [0xff, 0xd8, 0xff, 0xd9]);

    const logPath = joinPath(dir, 'metrics.jsonl');
    const server = createAppServer({
      distDir: dir,
      env: { METRICS_TOKEN: 'day0-secret', METRICS_LOG_PATH: logPath },
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const headRoot = await httpRequest(port, 'HEAD', '/');
      expect(headRoot.status).toBe(200);
      expect(headRoot.headers['content-type']).toContain('text/html');
      expect(Number(headRoot.headers['content-length'])).toBeGreaterThan(0);
      expect(headRoot.body).toBe('');

      const headAsset = await httpRequest(port, 'HEAD', '/art/cover_desktop.jpg');
      expect(headAsset.status).toBe(200);
      expect(headAsset.headers['content-type']).toBe('image/jpeg');
      expect(headAsset.headers['content-length']).toBe('4');
      expect(headAsset.body).toBe('');

      const headHealth = await httpRequest(port, 'HEAD', '/api/health');
      expect(headHealth.status).toBe(200);
      expect(headHealth.body).toBe('');

      const postEvent = await httpRequest(port, 'POST', '/api/metrics/event', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'landing',
          sessionId: 'http_s1',
          src: 'xhs',
          post: 'xhs_w1_01',
          caseId: 'zhuying-fusheng',
          device: 'mobile',
        }),
      });
      expect(postEvent.status).toBe(202);

      const unauthSummary = await httpRequest(port, 'GET', '/api/metrics/summary');
      expect(unauthSummary.status).toBe(401);

      const authSummary = await httpRequest(port, 'GET', '/api/metrics/summary?token=day0-secret');
      expect(authSummary.status).toBe(200);
      const parsed = JSON.parse(authSummary.body);
      expect(parsed.ok).toBe(true);
      expect(parsed.totals.uv).toBe(1);
      expect(parsed.byChannel.xhs.counts.landing).toBe(1);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
