import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, PLAYABLE_CASES, ZHUYING_CASE } from '../src/cases';
import { buildCrosstalk } from '../src/engine/crosstalk';
import { createInitialGameState } from '../src/engine/gameReducer';
import {
  applyReverseTurn,
  buildReverseChallenges,
  createReverseState,
  evaluateReverseTurnLocal,
} from '../src/engine/reverseMode';
import {
  computeDailyStreak,
  evaluateDailyBonus,
  getDailyChallenge,
  type DailyChallengeStore,
} from '../src/services/dailyChallenge';

describe('创新玩法①：执词乱史 · 逆向扮演任意 NPC 搅局 AI 主审官（零增音）', () => {
  it('全部 10 卷正卷的每一位 NPC 均可生成 4 轮真实矛盾质询且复用原卷证词/物证', () => {
    for (const card of ALL_CASE_CATALOG) {
      const def = PLAYABLE_CASES[card.id];
      for (const npc of def.npcs) {
        const challenges = buildReverseChallenges(def, npc.id);
        expect(challenges, `${card.id}/${npc.id} should have 4 rounds`).toHaveLength(4);
        for (const ch of challenges) {
          expect(ch.interrogatorPrompt.length).toBeGreaterThan(12);
          expect(ch.evidenceVoiceText.length).toBeGreaterThan(4);
          expect(ch.quickReplies).toHaveLength(3);
        }
      }
    }
  });

  it('巧舌辩解可顺利撑过 4 轮触发瞒天过海或借刀脱身结局；连续敷衍会怀疑爆表触发当堂伏诛', () => {
    // 路线 A：高质量辩解撑满 4 轮
    let good = createReverseState(ZHUYING_CASE, 'jia');
    for (let i = 0; i < 4; i++) {
      const ch = good.challenges[good.roundIndex];
      const text = `${ch.quickReplies[1].text} ${ch.keywords.slice(0, 3).join('，')}。`;
      const res = evaluateReverseTurnLocal(good, 'excuse', text, 'wang');
      good = applyReverseTurn(good, { tactic: 'excuse', playerDefense: text, targetNpcId: 'wang', result: res });
    }
    expect(good.ending).not.toBeNull();
    expect(['escaped', 'framed']).toContain(good.ending!.id);

    // 路线 B：极短敷衍 + 重复口供触发怀疑 100 当堂伏诛
    let bad = createReverseState(ZHUYING_CASE, 'jia');
    for (let i = 0; i < 4 && !bad.ending; i++) {
      const res = evaluateReverseTurnLocal(bad, 'deny', '我没干', 'wang');
      bad = applyReverseTurn(bad, { tactic: 'deny', playerDefense: '我没干', targetNpcId: 'wang', result: res });
    }
    expect(bad.ending).not.toBeNull();
    expect(bad.ending!.id).toBe('busted');
    expect(bad.suspicion).toBe(100);
  });
});

describe('创新玩法②：三方插嘴互咬（零增音极短快闪）', () => {
  it('当面反咬、戳穿与假改口均会触发旁听 NPC 的 ≤16 字极短插嘴，且绝不剧透假改口真相', () => {
    const state = createInitialGameState(ZHUYING_CASE);

    const angry = buildCrosstalk(state, {
      speakerNpcId: 'jia',
      outcome: 'hit',
      headline: '当场反咬',
      dialogue: '是王继恩偷换了钥匙！',
      newFacts: [],
      accusedNpcId: 'wang',
    });
    expect(angry).not.toBeNull();
    expect(angry!.npcId).toBe('wang');
    expect(angry!.tone).toBe('angry');
    expect(angry!.line.length).toBeLessThanOrEqual(16);

    const bluffSideEye = buildCrosstalk(state, {
      speakerNpcId: 'jia',
      outcome: 'bluff',
      headline: '改口辩解',
      dialogue: '我只是路过。',
      newFacts: [],
    });
    expect(bluffSideEye).not.toBeNull();
    expect(bluffSideEye!.npcId).not.toBe('jia');
    expect(bluffSideEye!.line).not.toMatch(/假口供|扯谎|撒谎/);
  });
});

describe('创新玩法③：每日盲盒首勘 / 勘破挑战（零增音）', () => {
  it('同日期确定性抽同一公案与挑战目标，并正确统计连续勘破天数与挑战达成状态', () => {
    const a = getDailyChallenge('2026-12-03');
    const b = getDailyChallenge('2026-12-03');
    expect(a).toEqual(b);
    expect(PLAYABLE_CASES[a.caseId]).toBeDefined();

    const store: DailyChallengeStore = {
      revealedDate: '2026-12-03',
      completions: {
        '2026-12-01': { dateStr: '2026-12-01', caseId: a.caseId, grade: '甲上', shortGrade: '甲上', truthCount: 4, rulesCleared: 8, totalRules: 9, candlesLeft: 3, bonusCleared: true, completedAt: '' },
        '2026-12-02': { dateStr: '2026-12-02', caseId: a.caseId, grade: '甲等', shortGrade: '甲等', truthCount: 4, rulesCleared: 6, totalRules: 9, candlesLeft: 2, bonusCleared: false, completedAt: '' },
        '2026-12-03': { dateStr: '2026-12-03', caseId: a.caseId, grade: '甲上', shortGrade: '甲上', truthCount: 4, rulesCleared: 9, totalRules: 9, candlesLeft: 4, bonusCleared: true, completedAt: '' },
      },
    };
    expect(computeDailyStreak(store, '2026-12-03')).toBe(3);

    const baseState = createInitialGameState(PLAYABLE_CASES[a.caseId]);
    const perfectEnded = {
      ...baseState,
      candles: 4,
      ending: {
        id: 'truth' as const,
        stamp: '铁笔\n直书',
        grade: '甲上 · 纤毫毕现',
        title: '还原真相',
        body: '',
        aftermath: '',
        artKey: 'end_truth',
        truthCount: 4,
        rulesCleared: 9,
        totalRules: 9,
        coveragePct: 100,
      },
    };
    expect(evaluateDailyBonus(a, perfectEnded)).toBe(true);
  });
});
