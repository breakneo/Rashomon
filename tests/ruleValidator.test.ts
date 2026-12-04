import { describe, it, expect } from 'vitest';
import { validateAiProposal } from '../src/engine/ruleValidator';

describe('规则校验器：模型只能提议，阈值由代码裁决', () => {
  it('破绽未达 75 时，驳回“吐露实情”', () => {
    const r = validateAiProposal('CRACK_CONFESS', { outcome: 'hit', ruleAction: 'COUNTER_ACCUSE', crackAfter: 60, guardAfter: 40 });
    expect(r.approved).toBe(false);
    expect(r.finalAction).toBe('COUNTER_ACCUSE');
  });

  it('口风未达 80 时，驳回“闭口不言”', () => {
    const r = validateAiProposal('LOCK_EVIDENCE', { outcome: 'miss', crackAfter: 20, guardAfter: 66 });
    expect(r.approved).toBe(false);
    expect(r.finalAction).toBe('EVADE_SOFT');
  });

  it('没撞中矛盾时，不允许凭空改口', () => {
    const r = validateAiProposal('REVISE_ALIBI', { outcome: 'miss', crackAfter: 20, guardAfter: 50 });
    expect(r.approved).toBe(false);
    expect(r.finalAction).toBe('EVADE_SOFT');
  });

  it('撞中矛盾且破绽达标时，允许吐露实情', () => {
    const r = validateAiProposal('CRACK_CONFESS', { outcome: 'hit', ruleAction: 'REVISE_ALIBI', crackAfter: 80, guardAfter: 30 });
    expect(r.approved).toBe(true);
  });

  it('支持一阶自定义招供门槛 confessAt=65：破绽 64 驳回、破绽 65 批准', () => {
    const deny = validateAiProposal('CRACK_CONFESS', {
      outcome: 'hit',
      ruleAction: 'REVISE_ALIBI',
      crackAfter: 64,
      guardAfter: 40,
      confessAt: 65,
    });
    expect(deny.approved).toBe(false);
    expect(deny.finalAction).toBe('REVISE_ALIBI');
    expect(deny.rejectedReason).toContain('< 65');

    const allow = validateAiProposal('CRACK_CONFESS', {
      outcome: 'hit',
      ruleAction: 'REVISE_ALIBI',
      crackAfter: 65,
      guardAfter: 40,
      confessAt: 65,
    });
    expect(allow.approved).toBe(true);
    expect(allow.finalAction).toBe('CRACK_CONFESS');
  });

  it('路线 B 假口供阶段（bluff）只允许 DEFLECT_LIE，驳回越权吐露实情或直接认账', () => {
    const ok = validateAiProposal('DEFLECT_LIE', { outcome: 'bluff', ruleAction: 'COUNTER_ACCUSE', crackAfter: 30, guardAfter: 50 });
    expect(ok.approved).toBe(true);

    const leak = validateAiProposal('COUNTER_ACCUSE', { outcome: 'bluff', ruleAction: 'COUNTER_ACCUSE', crackAfter: 30, guardAfter: 50 });
    expect(leak.approved).toBe(false);
    expect(leak.finalAction).toBe('DEFLECT_LIE');

    const earlyConfess = validateAiProposal('CRACK_CONFESS', { outcome: 'bluff', ruleAction: 'REVISE_ALIBI', crackAfter: 30, guardAfter: 50 });
    expect(earlyConfess.approved).toBe(false);
    expect(earlyConfess.finalAction).toBe('DEFLECT_LIE');
  });
});
