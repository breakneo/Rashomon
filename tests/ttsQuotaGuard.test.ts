import { describe, expect, it } from 'vitest';
import { PLAYABLE_CASES } from '../src/cases';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import {
  buildJobsForCase,
  buildLogicSupplementJobs,
  computeRateLimitWaitMs,
  countRecordedInCurrentPacificDay,
  getDaily429CooldownSchedule,
  getPacificDayKey,
  LOCKED_MODEL,
  orderCasesForTtsQueue,
  parseRetryDelaySeconds,
  RPM_MAX_REQUESTS,
  RPM_WINDOW_MS,
} from '../scripts/remake_cases4_7_31flash.mjs';

describe('Gemini 3.1 Flash TTS 防早停配额守卫', () => {
  it('61s 滑动窗口严格限制 <= 9 次请求，杜绝 10 RPM 误撞', () => {
    const now = 1_000_000;
    // 8 次请求均匀间隔 > 6.6s，无需额外等待
    const eight = Array.from({ length: 8 }, (_, i) => now - (8 - i) * 7000);
    expect(computeRateLimitWaitMs(eight, now)).toBe(0);

    // 第 9 次刚满 9 条，下一次必须等到最早那条移出 61s 窗口
    const nine = Array.from({ length: RPM_MAX_REQUESTS }, (_, i) => now - (RPM_MAX_REQUESTS - i) * 6600);
    const wait = computeRateLimitWaitMs(nine, now);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBe(RPM_WINDOW_MS + 500 - (now - nine[0]));
  });

  it('精准解析 Google 429 响应中的 Please retry in 与 retryDelay', () => {
    expect(parseRetryDelaySeconds('Please retry in 53.633442896s.')).toBeCloseTo(53.633, 2);
    expect(parseRetryDelaySeconds('Please retry in 1h1m1.5s.')).toBeCloseTo(3661.5, 2);
    expect(parseRetryDelaySeconds('Please retry in 55m15s.')).toBeCloseTo(3315, 1);
    expect(parseRetryDelaySeconds('{"retryDelay":"42s"}')).toBe(42);
    expect(parseRetryDelaySeconds('no delay here')).toBeNull();
  });

  it('未满 100 条时 per_day 429 强制走 3 轮跨分片冷却复验（65s→120s→180s），严禁 1 击即停', () => {
    expect(getDaily429CooldownSchedule(83)).toEqual([65, 120, 180]);
    expect(getDaily429CooldownSchedule(96)).toEqual([65, 120, 180]);
    expect(getDaily429CooldownSchedule(100)).toEqual([65, 120]);
  });

  it('精准按太平洋自然日（16:00 UTC+8 切换）统计本周期实录条数', () => {
    // 2026-12-05T15:00:00+08:00 == 2026-12-04 23:00 PST (属于 2026-12-04 太平洋日)
    const beforeReset = Date.parse('2026-12-05T15:00:00+08:00');
    // 2026-12-05T16:01:00+08:00 == 2026-12-05 00:01 PST (属于 2026-12-05 太平洋日)
    const afterReset = Date.parse('2026-12-05T16:01:00+08:00');

    expect(getPacificDayKey(beforeReset)).toBe('2026-12-04');
    expect(getPacificDayKey(afterReset)).toBe('2026-12-05');

    const progress = {
      completed: {
        a: { recordedAt: '2026-12-04T16:05:00+08:00' }, // PST 12-04 00:05
        b: { recordedAt: '2026-12-05T04:50:00+08:00' }, // PST 12-04 12:50
        c: { recordedAt: '2026-12-05T15:04:00+08:00' }, // PST 12-04 23:04
        d: { recordedAt: '2026-12-04T15:59:00+08:00' }, // PST 12-03 23:59 (前一日)
      },
    };
    expect(countRecordedInCurrentPacificDay(progress, beforeReset)).toBe(3);
    expect(countRecordedInCurrentPacificDay(progress, afterReset)).toBe(0);
  });

  it('全 32 卷 1719/1719（主干 1599 + 逻辑补录 120）3.1 Flash TTS 满编落盘、零漂移、每条 > 5KB 且 staticVoiceMap 零假路径', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
      readFileSync: (p: URL, enc: 'utf8') => string;
    };

    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const orderedCases = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    expect(orderedCases.length).toBe(32);

    const mainJobs = orderedCases.flatMap((c) => buildJobsForCase(c, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP));
    const supplementJobs = buildLogicSupplementJobs(orderedCases, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    const allJobs = [...mainJobs, ...supplementJobs];

    expect(mainJobs.length).toBe(1599);
    expect(supplementJobs.length).toBe(120);
    expect(allJobs.length).toBe(1719);

    const progressUrl = new URL('../scripts/.remake_31flash_progress.json', import.meta.url);
    const progress = JSON.parse(fsMod.readFileSync(progressUrl, 'utf8')) as {
      completed: Record<string, { textHash: string; model: string }>;
    };

    for (const job of allJobs) {
      const rec = progress.completed[job.relUrl];
      expect(rec, `missing progress entry: ${job.relUrl}`).toBeDefined();
      expect(rec.model, `model drift: ${job.relUrl}`).toBe(LOCKED_MODEL);
      expect(rec.textHash, `textHash drift: ${job.relUrl}`).toBe(job.textHash);

      const mp3Url = new URL(`../public${job.relUrl}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing physical mp3: ${job.relUrl}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `mp3 <= 5KB: ${job.relUrl}`).toBeGreaterThan(5120);

      for (const vk of job.voiceKeys ?? []) {
        expect(STATIC_VOICE_MAP[vk], `missing STATIC_VOICE_MAP key: ${vk}`).toBe(job.relUrl);
      }
      for (const ck of job.cutsceneKeys ?? []) {
        expect(STATIC_CUTSCENE_VOICE_MAP[ck], `missing STATIC_CUTSCENE_VOICE_MAP key: ${ck}`).toBe(job.relUrl);
      }
    }

    const mappedUrls = new Set([...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)]);
    expect(mappedUrls.size).toBe(1719);
    for (const relUrl of mappedUrls) {
      const mp3Url = new URL(`../public${relUrl}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom staticVoiceMap path: ${relUrl}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `staticVoiceMap mp3 <= 5KB: ${relUrl}`).toBeGreaterThan(5120);
    }
  });
});
