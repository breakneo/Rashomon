import { describe, it, expect } from 'vitest';
import { GANLU_CASE, HONGWAN_CASE, SHIWUGUAN_CASE, ZHUYING_CASE } from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  buildShareText,
  createInitialGameState,
  factStatus,
  resolveVerdict,
} from '../src/engine/gameReducer';
import type { GameState } from '../src/engine/types';

const start = (): GameState => ({ ...createInitialGameState(ZHUYING_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string) => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('《烛影斧声》v2 对局', () => {
  it('从首页开始，10 支烛火，4 个疑点均只有官方说法', () => {
    const s = createInitialGameState(ZHUYING_CASE);
    expect(s.phase).toBe('home');
    expect(s.candles).toBe(10);
    expect(ZHUYING_CASE.facts.every((f) => factStatus(s, f.id) === 'open')).toBe(true);
  });

  it('撞中矛盾：破绽上升、口风下降；同伙被当面指认后口风骤松并交出密档', () => {
    const s = clash(start(), 'j3', 'ev-axe');
    const jia = s.npcs.find((n) => n.id === 'jia')!;
    const wang = s.npcs.find((n) => n.id === 'wang')!;
    expect(jia.crack).toBe(45);
    expect(jia.guard).toBe(47);
    expect(wang.guard).toBe(30);
    expect(wang.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'j3')!.history).toEqual(['晋王空手出宫回府']);
    expect(factStatus(s, 'C')).toBe('proven');
    expect(s.candles).toBe(9);
  });

  it('乱撞：烧 2 支烛、口风上升、破绽不变，回应仍写在证词卡上', () => {
    const s = clash(start(), 'j1', 's1');
    const jia = s.npcs.find((n) => n.id === 'jia')!;
    expect(s.candles).toBe(8);
    expect(jia.guard).toBe(67);
    expect(jia.crack).toBe(15);
    expect(s.slips.find((x) => x.id === 'j1')!.lastReply).toBeTruthy();
  });

  it('连环推理：未先让贾琰甩锅，王继恩的柱斧证词不会成立', () => {
    const s = clash(start(), 'w2', 'j3');
    expect(s.cutscene?.outcome).toBe('miss');
  });

  it('完美路径 4 步查实全部疑点，逐条直书得“直笔存信”，还原 4/4', () => {
    let s = start();
    s = clash(s, 'j3', 'ev-axe');
    s = clash(s, 'w2', 'j3');
    s = clash(s, 's4', 'ev-gate');
    s = clash(s, 'j4', 's3');
    expect(ZHUYING_CASE.facts.every((f) => factStatus(s, f.id) === 'proven')).toBe(true);
    expect(s.npcs.find((n) => n.id === 'jia')!.confessed).toBe(true);
    const end = resolveVerdict(s, { A: 'a_truth', B: 'b_truth', C: 'c_truth', D: 'd_truth' });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.truthCount).toBe(4);
    const share = buildShareText(end);
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).toContain('还原 4/4');
    expect(share).toContain('https://rickren-luoshengmen.ms.show');
    expect(share).not.toContain('换东华门');
    expect(share).not.toContain('皇子德芳');
    expect(share).not.toContain('晋王');
  });

  it('查到真相却照写官方口径，得“曲笔定本”罗生门结局', () => {
    let s = start();
    s = clash(s, 'j3', 'ev-axe');
    s = clash(s, 's4', 'ev-gate');
    s = clash(s, 'j4', 's3');
    const end = resolveVerdict(s, { A: 'a_official', B: 'b_official', C: 'c_official', D: 'd_official' });
    expect(end.ending?.id).toBe('curved');
  });

  it('采信替罪羊说法，得“孤臣代过”', () => {
    const s = clash(start(), 'j3', 'ev-axe');
    const end = resolveVerdict(s, { A: 'doubt', B: 'b_scapegoat', C: 'c_truth', D: 'doubt' });
    expect(end.ending?.id).toBe('scapegoat');
  });

  it('未还原真相得“残卷封存”时，四条真相均未解锁且分享卡与史料注记均不剧透', () => {
    const s = start();
    const end = resolveVerdict(s, { A: 'doubt', B: 'doubt', C: 'doubt', D: 'doubt' });
    expect(end.ending?.id).toBe('sealed');
    expect(end.ending?.truthCount).toBe(0);
    for (const f of ZHUYING_CASE.facts) {
      const truth = f.versions.find((v) => v.isTruth)!;
      expect(end.unlockedVersionIds).not.toContain(truth.id);
      for (const h of f.history) {
        expect(h.note).not.toContain('被拦');
      }
    }
    const share = buildShareText(end);
    expect(share).toContain('⬜⬜⬜⬜');
    expect(share).toContain('还原 0/4');
    expect(share).not.toContain('留在宫中偏殿');
    expect(share).not.toContain('亲手握着柱斧');
    expect(share).not.toContain('被晋王府亲随拦下');
    expect(share).not.toContain('晋王府私令安排');
  });
});

