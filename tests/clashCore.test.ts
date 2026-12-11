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
    expect(msgs[0].content).toContain('正面点破这两处为何在逻辑上并不冲突');
    expect(msgs[0].content).toContain('切忌只抛“风马牛不相及/南辕北辙”这类空洞套话');
    expect(msgs[1].content).toContain('你当时到底看见谁了？');
  });

  it('卷宗伍《玄武门密档》三位角色（chang/yuchi/chen）具备专属表演切入角与时代设定', () => {
    for (const sp of [
      { id: 'chang', name: '常何', title: '中郎将' },
      { id: 'yuchi', name: '尉迟敬德', title: '右武候将军' },
      { id: 'chen', name: '陈叔达', title: '门下省侍中' },
    ]) {
      const msgs = buildMessages({
        caseTitle: '玄武门密档',
        eraSetting: '唐武德九年（626年）六月初四长安太极宫玄武门',
        interrogatorRole: '起居舍人兼秘阁勘案史官',
        outcome: 'hit',
        speaker: { ...sp, crack: 25, guard: 50 },
        cardA: { label: `${sp.name} · 初三亥时`, text: '按例值守' },
        cardB: { label: '物证 · 北门屯兵木牌与碑稿', text: '初三亥时换防' },
        coreFacts: '承认提前换防',
      });
      expect(msgs[0].content).toContain('玄武门密档');
      expect(msgs[0].content).toContain(sp.name);
      expect(msgs[0].content).toContain('唐武德九年');
    }
  });

  it('卷宗柒《风波亭狱案》三位证人王俊、万俟卨、周三畏均具备独立即兴切入角', () => {
    for (const sp of [
      { id: 'wangjun', name: '王俊', title: '鄂州前军副统制' },
      { id: 'moqi', name: '万俟卨', title: '御史中丞 · 大理寺主审' },
      { id: 'zhou', name: '周三畏', title: '大理卿 · 刑狱正卿' },
    ]) {
      const msgs = buildMessages({
        caseTitle: '风波亭狱案',
        eraSetting: '南宋绍兴十一年（1141年）岁末临安大理寺风波亭',
        interrogatorRole: '御史台密遣复勘御史',
        outcome: 'hit',
        willConfess: false,
        turn: 1,
        speaker: { ...sp, secretMotive: '保身避祸', crack: 20, guard: 55 },
        cardA: { label: `${sp.name} · 十一月严鞫`, text: '原口供' },
        cardB: { label: '物证 · 大理寺狱籍残卷与淮西御札', text: '血供夹页' },
        coreFacts: '核心事实测试',
      });
      expect(msgs[0].content).toContain(sp.name);
      expect(msgs[0].content).toContain('风波亭狱案');
      expect(msgs[0].content).not.toContain('晋王府');
    }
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

  it('卷宗捌《两淮盐引泄密案》三位证人普福、高恒、卢见曾均具备清代公堂专属即兴切入角', () => {
    for (const [id, name, title] of [
      ['pufu', '普福', '前两淮盐政'],
      ['gaoheng', '高恒', '总管内务府大臣 · 国舅'],
      ['lujianzeng', '卢见曾', '前两淮盐运使'],
    ]) {
      const msgs = buildMessages({
        caseTitle: '两淮盐引泄密案',
        eraSetting: '清乾隆三十三年（1768年）五月盛夏扬州两淮盐运司与京师军机处',
        interrogatorRole: '军机处奉旨查办章京',
        outcome: 'hit',
        willConfess: false,
        turn: 1,
        speaker: { id, name, title, secretMotive: '隐瞒实情', crack: 15, guard: 55 },
        cardA: { label: `${name} · 乾隆廿七年运库`, text: '原口供' },
        cardB: { label: '物证 · 扬州运库《提引朱签总簿》', text: '预提百万引' },
        coreFacts: '被迫承认预提盐引分肥',
      });
      expect(msgs[0].content).toContain('两淮盐引泄密案');
      expect(msgs[0].content).toContain(name);
      expect(msgs[0].content).toContain('乾隆三十三年');
      expect(msgs[0].content).not.toContain('晋王府');
    }
  });
});
