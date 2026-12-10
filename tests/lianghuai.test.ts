import { describe, it, expect } from 'vitest';
import { LIANGHUAI_CASE, PLAYABLE_CASES } from '../src/cases';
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
import { voiceEngine, extractSpokenText } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import { buildAssetPoolFromCases } from '../server/assetPoolCore.mjs';
import { getPublicAssetSize } from '../server/serverAssetPool.mjs';
import { validateCaseGraph } from '../server/caseValidator.mjs';

const start8 = (): GameState => ({ ...createInitialGameState(LIANGHUAI_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('卷宗捌《两淮盐引泄密案》黄金标准全量校验', () => {
  it('通过 validateCaseGraph 防死局图校验、史料 ≥4 部、盛夏天气与专属 BGM 配置完整', () => {
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(LIANGHUAI_CASE, { assetPool: pool });
    expect(res.valid, `校验报错：${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.starterPairHits).toBe(true);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);

    expect(LIANGHUAI_CASE.id).toBe('lianghuai-salt');
    expect(LIANGHUAI_CASE.orderLabel).toBe('卷宗捌');
    expect(LIANGHUAI_CASE.title).toBe('两淮盐引泄密案');
    expect(LIANGHUAI_CASE.weatherTheme).toBe('heat-dust');
    expect(LIANGHUAI_CASE.bgmTheme).toBe('lianghuai-salt');
    expect(LIANGHUAI_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const books = LIANGHUAI_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(books).toContain('清高宗实录');
    expect(books).toContain('清史稿');
    expect(books).toContain('啸亭杂录');
    expect(books).toContain('清代档案史料丛编');

    // 密档不白送真相且非孤儿
    for (const npc of LIANGHUAI_CASE.npcs) {
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.confessFacts.length).toBe(1);
    }
    const secretSlip = LIANGHUAI_CASE.slips.find((s) => s.locked)!;
    expect(secretSlip.id).toBe('c8_slip_l4_secret');
    expect(LIANGHUAI_CASE.contradictions.filter((r) => r.pair.includes(secretSlip.id)).length).toBeGreaterThanOrEqual(1);
  });

  it('路线 B 假改口（高恒 2 + 卢见曾 1）：微线索不剧透、防原地刷分，且单局 100% 触发全部 3 条假改口后仍可免费击穿拿 4/4 真结局', () => {
    const bluffRules = LIANGHUAI_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'gaoheng:c8-gao-bribe',
      'gaoheng:c8-gao-teasalt',
      'lujianzeng:c8-lu-teasalt',
    ]);
    for (const r of bluffRules) {
      const b = r.bluff!;
      // 预留后续 3.1 Flash TTS 1 音 2 用一致性
      expect(extractSpokenText(b.newText).slice(0, 220)).toBe(extractSpokenText(b.fallbackDialogue).slice(0, 220));
    }

    let s = start8();
    // 1. 假改口 #1：卢见曾 l3 × 茶盐空信封（guard 60->50, crack 20->35）
    expect(previewClash(s, 'c8_slip_l3', 'c8_ev_teasalt').outcome).toBe('bluff');
    s = clash(s, 'c8_slip_l3', 'c8_ev_teasalt');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.cutscene?.headline).toBe('卢见曾改口辩解');
    expect(s.cutscene?.bluffHint).toBeUndefined();
    expect(s.cutscene?.newFacts).toHaveLength(0);
    expect(s.slips.find((x) => x.id === 'c8_slip_l3')?.bluffed).toBe(true);

    // 原地再点同一对牌触发 bluff_hold，不刷破绽
    expect(previewClash(s, 'c8_slip_l3', 'c8_ev_teasalt').outcome).toBe('bluff_hold');
    const held = clash(s, 'c8_slip_l3', 'c8_ev_teasalt');
    expect(held.cutscene?.outcome).toBe('bluff_hold');
    expect(held.npcs.find((n) => n.id === 'lujianzeng')!.crack).toBe(35);

    // 2. 假改口 #2：高恒 g2 × 银号密票（guard 60->50, crack 15->30）
    s = clash(s, 'c8_slip_g2', 'c8_ev_bribe');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.cutscene?.headline).toBe('高恒改口辩解');

    // 3. 假改口 #3：高恒 g4 × 茶盐空信封（guard 50->40 <=45, crack 30->45 >=40，硬逼破门槛！）
    s = clash(s, 'c8_slip_g4', 'c8_ev_teasalt');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['c8-lu-teasalt', 'c8-gao-bribe', 'c8-gao-teasalt']);
    expect(s.candles).toBe(7);

    // 4. 回头免费击穿高恒 g2（0 烛火），解锁 f2 并反咬卢见曾交出密档（guard 50->20 <=40）
    const ruleG2 = LIANGHUAI_CASE.contradictions.find((r) => r.id === 'c8-gao-bribe')!;
    expect(isBluffBlocked(ruleG2, s.npcs.find((n) => n.id === 'gaoheng')!, LIANGHUAI_CASE.difficultyTier)).toBe(false);
    s = clash(s, 'c8_slip_g2', 'c8_ev_bribe');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'lujianzeng')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'c8_f2')).toBe('proven');
    expect(factStatus(s, 'c8_f4')).toBe('open'); // 交密档不白送 f4

    // 5. 回头免费击穿卢见曾 l3（0 烛火），解锁 f3 并因破绽冲破 75 崩溃招供解锁 f4
    s = clash(s, 'c8_slip_l3', 'c8_ev_teasalt');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'c8_f3')).toBe('proven');
    expect(s.npcs.find((n) => n.id === 'lujianzeng')!.confessed).toBe(true);
    expect(factStatus(s, 'c8_f4')).toBe('proven');

    // 6. 回头免费击穿高恒 g4（0 烛火），解锁替罪羊版本并使高恒招供
    s = clash(s, 'c8_slip_g4', 'c8_ev_teasalt');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.unlockedVersionIds).toContain('c8_f3_scapegoat');

    // 7. 审普福 p1 × 提引朱签总簿 -> 解锁 f1（余 6 烛 >= 3）
    s = clash(s, 'c8_slip_p1', 'c8_ev_ledger');
    expect(factStatus(s, 'c8_f1')).toBe('proven');
    expect(s.candles).toBe(6);

    const end = resolveVerdict(s, {
      c8_f1: 'c8_f1_truth',
      c8_f2: 'c8_f2_truth',
      c8_f3: 'c8_f3_truth',
      c8_f4: 'c8_f4_truth',
    });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.truthCount).toBe(4);
    expect(end.ending?.grade).toBe('甲中 · 实录得要');
  });

  it('严格三人防线独立性：跳过普福、高恒或卢见曾任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过普福（只审高恒与卢见曾）-> c8_f1 永远无法查实
    let skipPu = start8();
    skipPu = clash(skipPu, 'c8_slip_g2', 'c8_ev_bribe'); // bluff
    skipPu = clash(skipPu, 'c8_slip_g4', 'c8_ev_teasalt'); // bluff
    skipPu = clash(skipPu, 'c8_slip_g2', 'c8_ev_bribe'); // hit -> 解锁卢见曾密档
    skipPu = clash(skipPu, 'c8_slip_g4', 'c8_ev_teasalt'); // hit -> 高恒招供
    skipPu = clash(skipPu, 'c8_slip_l3', 'c8_ev_teasalt'); // hit -> f3
    skipPu = clash(skipPu, 'c8_slip_l2', 'c8_slip_l4_secret'); // hit -> 卢见曾招供 f4
    expect(skipPu.npcs.find((n) => n.id === 'gaoheng')!.confessed).toBe(true);
    expect(skipPu.npcs.find((n) => n.id === 'lujianzeng')!.confessed).toBe(true);
    expect(factStatus(skipPu, 'c8_f1')).toBe('open');

    // 场景 B：跳过高恒（只审普福与卢见曾）-> c8_f2 与 c8_f4 均无法查实，且卢见曾密档无法解锁
    let skipGao = start8();
    skipGao = clash(skipGao, 'c8_slip_p1', 'c8_ev_ledger');
    skipGao = clash(skipGao, 'c8_slip_p2', 'c8_ev_bribe');
    skipGao = clash(skipGao, 'c8_slip_l3', 'c8_ev_teasalt'); // 卢见曾口风未破，仅触发 bluff
    expect(skipGao.npcs.find((n) => n.id === 'lujianzeng')!.secretUnlocked).toBe(false);
    expect(factStatus(skipGao, 'c8_f2')).toBe('open');
    expect(factStatus(skipGao, 'c8_f3')).toBe('open');
    expect(factStatus(skipGao, 'c8_f4')).toBe('open');

    // 场景 C：跳过卢见曾（只审普福与高恒）-> 逼出密档也不白送真相，c8_f3 与 c8_f4 均无法查实
    let skipLu = start8();
    skipLu = clash(skipLu, 'c8_slip_p1', 'c8_ev_ledger');
    skipLu = clash(skipLu, 'c8_slip_p2', 'c8_ev_bribe');
    skipLu = clash(skipLu, 'c8_slip_g2', 'c8_ev_bribe'); // 逼出卢见曾密档
    skipLu = clash(skipLu, 'c8_slip_g4', 'c8_ev_teasalt'); // 高恒招供，仅给替罪羊
    skipLu = clash(skipLu, 'c8_slip_g1', 'c8_slip_p1');
    skipLu = clash(skipLu, 'c8_slip_g3', 'c8_slip_l4_secret');
    skipLu = clash(skipLu, 'c8_slip_p4', 'c8_slip_l4_secret'); // 普福招供
    expect(skipLu.npcs.find((n) => n.id === 'pufu')!.confessed).toBe(true);
    expect(skipLu.npcs.find((n) => n.id === 'gaoheng')!.confessed).toBe(true);
    expect(skipLu.npcs.find((n) => n.id === 'lujianzeng')!.secretUnlocked).toBe(true);
    expect(factStatus(skipLu, 'c8_f3')).not.toBe('proven');
    expect(factStatus(skipLu, 'c8_f4')).toBe('open');
  });

  it('全部 9 条规则可按最优顺位 100% 击穿获「甲上 · 纤毫毕现」，且 5 种结局真实可达、分享卡零剧透', () => {
    // 连锁前置防提前触发
    const blocked = clash(start8(), 'c8_slip_g1', 'c8_slip_p1');
    expect(blocked.cutscene?.outcome).toBe('miss');

    // 第二通道验证：先压高恒再打 c8-gao-teasalt 同样可独立解锁卢见曾密档
    let alt = start8();
    alt = clash(alt, 'c8_slip_p2', 'c8_ev_bribe');
    alt = clash(alt, 'c8_slip_g4', 'c8_ev_teasalt');
    expect(alt.npcs.find((n) => n.id === 'lujianzeng')!.secretUnlocked).toBe(true);

    // 9 步清全图
    let s = start8();
    const all9: [string, string, string][] = [
      ['c8_slip_p1', 'c8_ev_ledger', 'c8-pu-ledger'],
      ['c8_slip_p2', 'c8_ev_bribe', 'c8-pu-bribe'],
      ['c8_slip_g2', 'c8_ev_bribe', 'c8-gao-bribe'],
      ['c8_slip_g4', 'c8_ev_teasalt', 'c8-gao-teasalt'],
      ['c8_slip_g1', 'c8_slip_p1', 'c8-gao-ledger'],
      ['c8_slip_g3', 'c8_slip_l4_secret', 'c8-gao-g3-secret'],
      ['c8_slip_l3', 'c8_ev_teasalt', 'c8-lu-teasalt'],
      ['c8_slip_l2', 'c8_slip_l4_secret', 'c8-lu-l2-secret'],
      ['c8_slip_p4', 'c8_slip_l4_secret', 'c8-pu-p4-secret'],
    ];
    for (const [a, b, ruleId] of all9) {
      s = clash(s, a, b);
      expect(s.cutscene?.outcome, `rule ${ruleId} must hit`).toBe('hit');
      expect(s.usedRuleIds).toContain(ruleId);
    }
    expect(s.usedRuleIds).toHaveLength(9);
    expect(s.candles).toBe(1);
    expect(s.npcs.every((n) => n.confessed)).toBe(true);

    // 结局 1：truth（甲上 · 纤毫毕现）
    const truth = resolveVerdict(s, {
      c8_f1: 'c8_f1_truth',
      c8_f2: 'c8_f2_truth',
      c8_f3: 'c8_f3_truth',
      c8_f4: 'c8_f4_truth',
    });
    expect(truth.ending?.id).toBe('truth');
    expect(truth.ending?.grade).toBe('甲上 · 纤毫毕现');
    expect(truth.ending?.coveragePct).toBe(100);
    const share = buildShareText(truth);
    expect(share).toContain('卷宗捌《两淮盐引泄密案》');
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
    expect(share).not.toContain('纪昀');
    expect(share).not.toContain('高恒');

    // 结局 2：scapegoat（孤臣代过）
    const scapegoat = resolveVerdict(s, {
      c8_f1: 'c8_f1_truth',
      c8_f2: 'c8_f2_truth',
      c8_f3: 'c8_f3_scapegoat',
      c8_f4: 'doubt',
    });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    // 结局 3：curved（曲笔定本）
    const curved = resolveVerdict(s, {
      c8_f1: 'c8_f1_official',
      c8_f2: 'c8_f2_official',
      c8_f3: 'c8_f3_official',
      c8_f4: 'c8_f4_official',
    });
    expect(curved.ending?.id).toBe('curved');

    // 结局 4：sealed（0 查证全官方与全存疑均判 sealed）
    const sealedOfficial = resolveVerdict(start8(), {
      c8_f1: 'c8_f1_official',
      c8_f2: 'c8_f2_official',
      c8_f3: 'c8_f3_official',
      c8_f4: 'c8_f4_official',
    });
    expect(sealedOfficial.ending?.id).toBe('sealed');
    const sealedDoubt = resolveVerdict(start8(), {
      c8_f1: 'doubt',
      c8_f2: 'doubt',
      c8_f3: 'doubt',
      c8_f4: 'doubt',
    });
    expect(sealedDoubt.ending?.id).toBe('sealed');

    // 结局 5：partial（残卷存真）
    const partial = resolveVerdict(s, {
      c8_f1: 'c8_f1_truth',
      c8_f2: 'c8_f2_truth',
      c8_f3: 'doubt',
      c8_f4: 'doubt',
    });
    expect(partial.ending?.id).toBe('partial');
  });

  it('32 张 c8_ 美术、专属 BGM 与已录制 3.1 Flash TTS 物理语音全部落盘无假路径', () => {
    const artKeys = new Set<string>([
      LIANGHUAI_CASE.backdropKey || 'c8_cover',
      ...LIANGHUAI_CASE.openingShots.map((x) => x.artKey),
      ...LIANGHUAI_CASE.timeSlots.map((x) => x.artKey),
      ...LIANGHUAI_CASE.evidences.map((x) => x.artKey),
      ...(LIANGHUAI_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(LIANGHUAI_CASE.endings).map((x) => x.artKey),
      ...LIANGHUAI_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);

    for (const key of artKeys) {
      expect(key).toMatch(/^c8_/);
      const size = getPublicAssetSize(`art/${key}.jpg`);
      expect(size, `missing or too small art file art/${key}.jpg`).toBeGreaterThan(5000);
    }

    const bgmSize = getPublicAssetSize('audio/bgm/bgm_lianghuai.mp3');
    expect(bgmSize, 'missing or too small BGM file audio/bgm/bgm_lianghuai.mp3').toBeGreaterThan(200_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（当前 >=46 条、每条 > 5KB），杜绝假路径
    for (const s of LIANGHUAI_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing lianghuai slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/c8_.*\.mp3$/);
      expect(getPublicAssetSize(url!.replace(/^\//, ''))).toBeGreaterThan(5000);
    }
    for (const r of LIANGHUAI_CASE.contradictions) {
      const revUrl = voiceEngine.resolveStaticUrl({ npcId: r.speakerNpcId, text: r.newText });
      expect(revUrl, `missing lianghuai rev voice: ${r.id}`).toMatch(/^\/audio\/voice\/c8_.*\.mp3$/);
      expect(getPublicAssetSize(revUrl!.replace(/^\//, ''))).toBeGreaterThan(5000);
      const cutUrl = voiceEngine.resolveStaticUrl({ npcId: r.speakerNpcId, text: '', cutsceneKey: `lianghuai-salt:rule:${r.id}` });
      expect(cutUrl, `missing lianghuai cut voice: ${r.id}`).toMatch(/^\/audio\/voice\/c8_.*\.mp3$/);
      expect(getPublicAssetSize(cutUrl!.replace(/^\//, ''))).toBeGreaterThan(5000);
    }
    expect(voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: '', cutsceneKey: 'lianghuai-salt:opening:0' })).toBe(
      '/audio/voice/c8_nar_open_0.mp3'
    );
    expect(voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: '', cutsceneKey: 'lianghuai-salt:ending:truth' })).toBe(
      '/audio/voice/c8_nar_end_truth.mp3'
    );
    const c8Voices = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter((u) => u.includes('/c8_'))
    );
    expect(c8Voices.size).toBeGreaterThanOrEqual(50);
    for (const url of c8Voices) {
      expect(getPublicAssetSize(url.replace(/^\//, '')), `phantom c8 voice: ${url}`).toBeGreaterThan(5000);
    }
  });
});