describe('《十五贯》卷宗贰 对局闭环', () => {
  const start2 = (): GameState => ({ ...createInitialGameState(SHIWUGUAN_CASE), phase: 'playing' });

  it('首轮用城隍庙账簿戳穿娄阿鼠，立刻触发反咬并解锁苏戌娟密档 u4', () => {
    const s = clash(start2(), 'l4', 'ev-lot');
    const lou = s.npcs.find((n) => n.id === 'lou')!;
    const su = s.npcs.find((n) => n.id === 'su')!;
    expect(lou.crack).toBe(45);
    expect(su.guard).toBe(30);
    expect(su.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'u4')!.locked).toBe(false);
    expect(factStatus(s, 'C')).toBe('proven');
  });

  it('连环推理 4 步可查实全部 4 项疑点并达成“平反昭雪”甲上结局', () => {
    let s = start2();
    s = clash(s, 'l4', 'ev-lot'); // 娄阿鼠反咬苏戌娟 -> 解锁 u4 + c_truth
    s = clash(s, 'u3', 'l4'); // 苏戌娟翻供反指娄阿鼠
    s = clash(s, 'z4', 'ev-lot'); // 朱捕头反指娄阿鼠 -> d_truth
    s = clash(s, 'l3', 'ev-knife'); // 泥草鞋印与香灰钱直击娄阿鼠 -> 破绽冲破 75 招供 a_truth + b_truth
    expect(SHIWUGUAN_CASE.facts.every((f) => factStatus(s, f.id) === 'proven')).toBe(true);
    expect(s.npcs.find((n) => n.id === 'lou')!.confessed).toBe(true);
    const end = resolveVerdict(s, { A: 'a_truth', B: 'b_truth', C: 'c_truth', D: 'd_truth' });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.truthCount).toBe(4);
    expect(end.ending?.grade).toContain('甲上');
    const share = buildShareText(end);
    expect(share).toContain('卷宗贰《十五贯》');
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).not.toContain('娄阿鼠');
  });

  it('支持维持原判（罗生门结局）、替罪羊结局与悬案封存结局', () => {
    let s = start2();
    s = clash(s, 'l4', 'ev-lot');
    s = clash(s, 'z2', 'ev-coins');
    s = clash(s, 'z3', 'ev-knife');
    const curved = resolveVerdict(s, { A: 'a_official', B: 'b_official', C: 'c_official', D: 'd_official' });
    expect(curved.ending?.id).toBe('curved');

    const scapegoat = resolveVerdict(s, { A: 'a_truth', B: 'b_scapegoat', C: 'doubt', D: 'doubt' });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    const sealed = resolveVerdict(start2(), { A: 'doubt', B: 'doubt', C: 'doubt', D: 'doubt' });
    expect(sealed.ending?.id).toBe('sealed');
  });
});

const start3 = (): GameState => ({ ...createInitialGameState(HONGWAN_CASE), phase: 'playing' });

