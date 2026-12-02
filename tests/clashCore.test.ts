import { describe, it, expect } from 'vitest';
import { buildMessages } from '../server/clashCore.mjs';

describe('clashCore 即兴提示词构造（防照抄与结合具体证据）', () => {
  it('命中矛盾时使用 coreFacts 且包含严禁照抄指令与历史防复读台词', () => {
    const msgs = buildMessages({
      caseTitle: '烛影斧声',
      outcome: 'hit',
      willConfess: false,
      turn: 3,
      speaker: { id: 'jia', name: '贾琰', title: '晋王府长史', secretMotive: '护主隐瞒', crack: 15, guard: 55 },
      cardA: { label: '贾琰 · 亥时二刻', text: '晋王已空手回府' },
      cardB: { label: '物证 · 雪地柱斧印痕', text: '斧柄有松烟墨' },
      coreFacts: '晋王扶起柱斧时沾墨，并推给王继恩',
      recentReplies: ['贾琰袖手微颤：“这事与殿下无关。”'],
      accuseName: '王继恩',
    });
    expect(msgs).toHaveLength(2);
    expect(msgs[0].content).toContain('晋王扶起柱斧时沾墨，并推给王继恩');
    expect(msgs[0].content).toContain('严禁照抄参考句原文');
    expect(msgs[0].content).toContain('贾琰袖手微颤');
    expect(msgs[0].content).toContain('推给王继恩');
  });

  it('未命中矛盾时要求紧扣两张具体卡片回应，不讲万能套话', () => {
    const msgs = buildMessages({
      outcome: 'miss',
      speaker: { id: 'shen', name: '沈校尉', title: '殿前宿卫', crack: 20, guard: 45 },
      cardA: { label: '沈校尉 · 戌时三刻', text: '遣散仪仗' },
      cardB: { label: '物证 · 未盖玺印的残诏', text: '残诏被酒浸' },
      question: '你当时到底看见谁了？',
    });
    expect(msgs[0].content).toContain('沈校尉 · 戌时三刻');
    expect(msgs[0].content).toContain('未盖玺印的残诏');
    expect(msgs[1].content).toContain('你当时到底看见谁了？');
  });

  it('卷宗陆《甘露之变》三位证人均可命中专属角色切入角与唐代语境', () => {
    for (const [id, name, title] of [
      ['han', '韩约', '左金吾卫大将军'],
      ['qiu', '仇士良', '左神策军护军中尉'],
      ['shu', '舒元舆', '同平章事 · 当朝宰相'],
    ]) {
      const msgs = buildMessages({
        caseTitle: '甘露之变',
        eraSetting: '唐大和九年（835年）长安大明宫含元殿',
        interrogatorRole: '起居舍人兼史馆直笔',
        outcome: 'hit',
        willConfess: false,
        turn: 1,
        speaker: { id, name, title, secretMotive: '隐瞒实情', crack: 15, guard: 55 },
        cardA: { label: `${name} · 卯时`, text: '原供' },
        cardB: { label: '物证 · 仗院石榴树蜜浆与密约残笺', text: '涂蜜造假' },
        coreFacts: '被迫承认涂蜜与密约',
      });
      expect(msgs[0].content).toContain('甘露之变');
      expect(msgs[0].content).toContain(name);
      expect(msgs[0].content).toContain('唐大和九年');
    }
  });
});
