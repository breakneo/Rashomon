import { describe, it, expect } from 'vitest';
import { validateAiProposal } from '../src/engine/ruleValidator';
import type { AiActionProposal, NpcState } from '../src/engine/types';

const makeNpc = (overrides: Partial<NpcState>): NpcState => ({
  id: 'npc-a',
  name: '贾琰',
  title: '晋王府长史',
  shortDesc: '晋王心腹幕僚',
  portraitVariant: 'scholar',
  accentColor: '#9e4a2b',
  secretMotive: '隐瞒当夜折返',
  crack: 30,
  guard: 50,
  secretUnlocked: false,
  confessed: false,
  reviseCount: 0,
  accusedCount: 0,
  memory: [],
  mood: 'calm',
  ...overrides,
});

describe('律法规则仲裁器 RuleValidator', () => {
  it('戒备未达 80 红线时，必须拦截大模型的【缄口锁档】提案并重算', () => {
    const npcA = makeNpc({ guard: 55 });
    const proposal: AiActionProposal = {
      targetNpcId: 'npc-a',
      proposedAction: 'LOCK_EVIDENCE',
      dialogue: '本王无可奉告！',
      crackDelta: 15,
      guardDelta: 15, // 55 + 15 = 70 < 80
      engineSource: 'modelscope-api',
    };
    const res = validateAiProposal(proposal, {
      targetNpc: npcA,
      allNpcs: [npcA],
      hitCoreContradiction: true,
      usedHardEvidence: true,
    });
    expect(res.approved).toBe(false);
    expect(res.finalAction).toBe('REVISE_ALIBI');
    expect(res.rejectedReason).toContain('未达 80');
  });

  it('反咬另一位当事人且将其戒备压低至 40 以下时，自动解锁对方私密档', () => {
    const npcA = makeNpc({ id: 'npc-a', name: '晋王', guard: 60 });
    const npcB = makeNpc({ id: 'npc-b', name: '王继恩', guard: 62, secretUnlocked: false });
    const proposal: AiActionProposal = {
      targetNpcId: 'npc-a',
      proposedAction: 'COUNTER_ACCUSE',
      accuseTargetNpcId: 'npc-b',
      dialogue: '玉斧早已交予王继恩收存！',
      crackDelta: 20,
      guardDelta: 10,
      engineSource: 'modelscope-api',
    };
    const res = validateAiProposal(proposal, {
      targetNpc: npcA,
      allNpcs: [npcA, npcB],
      hitCoreContradiction: true,
      usedHardEvidence: true,
    });
    expect(res.approved).toBe(true);
    expect(res.finalAction).toBe('COUNTER_ACCUSE');
    expect(res.unlockedSecretNpcId).toBe('npc-b');
  });

  it('铁证命中且破绽达到 75 时，规则层强制触发【防线崩溃】', () => {
    const npcA = makeNpc({ crack: 60 });
    const proposal: AiActionProposal = {
      targetNpcId: 'npc-a',
      proposedAction: 'REVISE_ALIBI',
      dialogue: '我再编一个理由……',
      crackDelta: 25,
      guardDelta: 5,
      engineSource: 'modelscope-api',
    };
    const res = validateAiProposal(proposal, {
      targetNpc: npcA,
      allNpcs: [npcA],
      hitCoreContradiction: true,
      usedHardEvidence: true,
    });
    expect(res.approved).toBe(false);
    expect(res.finalAction).toBe('CRACK_CONFESS');
  });
});