describe('《红丸案》卷宗叁对局', () => {
  it('同伙反咬解锁崔文升袖中密笺，并支持连锁推理与铁笔直书真结局（4/4）', () => {
    let s = start3();
    // 1. 崔文升擅投大黄 × 御药房脉案残页 -> 解锁 c3_f1_truth
    s = clash(s, 'c3_slip_c1', 'c3_ev_rx');
    expect(factStatus(s, 'c3_f1')).toBe('proven');

    // 2. 李可灼红丸 × 鎏金红丸残盒 -> 反咬崔文升私换药盒，压松崔文升口风解锁密笺 c3_slip_c4_secret
    s = clash(s, 'c3_slip_l2', 'c3_ev_pill');
    const cui = s.npcs.find((n) => n.id === 'cui')!;
    expect(cui.guard).toBeLessThanOrEqual(40);
    expect(cui.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'c3_slip_c4_secret')?.locked).toBe(false);
    expect(factStatus(s, 'c3_f2')).toBe('proven');
    expect(factStatus(s, 'c3_f3')).toBe('proven');

    // 3. 连锁推理：崔文升（从未插手）× 李可灼改口后的 c3_slip_l2
    s = clash(s, 'c3_slip_c2', 'c3_slip_l2');
    expect(s.usedRuleIds).toContain('c3-cui-li2');

    // 4. 方从哲 × 内阁票拟银币改稿 -> 解锁 c3_f4_truth
    s = clash(s, 'c3_slip_f4', 'c3_ev_edict');
    expect(factStatus(s, 'c3_f4')).toBe('proven');

    const res = resolveVerdict(s, {
      c3_f1: 'c3_f1_truth',
      c3_f2: 'c3_f2_truth',
      c3_f3: 'c3_f3_truth',
      c3_f4: 'c3_f4_truth',
    });
    expect(res.ending?.id).toBe('truth');
    expect(res.ending?.truthCount).toBe(4);
  });

  it('支持曲笔定本（罗生门结局）、孤臣代过（替罪羊）与疑案封存结局，且三卷宗全部美术资源存在', () => {
    let s = start3();
    s = clash(s, 'c3_slip_c1', 'c3_ev_rx');
    s = clash(s, 'c3_slip_l2', 'c3_ev_pill');
    s = clash(s, 'c3_slip_f4', 'c3_ev_edict');
    const curved = resolveVerdict(s, {
      c3_f1: 'c3_f1_official',
      c3_f2: 'c3_f2_official',
      c3_f3: 'c3_f3_official',
      c3_f4: 'c3_f4_official',
    });
    expect(curved.ending?.id).toBe('curved');

    const scapegoat = resolveVerdict(s, {
      c3_f1: 'c3_f1_truth',
      c3_f2: 'c3_f2_truth',
      c3_f3: 'c3_f3_scapegoat',
      c3_f4: 'doubt',
    });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    const sealed = resolveVerdict(start3(), { c3_f1: 'doubt', c3_f2: 'doubt', c3_f3: 'doubt', c3_f4: 'doubt' });
    expect(sealed.ending?.id).toBe('sealed');

    // 校验全部卷宗均完整声明开场、时辰、物证、人物与结局美术键
    for (const c of [ZHUYING_CASE, SHIWUGUAN_CASE, HONGWAN_CASE, GANLU_CASE]) {
      expect(c.openingShots.length).toBe(3);
      expect(c.timeSlots.length).toBe(4);
      expect(c.evidences.length).toBe(3);
      expect(c.npcs.length).toBe(3);
      expect(c.contradictions.length).toBe(9);
      expect(c.facts.length).toBe(4);
    }
  });
});

const start6 = (): GameState => ({ ...createInitialGameState(GANLU_CASE), phase: 'playing' });

