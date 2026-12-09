import { describe, it, expect } from 'vitest';
import { CHENGYIBO_CASE, PLAYABLE_CASES } from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  buildShareText,
  createInitialGameState,
  factStatus,
  isBluffBlocked,
  previewClash,
  resolveVerdict,
} from '../src/engine/gameReducer';
import type { GameState } from '../src/engine/types';
import { extractSpokenText, voiceEngine } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import { buildAssetPoolFromCases } from '../server/assetPoolCore.mjs';
import { validateCaseGraph } from '../server/caseValidator.mjs';

const start10 = (): GameState => ({ ...createInitialGameState(CHENGYIBO_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('卷宗拾《诚意伯毒药案》黄金标准全量验收', () => {
  it('通过 validateCaseGraph 图校验（零死局、零环路、最短破案步数 ≤ 6）且基本配置符合规范', () => {
    expect(CHENGYIBO_CASE.id).toBe('chengyibo-poison');
    expect(CHENGYIBO_CASE.orderLabel).toBe('卷宗拾');
    expect(CHENGYIBO_CASE.title).toBe('诚意伯毒药案');
    expect(CHENGYIBO_CASE.weatherTheme).toBe('rain');
    expect(CHENGYIBO_CASE.bgmTheme).toBe('jinling-rain');
    expect(CHENGYIBO_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    expect(CHENGYIBO_CASE.contradictions).toHaveLength(9);
    expect(CHENGYIBO_CASE.facts).toHaveLength(4);
    expect(CHENGYIBO_CASE.npcs).toHaveLength(3);
    expect(CHENGYIBO_CASE.relatedFigures).toHaveLength(4);

    // 密档不得白送真相，且必须在矛盾规则中被使用
    for (const npc of CHENGYIBO_CASE.npcs) {
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.confessFacts).toHaveLength(1);
    }
    const secretSlips = CHENGYIBO_CASE.slips.filter((s) => s.locked);
    expect(secretSlips).toHaveLength(1);
    expect(CHENGYIBO_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(CHENGYIBO_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('单局内可 100% 触发全部 3 条假改口（陈宁 2 + 涂节 1），原地重复触发 bluff_hold 防刷分，回头 0 烛击穿并余烛 ≥ 3 拿 4/4 真结局', () => {
    const bluffRules = CHENGYIBO_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'chenning:c10-chen-danyang',
      'chenning:c10-chen-memorial',
      'tujie:c10-tu-memorial',
    ]);
    // 预留未来 1 音 2 用一致性校验：假改口卡面与过场提取对白完全一致
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    let s = start10();
    // 1. 假改口 #1：涂节 t3 × 起居注残抄（guard 60->50, crack 20->35）
    expect(previewClash(s, 'c10_slip_t3', 'c10_ev_memorial').outcome).toBe('bluff');
    s = clash(s, 'c10_slip_t3', 'c10_ev_memorial');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.cutscene?.headline).toBe('涂节改口辩解');
    expect(s.cutscene?.bluffHint).toBeUndefined(); // 不剧透数值门槛
    expect(s.cutscene?.newFacts).toHaveLength(0);
    expect(s.slips.find((x) => x.id === 'c10_slip_t3')?.bluffed).toBe(true);

    // 原地再点同一对牌 -> bluff_hold 防原地刷分
    expect(previewClash(s, 'c10_slip_t3', 'c10_ev_memorial').outcome).toBe('bluff_hold');
    const crackBeforeHold = s.npcs.find((n) => n.id === 'tujie')!.crack;
    s = clash(s, 'c10_slip_t3', 'c10_ev_memorial');
    expect(s.cutscene?.outcome).toBe('bluff_hold');
    expect(s.npcs.find((n) => n.id === 'tujie')!.crack).toBe(crackBeforeHold);

    // 重新开一局干净跑完 3 假改口全触发 -> 回头 0 烛免费击穿 -> 4/4 通关
    s = start10();
    s = clash(s, 'c10_slip_t3', 'c10_ev_memorial'); // 涂节假改口 #1 (9 烛)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'c10_slip_c1', 'c10_ev_danyang'); // 陈宁假改口 #2 (8 烛)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'c10_slip_c3', 'c10_ev_memorial'); // 陈宁假改口 #3 (7 烛，硬逼破门槛 guard 40 <= 45, crack 45 >= 40)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['c10-tu-memorial', 'c10-chen-danyang', 'c10-chen-memorial']);
    expect(s.candles).toBe(7);

    // 回头免费击穿陈宁 c1 -> 0 烛，反咬涂节口风 50->20 解锁涂节密档（不白送 f4）
    const ruleC1 = CHENGYIBO_CASE.contradictions.find((r) => r.id === 'c10-chen-danyang')!;
    expect(isBluffBlocked(ruleC1, s.npcs.find((n) => n.id === 'chenning')!, CHENGYIBO_CASE.difficultyTier)).toBe(false);
    s = clash(s, 'c10_slip_c1', 'c10_ev_danyang');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'tujie')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'c10_f1')).toBe('proven');
    expect(factStatus(s, 'c10_f4')).toBe('open');

    // 回头免费击穿陈宁 c3 -> 0 烛，解锁 f3 与 f2_scapegoat
    s = clash(s, 'c10_slip_c3', 'c10_ev_memorial');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'c10_f3')).toBe('proven');

    // 回头免费击穿涂节 t3 -> 0 烛，涂节卡片翻为 v3
    s = clash(s, 'c10_slip_t3', 'c10_ev_memorial');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.slips.find((x) => x.id === 'c10_slip_t3')!.version).toBe(3);

    // 亲审涂节密档 -> 耗 1 烛（余 6 烛），涂节招供解锁 f4
    s = clash(s, 'c10_slip_t1', 'c10_slip_t4_secret');
    expect(s.npcs.find((n) => n.id === 'tujie')!.confessed).toBe(true);
    expect(factStatus(s, 'c10_f4')).toBe('proven');

    // 审周太医 -> 耗 1 烛（余 5 烛），解锁 f2
    s = clash(s, 'c10_slip_z2', 'c10_ev_rx');
    expect(factStatus(s, 'c10_f2')).toBe('proven');
    expect(s.candles).toBe(5);
    expect(s.candles).toBeGreaterThanOrEqual(3);

    const end = resolveVerdict(s, {
      c10_f1: 'c10_f1_truth',
      c10_f2: 'c10_f2_truth',
      c10_f3: 'c10_f3_truth',
      c10_f4: 'c10_f4_truth',
    });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.truthCount).toBe(4);
  });

  it('严格收紧三人防线：跳过周太医、陈宁或涂节任意一人，均无法集齐 4/4 真相', () => {
    // 场景 A：审遍周太医与陈宁，0 次审问涂节 -> c10_f4 永远无法查实
    let skipTu = start10();
    skipTu = clash(skipTu, 'c10_slip_z2', 'c10_ev_rx');
    skipTu = clash(skipTu, 'c10_slip_z1', 'c10_ev_danyang');
    skipTu = clash(skipTu, 'c10_slip_z3', 'c10_ev_memorial'); // 周太医招供
    skipTu = clash(skipTu, 'c10_slip_c1', 'c10_ev_danyang'); // 反咬逼出涂节密档
    skipTu = clash(skipTu, 'c10_slip_c3', 'c10_ev_memorial');
    skipTu = clash(skipTu, 'c10_slip_c2', 'c10_slip_z2'); // 陈宁招供
    expect(skipTu.npcs.find((n) => n.id === 'zhouyi')!.confessed).toBe(true);
    expect(skipTu.npcs.find((n) => n.id === 'chenning')!.confessed).toBe(true);
    expect(skipTu.npcs.find((n) => n.id === 'tujie')!.secretUnlocked).toBe(true);
    expect(factStatus(skipTu, 'c10_f4')).toBe('open');

    // 场景 B：审遍陈宁与涂节，0 次审问周太医 -> c10_f2 永远无法查实（最多有替罪羊说法 claims）
    let skipZhou = start10();
    skipZhou = clash(skipZhou, 'c10_slip_c1', 'c10_ev_danyang'); // bluff
    skipZhou = clash(skipZhou, 'c10_slip_c3', 'c10_ev_memorial'); // bluff -> 破门槛
    skipZhou = clash(skipZhou, 'c10_slip_c1', 'c10_ev_danyang'); // hit -> 解涂节密档
    skipZhou = clash(skipZhou, 'c10_slip_c3', 'c10_ev_memorial'); // hit -> 陈宁招供
    skipZhou = clash(skipZhou, 'c10_slip_t1', 'c10_slip_t4_secret'); // hit
    skipZhou = clash(skipZhou, 'c10_slip_t2', 'c10_ev_rx'); // hit
    skipZhou = clash(skipZhou, 'c10_slip_t3', 'c10_ev_memorial'); // hit -> 涂节招供
    expect(skipZhou.npcs.find((n) => n.id === 'chenning')!.confessed).toBe(true);
    expect(skipZhou.npcs.find((n) => n.id === 'tujie')!.confessed).toBe(true);
    expect(factStatus(skipZhou, 'c10_f2')).not.toBe('proven');
    expect(skipZhou.unlockedVersionIds).not.toContain('c10_f2_truth');

    // 场景 C：审遍周太医与涂节，0 次审问陈宁 -> c10_f1 永远无法查实，且涂节密档无法解锁
    let skipChen = start10();
    skipChen = clash(skipChen, 'c10_slip_z2', 'c10_ev_rx');
    skipChen = clash(skipChen, 'c10_slip_z1', 'c10_ev_danyang');
    skipChen = clash(skipChen, 'c10_slip_z3', 'c10_ev_memorial'); // 周太医招供
    skipChen = clash(skipChen, 'c10_slip_t2', 'c10_ev_rx'); // 涂节 hit
    skipChen = clash(skipChen, 'c10_slip_t3', 'c10_ev_memorial'); // 涂节 hit -> 招供
    expect(skipChen.npcs.find((n) => n.id === 'tujie')!.secretUnlocked).toBe(false);
    expect(factStatus(skipChen, 'c10_f1')).toBe('open');
  });

  it('全部 9 条规则可完整触发获「甲上 · 纤毫毕现」，且 5 种结局（真相/曲笔/替罪/封存/残卷）100% 真实可达', () => {
    // 连环前置校验：未先击穿 c10-zhou-rx 前，c10_slip_c2 × c10_slip_z2 应判 miss
    expect(clash(start10(), 'c10_slip_c2', 'c10_slip_z2').cutscene?.outcome).toBe('miss');

    let s = start10();
    const allNine: [string, string][] = [
      ['c10_slip_z2', 'c10_ev_rx'],
      ['c10_slip_c1', 'c10_ev_danyang'],
      ['c10_slip_c3', 'c10_ev_memorial'],
      ['c10_slip_c2', 'c10_slip_z2'],
      ['c10_slip_t3', 'c10_ev_memorial'],
      ['c10_slip_t1', 'c10_slip_t4_secret'],
      ['c10_slip_t2', 'c10_ev_rx'],
      ['c10_slip_z1', 'c10_ev_danyang'],
      ['c10_slip_z3', 'c10_ev_memorial'],
    ];
    for (const [a, b] of allNine) {
      s = clash(s, a, b);
      expect(s.cutscene?.outcome).toBe('hit');
    }
    expect(s.usedRuleIds).toHaveLength(9);
    expect(s.npcs.every((n) => n.confessed)).toBe(true);
    expect(s.unlockedVersionIds).toContain('c10_f2_scapegoat');

    // 1. truth（甲上 · 纤毫毕现）
    const truth = resolveVerdict(s, {
      c10_f1: 'c10_f1_truth',
      c10_f2: 'c10_f2_truth',
      c10_f3: 'c10_f3_truth',
      c10_f4: 'c10_f4_truth',
    });
    expect(truth.ending?.id).toBe('truth');
    expect(truth.ending?.grade).toBe('甲上 · 纤毫毕现');
    expect(truth.ending?.coveragePct).toBe(100);
    const share = buildShareText(truth);
    expect(share).toContain('卷宗拾《诚意伯毒药案》');
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');

    // 2. curved（明知真相却选官方体面口径）
    const curved = resolveVerdict(s, {
      c10_f1: 'c10_f1_official',
      c10_f2: 'c10_f2_official',
      c10_f3: 'c10_f3_official',
      c10_f4: 'c10_f4_official',
    });
    expect(curved.ending?.id).toBe('curved');

    // 3. scapegoat（真实对局已解锁 c10_f2_scapegoat）
    const scapegoat = resolveVerdict(s, {
      c10_f1: 'c10_f1_truth',
      c10_f2: 'c10_f2_scapegoat',
      c10_f3: 'doubt',
      c10_f4: 'doubt',
    });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    // 4. sealed（0 查证全官方与全存疑均判 sealed）
    const sealedOfficial = resolveVerdict(start10(), {
      c10_f1: 'c10_f1_official',
      c10_f2: 'c10_f2_official',
      c10_f3: 'c10_f3_official',
      c10_f4: 'c10_f4_official',
    });
    expect(sealedOfficial.ending?.id).toBe('sealed');

    const sealedDoubt = resolveVerdict(start10(), {
      c10_f1: 'doubt',
      c10_f2: 'doubt',
      c10_f3: 'doubt',
      c10_f4: 'doubt',
    });
    expect(sealedDoubt.ending?.id).toBe('sealed');

    // 5. partial（部分真相）
    const partial = resolveVerdict(s, {
      c10_f1: 'c10_f1_truth',
      c10_f2: 'c10_f2_truth',
      c10_f3: 'doubt',
      c10_f4: 'doubt',
    });
    expect(partial.ending?.id).toBe('partial');
  });

  it('32 张 c10_ 美术图、专属 BGM 与 50 条 3.1 Flash TTS 物理语音全部存在且非空', async () => {
    const fsMod = 'node:fs';
    const pathMod = 'node:path';
    const urlMod = 'node:url';
    const fs = (await import(/* @vite-ignore */ fsMod)) as {
      existsSync: (p: string) => boolean;
      statSync: (p: string) => { size: number };
    };
    const path = (await import(/* @vite-ignore */ pathMod)) as {
      dirname: (p: string) => string;
      resolve: (...p: string[]) => string;
      join: (...p: string[]) => string;
    };
    const { fileURLToPath } = (await import(/* @vite-ignore */ urlMod)) as {
      fileURLToPath: (u: string) => string;
    };
    const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

    const artKeys = new Set<string>([
      CHENGYIBO_CASE.backdropKey || 'c10_cover',
      ...CHENGYIBO_CASE.openingShots.map((x) => x.artKey),
      ...CHENGYIBO_CASE.timeSlots.map((x) => x.artKey),
      ...CHENGYIBO_CASE.evidences.map((x) => x.artKey),
      ...(CHENGYIBO_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(CHENGYIBO_CASE.endings).map((x) => x.artKey),
      ...CHENGYIBO_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^c10_/);
      const filePath = path.join(rootDir, 'public', 'art', `${key}.jpg`);
      expect(fs.existsSync(filePath), `missing art file: ${filePath}`).toBe(true);
      expect(fs.statSync(filePath).size, `art file too small: ${filePath}`).toBeGreaterThan(5000);
    }

    const bgmPath = path.join(rootDir, 'public', 'audio', 'bgm', 'bgm_chengyibo.mp3');
    expect(fs.existsSync(bgmPath), `missing BGM file: ${bgmPath}`).toBe(true);
    expect(fs.statSync(bgmPath).size, 'BGM file too small').toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（>=50 条、每条 > 5KB），杜绝假路径
    expect(voiceEngine.resolveStaticUrl({ npcId: 'zhouyi', text: CHENGYIBO_CASE.slips[1].originalText })).toMatch(
      /^\/audio\/voice\/c10_.*\.mp3$/
    );
    expect(
      voiceEngine.resolveStaticUrl({ npcId: 'chenning', text: '', cutsceneKey: 'chengyibo-poison:rule:c10-chen-danyang' })
    ).toBe('/audio/voice/c10_cut_c10_chen_danyang.mp3');
    const c10Voices = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter((u) => u.includes('/c10_'))
    );
    expect(c10Voices.size).toBeGreaterThanOrEqual(50);
    for (const url of c10Voices) {
      const mp3Path = path.join(rootDir, 'public', url.replace(/^\//, ''));
      expect(fs.existsSync(mp3Path), `phantom c10 voice url: ${url}`).toBe(true);
      expect(fs.statSync(mp3Path).size, `c10 voice too small: ${url}`).toBeGreaterThan(5000);
    }
  });
});
