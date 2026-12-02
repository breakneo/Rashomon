import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, PLAYABLE_CASES } from '../src/cases';
import {
  FIRST_CASE_ID,
  canApplyStarterDemo,
  isCaseUnlocked,
  shouldAutoOpenTour,
} from '../src/engine/progression';

describe('新玩家强制首玩卷宗壹与防剧透新手引导规则', () => {
  it('未结案卷宗壹时仅卷宗壹《烛影斧声》解锁，其余卷宗全部锁定', () => {
    expect(isCaseUnlocked(FIRST_CASE_ID, false)).toBe(true);
    const otherIds = Object.keys(PLAYABLE_CASES).filter((id) => id !== FIRST_CASE_ID);
    expect(otherIds.length).toBe(6);
    for (const id of otherIds) {
      expect(isCaseUnlocked(id, false), `${id} should be locked for new player`).toBe(false);
    }
  });

  it('卷宗壹结案后全部七个内置卷宗解锁', () => {
    for (const c of ALL_CASE_CATALOG.filter((x) => x.playable)) {
      expect(isCaseUnlocked(c.id, true), `${c.id} should unlock after Case 1`).toBe(true);
    }
  });

  it('新手自动弹窗引导仅在卷宗壹生效，且后续章节绝不允许自动填入破绽卡片', () => {
    expect(shouldAutoOpenTour(FIRST_CASE_ID, false)).toBe(true);
    expect(shouldAutoOpenTour(FIRST_CASE_ID, true)).toBe(false);
    expect(canApplyStarterDemo(FIRST_CASE_ID)).toBe(true);

    const otherIds = Object.keys(PLAYABLE_CASES).filter((id) => id !== FIRST_CASE_ID);
    for (const id of otherIds) {
      expect(shouldAutoOpenTour(id, false), `${id} must not auto-open tour`).toBe(false);
      expect(canApplyStarterDemo(id), `${id} must never auto-fill starter pair`).toBe(false);
    }
  });
});