describe('《甘露之变》卷宗陆 对局与无死局全结局闭环', () => {
  it('双通道反咬均可解锁仇士良密录，4步可查实全部4疑点并达成甲上铁笔直书真结局', () => {
    // 通道 A：韩约先破防再反咬仇士良解锁密录
    let s = start6();
    // 1. 韩约（真甘露）× 蜜浆密约 -> c6_f1_truth
    s = clash(s, 'c6_slip_h1', 'c6_ev_dew');
    expect(factStatus(s, 'c6_f1')).toBe('proven');
    expect(s.usedRuleIds).toContain('c6-han-dew');

    // 2. 韩约（五十常备卫士）× 私甲名册软舆帷角 -> 韩约招供解锁 c6_f3_truth，反咬仇士良压口风 <=40 解锁密录与 c6_f2_truth
    s = clash(s, 'c6_slip_h2', 'c6_ev_armor');
    const han = s.npcs.find((n) => n.id === 'han')!;
    const qiu = s.npcs.find((n) => n.id === 'qiu')!;
    expect(han.confessed).toBe(true);
    expect(qiu.guard).toBeLessThanOrEqual(40);
    expect(qiu.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'c6_slip_q4_secret')?.locked).toBe(false);
    expect(factStatus(s, 'c6_f2')).toBe('proven');
    expect(factStatus(s, 'c6_f3')).toBe('proven');

    // 3. 仇士良（王涯画押）× 血渍供状政事堂茶盏 -> c6_f4_truth
    s = clash(s, 'c6_slip_q2', 'c6_ev_confession');
    expect(factStatus(s, 'c6_f4')).toBe('proven');

    // 4. 连锁验证：舒元舆（巳时未递密札）× 韩约改口证词 c6_slip_h1
    s = clash(s, 'c6_slip_s2', 'c6_slip_h1');
    expect(s.usedRuleIds).toContain('c6-shu-han1');

    expect(GANLU_CASE.facts.every((f) => factStatus(s, f.id) === 'proven')).toBe(true);
    const res = resolveVerdict(s, {
      c6_f1: 'c6_f1_truth',
      c6_f2: 'c6_f2_truth',
      c6_f3: 'c6_f3_truth',
      c6_f4: 'c6_f4_truth',
    });
    expect(res.ending?.id).toBe('truth');
    expect(res.ending?.truthCount).toBe(4);
    expect(res.ending?.grade).toContain('甲上');

    const share = buildShareText(res);
    expect(share).toContain('卷宗陆《甘露之变》');
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).not.toContain('王涯');
    expect(share).not.toContain('仇士良');

    // 通道 B：舒元舆反咬仇士良亦可直接解锁仇士良密录（无死局保障）
    const sB = clash(start6(), 'c6_slip_s1', 'c6_ev_dew');
    expect(sB.npcs.find((n) => n.id === 'qiu')!.secretUnlocked).toBe(true);
    expect(sB.slips.find((x) => x.id === 'c6_slip_q4_secret')?.locked).toBe(false);
  });

  it('全部 9 条连环矛盾规则均可正常触发，且 5 种结局（真相/曲笔/替罪/封存/残卷）全部可达', () => {
    // 验证 9 条规则全部可触发（含前置依赖 c6-han-dew 与密录依赖 c6_slip_q4_secret）
    let s = start6();
    // 未触发 c6-han-dew 前，连锁规则 c6-shu-han1 不应成立
    const preChain = clash(s, 'c6_slip_s2', 'c6_slip_h1');
    expect(preChain.cutscene?.outcome).toBe('miss');

    const orderedPairs: [string, string, string][] = [
      ['c6_slip_h1', 'c6_ev_dew', 'c6-han-dew'],
      ['c6_slip_h2', 'c6_ev_armor', 'c6-han-armor'],
      ['c6_slip_q3', 'c6_ev_armor', 'c6-qiu-armor'],
      ['c6_slip_s1', 'c6_ev_dew', 'c6-shu-dew'],
      ['c6_slip_s2', 'c6_slip_h1', 'c6-shu-han1'],
      ['c6_slip_h4', 'c6_ev_dew', 'c6-han-dew4'],
      ['c6_slip_q2', 'c6_ev_confession', 'c6-qiu-confession'],
      ['c6_slip_s3', 'c6_slip_q4_secret', 'c6-shu-q4'],
      ['c6_slip_q1', 'c6_slip_q4_secret', 'c6-qiu-q4'],
    ];
    for (const [a, b, ruleId] of orderedPairs) {
      s = clash(s, a, b);
      expect(s.usedRuleIds, `rule ${ruleId} should trigger`).toContain(ruleId);
    }
    expect(s.usedRuleIds).toHaveLength(9);
    // 替罪羊版本 c6_f3_scapegoat 必须真实解锁进 unlockedVersionIds
    expect(s.unlockedVersionIds).toContain('c6_f3_scapegoat');

    // 结局 2：曲笔定本（罗生门结局）
    const curved = resolveVerdict(s, {
      c6_f1: 'c6_f1_official',
      c6_f2: 'c6_f2_official',
      c6_f3: 'c6_f3_official',
      c6_f4: 'c6_f4_official',
    });
    expect(curved.ending?.id).toBe('curved');

    // 结局 3：武夫代过（替罪羊结局）
    const scapegoat = resolveVerdict(s, {
      c6_f1: 'c6_f1_truth',
      c6_f2: 'c6_f2_truth',
      c6_f3: 'c6_f3_scapegoat',
      c6_f4: 'doubt',
    });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    // 结局 4：疑案封存
    const sealed = resolveVerdict(start6(), {
      c6_f1: 'doubt',
      c6_f2: 'doubt',
      c6_f3: 'doubt',
      c6_f4: 'doubt',
    });
    expect(sealed.ending?.id).toBe('sealed');

    // 结局 5：残卷存真
    const partial = resolveVerdict(s, {
      c6_f1: 'c6_f1_truth',
      c6_f2: 'c6_f2_truth',
      c6_f3: 'doubt',
      c6_f4: 'doubt',
    });
    expect(partial.ending?.id).toBe('partial');
  });
});
