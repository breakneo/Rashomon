import { describe, it, expect } from 'vitest';
import { FENGBOTING_CASE, GANLU_CASE, HONGWAN_CASE, SHAQIU_CASE, SHIWUGUAN_CASE, XUANWUMEN_CASE, ZHUYING_CASE } from '../src/cases';
import { voiceEngine } from '../src/audio/voiceEngine';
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

  it('撞中矛盾：破绽上升、口风下降；同伙被当面指认后口风骤松并交出密档（但不白送真相）', () => {
    const s = clash(start(), 'j3', 'ev-axe');
    const jia = s.npcs.find((n) => n.id === 'jia')!;
    const wang = s.npcs.find((n) => n.id === 'wang')!;
    expect(jia.crack).toBe(45);
    expect(jia.guard).toBe(47);
    expect(wang.guard).toBe(30);
    expect(wang.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'j3')!.history).toEqual(['晋王空手出宫回府']);
    expect(factStatus(s, 'C')).toBe('open'); // 三人防线收紧：交出密档不再白送真相，须亲审王继恩
    expect(s.candles).toBe(9);
  });

  it('一阶乱撞：烧 1 支烛、口风微升 +6、破绽不变，问偏拒答不污染证词卡；二阶乱撞同样烧 1 支烛、口风 +12', () => {
    const s = clash(start(), 'j1', 's1');
    const jia = s.npcs.find((n) => n.id === 'jia')!;
    expect(s.candles).toBe(9);
    expect(jia.guard).toBe(61);
    expect(jia.crack).toBe(15);
    expect(s.slips.find((x) => x.id === 'j1')!.lastReply).toBeUndefined();

    // 二阶卷宗（红丸案）问偏统一烧 1 支烛、口风 +12
    const s2Init: GameState = { ...createInitialGameState(HONGWAN_CASE), phase: 'playing' };
    const s2 = clash(s2Init, 'c3_slip_l1', 'c3_slip_f1');
    const li = s2.npcs.find((n) => n.id === 'li')!;
    expect(s2.candles).toBe(9);
    expect(li.guard).toBe(67);
    expect(li.crack).toBe(15);
  });

  it('连环推理：未先让贾琰甩锅，王继恩的柱斧证词不会成立', () => {
    const s = clash(start(), 'w2', 'j3');
    expect(s.cutscene?.outcome).toBe('miss');
  });

  it('审透三人防线并勘破 ≥6 处疑窦，逐条直书得“直笔存信”甲上评定，还原 4/4 且分享卡含疑窦勘破', () => {
    let s = start();
    s = clash(s, 'j3', 'ev-axe'); // 贾琰甩锅 -> 解锁王继恩密档 w4
    s = clash(s, 'w2', 'j3'); // 王继恩反咬 -> b_truth
    s = clash(s, 'w3', 'ev-edict'); // 王继恩口风已松，直接击穿 -> c_truth
    s = clash(s, 's4', 'ev-gate'); // 沈校尉 -> d_truth
    s = clash(s, 'j4', 'w4'); // 密档 w4 戳穿贾琰 -> a_truth（修复孤岛密档）
    s = clash(s, 'j4', 'ev-gate'); // 第 6 处疑窦 -> 达甲上勘破门槛
    expect(ZHUYING_CASE.facts.every((f) => factStatus(s, f.id) === 'proven')).toBe(true);
    expect(s.npcs.find((n) => n.id === 'jia')!.confessed).toBe(true);
    const end = resolveVerdict(s, { A: 'a_truth', B: 'b_truth', C: 'c_truth', D: 'd_truth' });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.truthCount).toBe(4);
    expect(end.ending?.rulesCleared).toBe(6);
    expect(end.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(end);
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).toContain('还原 4/4');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
    expect(share).toContain('https://rashomon.breakneo.cv');
    expect(share).not.toContain('ms.show');
    expect(share).not.toContain('换东华门');
    expect(share).not.toContain('皇子德芳');
    expect(share).not.toContain('晋王');
  });

  it('纯文字战绩分享链接严格遵循宿主感知：默认/本地回退 breakneo.cv、海外域沿用 origin、.cn 与 ?hostMode=cn 锁定 neostudio.cn 且禁魔搭/商业词', () => {
    const end = resolveVerdict(start(), { A: 'doubt', B: 'doubt', C: 'doubt', D: 'doubt' });

    // 1. 非浏览器默认回退 & localhost 回退 -> breakneo.cv
    const fallbackShare = buildShareText(end);
    expect(fallbackShare).toContain('👉 在线试玩：https://rashomon.breakneo.cv');
    expect(fallbackShare).not.toContain('ms.show');

    const localShare = buildShareText(end, {
      origin: 'http://127.0.0.1:7860',
      hostname: '127.0.0.1',
      search: '',
    });
    expect(localShare).toContain('👉 在线试玩：https://rashomon.breakneo.cv');
    expect(localShare).not.toContain('ms.show');

    // 2. 海外域 / 魔搭宿主浏览器实态 -> 优先当前 origin
    const overseasShare = buildShareText(end, {
      origin: 'https://rashomon.breakneo.cv',
      hostname: 'rashomon.breakneo.cv',
      search: '',
    });
    expect(overseasShare).toContain('👉 在线试玩：https://rashomon.breakneo.cv');

    const msShare = buildShareText(end, {
      origin: 'https://rickren-luoshengmen.ms.show',
      hostname: 'rickren-luoshengmen.ms.show',
      search: '',
    });
    expect(msShare).toContain('👉 在线试玩：https://rickren-luoshengmen.ms.show');

    // 3. .cn 隔离域 & ?hostMode=cn -> 锁定 rashomon.neostudio.cn 且严禁魔搭或商业文案
    const cnHostShare = buildShareText(end, {
      origin: 'https://rashomon.neostudio.cn',
      hostname: 'rashomon.neostudio.cn',
      search: '',
    });
    expect(cnHostShare).toContain('👉 在线试玩：https://rashomon.neostudio.cn');
    expect(cnHostShare).not.toMatch(/ms\.show|breakneo\.cv|典藏|定价|预约|购买|赞赏/);

    const cnModeShare = buildShareText(end, {
      origin: 'http://localhost:7860',
      hostname: 'localhost',
      search: '?case=zhuying-fusheng&hostMode=cn',
    });
    expect(cnModeShare).toContain('👉 在线试玩：https://rashomon.neostudio.cn');
    expect(cnModeShare).not.toMatch(/ms\.show|breakneo\.cv|典藏|定价|预约|购买|赞赏/);
  });

  it('查到真相却照写官方口径，得“曲笔定本”；0 查证照写官方口径则判“残卷封存”而非曲笔', () => {
    const zeroOfficial = resolveVerdict(start(), {
      A: 'a_official',
      B: 'b_official',
      C: 'c_official',
      D: 'd_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = start();
    s = clash(s, 'j3', 'ev-axe');
    s = clash(s, 'w2', 'j3');
    s = clash(s, 's4', 'ev-gate');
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
    expect(factStatus(s, 'C')).toBe('open'); // 三人防线收紧：交出密档不白送真相
    expect(factStatus(s, 'B')).toBe('claims'); // 解锁替罪羊说法 b_scapegoat
  });

  it('连环推理审透三人防线并勘破 ≥6 处疑窦，可达成“平反昭雪”甲上结局', () => {
    let s = start2();
    s = clash(s, 'l4', 'ev-lot'); // 娄阿鼠反咬苏戌娟 -> 解锁 u4 + c_truth
    s = clash(s, 'u3', 'l4'); // 苏戌娟翻供反指娄阿鼠 -> b_truth
    s = clash(s, 'z4', 'ev-lot'); // 朱捕头反指娄阿鼠 -> d_truth
    s = clash(s, 'l3', 'ev-knife'); // 泥草鞋印与香灰钱直击娄阿鼠 -> 破绽冲破 75 招供 a_truth
    s = clash(s, 'z2', 'ev-coins'); // 第 5 处
    s = clash(s, 'z1', 'u4'); // 第 6 处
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
    s = clash(s, 'u3', 'l4');
    s = clash(s, 'z2', 'ev-coins');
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
  it('同伙反咬解锁崔文升袖中密笺，审透三人防线支持连锁推理与铁笔直书真结局（4/4）', () => {
    let s = start3();
    // 1. 李可灼红丸 × 鎏金红丸残盒 -> 反咬崔文升私换药盒，压松崔文升口风解锁密笺 c3_slip_c4_secret
    s = clash(s, 'c3_slip_l2', 'c3_ev_pill');
    const cui = s.npcs.find((n) => n.id === 'cui')!;
    expect(cui.guard).toBeLessThanOrEqual(40);
    expect(cui.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'c3_slip_c4_secret')?.locked).toBe(false);
    expect(factStatus(s, 'c3_f2')).toBe('proven');
    expect(factStatus(s, 'c3_f3')).toBe('open'); // 密档不白送 f3

    // 2. 崔文升口风已松，御药房脉案残页直接击穿 -> 解锁 c3_f1_truth + c3_f3_scapegoat
    s = clash(s, 'c3_slip_c1', 'c3_ev_rx');
    expect(factStatus(s, 'c3_f1')).toBe('proven');

    // 3. 连锁推理与密笺对质：崔文升（从未插手）× 李可灼改口后的 c3_slip_l2 + 密笺戳穿崔文升 c3_slip_c3 -> 解锁 c3_f3_truth
    s = clash(s, 'c3_slip_c2', 'c3_slip_l2');
    expect(s.usedRuleIds).toContain('c3-cui-li2');
    s = clash(s, 'c3_slip_c3', 'c3_slip_c4_secret');
    expect(factStatus(s, 'c3_f3')).toBe('proven');

    // 4. 先用密笺压松方从哲口风，再以银币改稿直击方从哲 -> 解锁 c3_f4_truth
    s = clash(s, 'c3_slip_f1', 'c3_slip_c4_secret');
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

  it('支持曲笔定本（罗生门结局）、孤臣代过（替罪羊）与疑案封存结局，且七卷宗结构完整', () => {
    let s = start3();
    s = clash(s, 'c3_slip_l2', 'c3_ev_pill');
    s = clash(s, 'c3_slip_c1', 'c3_ev_rx');
    s = clash(s, 'c3_slip_f1', 'c3_slip_c4_secret');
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

    // 校验七卷宗均完整声明开场、时辰、物证、人物与结局美术键
    for (const c of [ZHUYING_CASE, SHIWUGUAN_CASE, HONGWAN_CASE, SHAQIU_CASE, XUANWUMEN_CASE, GANLU_CASE, FENGBOTING_CASE]) {
      expect(c.openingShots.length).toBe(3);
      expect(c.timeSlots.length).toBe(4);
      expect(c.evidences.length).toBe(3);
      expect(c.npcs.length).toBe(3);
      expect(c.contradictions.length).toBe(9);
      expect(c.facts.length).toBe(4);
    }
  });
});

const start5 = (): GameState => ({ ...createInitialGameState(XUANWUMEN_CASE), phase: 'playing' });

describe('《玄武门密档》卷宗伍对局（全路径与五结局可达性）', () => {
  it('同伙反咬解锁常何袖中密令帛书，审透三人防线并勘破 ≥6 处达成铁笔直书甲上真结局（4/4）', () => {
    let s = start5();
    // 1. 尉迟敬德 × 临湖殿断箭与马蹄踏痕 -> 反咬常何压松口风 <= 40，解锁 c5_slip_c4_secret 与 c5_f2_truth + c5_f3_scapegoat
    s = clash(s, 'c5_slip_y3', 'c5_ev_arrow');
    const chang = s.npcs.find((n) => n.id === 'chang')!;
    expect(chang.guard).toBeLessThanOrEqual(40);
    expect(chang.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'c5_slip_c4_secret')?.locked).toBe(false);
    expect(factStatus(s, 'c5_f2')).toBe('proven');
    expect(factStatus(s, 'c5_f3')).toBe('claims'); // 不白送 f3_truth

    // 2. 常何口风已松，北门屯兵木牌直接击穿 -> 解锁 c5_f1_truth
    s = clash(s, 'c5_slip_c1', 'c5_ev_stele');
    expect(factStatus(s, 'c5_f1')).toBe('proven');

    // 3. 连锁推理与密令帛书戳穿常何 -> 常何招供并解锁 c5_f3_truth
    s = clash(s, 'c5_slip_c2', 'c5_slip_y3');
    expect(s.usedRuleIds).toContain('c5-chang-yuchi3');
    expect(s.npcs.find((n) => n.id === 'chang')?.confessed).toBe(true);
    s = clash(s, 'c5_slip_c3', 'c5_slip_c4_secret');
    expect(factStatus(s, 'c5_f3')).toBe('proven');

    // 4. 尉迟敬德 × 海池湿渍手敕与血甲残片 -> 反咬陈叔达压松口风，敬德招供
    s = clash(s, 'c5_slip_y4', 'c5_ev_edict');
    expect(s.npcs.find((n) => n.id === 'yuchi')?.confessed).toBe(true);

    // 5. 审陈叔达 × 海池手敕 -> 解锁 c5_f4_truth
    s = clash(s, 'c5_slip_s4', 'c5_ev_edict');
    expect(factStatus(s, 'c5_f4')).toBe('proven');

    // 6. 第 6 处疑窦 -> 达甲上勘破门槛
    s = clash(s, 'c5_slip_s1', 'c5_slip_c4_secret');

    const res = resolveVerdict(s, {
      c5_f1: 'c5_f1_truth',
      c5_f2: 'c5_f2_truth',
      c5_f3: 'c5_f3_truth',
      c5_f4: 'c5_f4_truth',
    });
    expect(res.ending?.id).toBe('truth');
    expect(res.ending?.truthCount).toBe(4);
    expect(res.ending?.grade).toContain('甲上');

    const share = buildShareText(res);
    expect(share).toContain('卷宗伍《玄武门密档》');
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).not.toContain('常何');
    expect(share).not.toContain('尉迟敬德');
  });

  it('连环推理前置约束有效，且 9 条矛盾规则均可按最优顺位全部击穿并获「甲上 · 纤毫毕现」', () => {
    // 未先触发 c5-yuchi-arrow 前，c5_slip_c2 × c5_slip_y3 应判 miss
    const missFirst = clash(start5(), 'c5_slip_c2', 'c5_slip_y3');
    expect(missFirst.cutscene?.outcome).toBe('miss');

    // 按先松口风再全破顺序触发全部 9 条规则，确认均能命中 hit
    let s = start5();
    const allPairs: [string, string][] = [
      ['c5_slip_y3', 'c5_ev_arrow'],
      ['c5_slip_c1', 'c5_ev_stele'],
      ['c5_slip_c2', 'c5_slip_y3'],
      ['c5_slip_y4', 'c5_ev_edict'],
      ['c5_slip_s4', 'c5_ev_edict'],
      ['c5_slip_y1', 'c5_slip_c4_secret'],
      ['c5_slip_c3', 'c5_slip_c4_secret'],
      ['c5_slip_s1', 'c5_slip_c4_secret'],
      ['c5_slip_s3', 'c5_ev_arrow'],
    ];
    for (const [a, b] of allPairs) {
      s = clash(s, a, b);
      expect(s.cutscene?.outcome).toBe('hit');
    }
    expect(s.usedRuleIds.length).toBe(9);
    expect(s.npcs.every((n) => n.confessed)).toBe(true);
    const perfect = resolveVerdict(s, {
      c5_f1: 'c5_f1_truth',
      c5_f2: 'c5_f2_truth',
      c5_f3: 'c5_f3_truth',
      c5_f4: 'c5_f4_truth',
    });
    expect(perfect.ending?.grade).toBe('甲上 · 纤毫毕现');
    expect(perfect.ending?.coveragePct).toBe(100);
  });

  it('支持全部 5 种结局（真相/曲笔/替罪/封存/残卷）', () => {
    let s = start5();
    s = clash(s, 'c5_slip_y3', 'c5_ev_arrow');
    s = clash(s, 'c5_slip_c1', 'c5_ev_stele');
    s = clash(s, 'c5_slip_c2', 'c5_slip_y3');
    s = clash(s, 'c5_slip_y4', 'c5_ev_edict');
    s = clash(s, 'c5_slip_s4', 'c5_ev_edict');

    const truth = resolveVerdict(s, {
      c5_f1: 'c5_f1_truth',
      c5_f2: 'c5_f2_truth',
      c5_f3: 'c5_f3_truth',
      c5_f4: 'c5_f4_truth',
    });
    expect(truth.ending?.id).toBe('truth');

    const curved = resolveVerdict(s, {
      c5_f1: 'c5_f1_official',
      c5_f2: 'c5_f2_official',
      c5_f3: 'c5_f3_official',
      c5_f4: 'c5_f4_official',
    });
    expect(curved.ending?.id).toBe('curved');

    const scapegoat = resolveVerdict(s, {
      c5_f1: 'c5_f1_truth',
      c5_f2: 'c5_f2_truth',
      c5_f3: 'c5_f3_scapegoat',
      c5_f4: 'doubt',
    });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    const sealed = resolveVerdict(start5(), {
      c5_f1: 'doubt',
      c5_f2: 'doubt',
      c5_f3: 'doubt',
      c5_f4: 'doubt',
    });
    expect(sealed.ending?.id).toBe('sealed');

    const partial = resolveVerdict(s, {
      c5_f1: 'c5_f1_truth',
      c5_f2: 'c5_f2_truth',
      c5_f3: 'doubt',
      c5_f4: 'doubt',
    });
    expect(partial.ending?.id).toBe('partial');
  });

  it('校验卷宗伍全部 c5_ 美术键、BGM 主题与 50 条预录语音映射（含路线 B 假改口）100% 齐备', () => {
    expect(XUANWUMEN_CASE.bgmTheme).toBe('changan-dawn');

    // 美术键（封面 + 3 开场 + 4 时辰 + 3x4 表情 + 4 关联人物 + 3 物证 + 5 结局 = 32 张）
    const artKeys = new Set<string>();
    if (XUANWUMEN_CASE.backdropKey) artKeys.add(XUANWUMEN_CASE.backdropKey);
    XUANWUMEN_CASE.openingShots.forEach((o) => artKeys.add(o.artKey));
    XUANWUMEN_CASE.timeSlots.forEach((t) => artKeys.add(t.artKey));
    XUANWUMEN_CASE.npcs.forEach((n) => {
      for (const m of ['calm', 'guarded', 'sweating', 'broken']) artKeys.add(`${n.portraitKey}_${m}`);
    });
    (XUANWUMEN_CASE.relatedFigures ?? []).forEach((r) => artKeys.add(r.portraitKey));
    XUANWUMEN_CASE.evidences.forEach((e) => artKeys.add(e.artKey));
    Object.values(XUANWUMEN_CASE.endings).forEach((e) => artKeys.add(e.artKey));
    expect(artKeys.size).toBe(32);
    for (const k of artKeys) {
      expect(k.startsWith('c5_'), `artKey ${k} must start with c5_`).toBe(true);
    }

    // 全部 50 条语音（含 3 条路线 B 假改口，locked 复用 miss，省略 briefing 与 repeat）
    const resolvedUrls = new Set<string>();
    const assertVoice = (url: string | null, label: string) => {
      expect(url, `missing voice map for ${label}`).toMatch(/^\/audio\/voice\/c5_.+\.mp3$/);
      resolvedUrls.add(url!);
    };

    for (const slip of XUANWUMEN_CASE.slips) {
      if (slip.locked) continue;
      assertVoice(voiceEngine.resolveStaticUrl({ npcId: slip.npcId, text: slip.originalText }), slip.id);
    }
    for (const npc of XUANWUMEN_CASE.npcs) {
      if (npc.secretUnlockText) {
        assertVoice(voiceEngine.resolveStaticUrl({ npcId: npc.id, text: npc.secretUnlockText }), `${npc.id}:secret`);
      }
      for (const kind of ['confess', 'miss', 'locked']) {
        assertVoice(
          voiceEngine.resolveStaticUrl({ npcId: npc.id, text: '', cutsceneKey: `xuanwumen:${kind}:${npc.id}` }),
          `cut:${kind}:${npc.id}`
        );
      }
      expect(voiceEngine.resolveStaticUrl({ npcId: npc.id, text: '', cutsceneKey: `xuanwumen:repeat:${npc.id}` })).toBeNull();
    }
    for (const rule of XUANWUMEN_CASE.contradictions) {
      assertVoice(voiceEngine.resolveStaticUrl({ npcId: rule.speakerNpcId, text: rule.newText }), `rev:${rule.id}`);
      assertVoice(
        voiceEngine.resolveStaticUrl({ npcId: rule.speakerNpcId, text: '', cutsceneKey: `xuanwumen:rule:${rule.id}` }),
        `cut:rule:${rule.id}`
      );
      if (rule.bluff) {
        assertVoice(voiceEngine.resolveStaticUrl({ npcId: rule.speakerNpcId, text: rule.bluff.newText }), `bluffCard:${rule.id}`);
        assertVoice(
          voiceEngine.resolveStaticUrl({ npcId: rule.speakerNpcId, text: '', cutsceneKey: `xuanwumen:bluff:${rule.id}` }),
          `bluffCut:${rule.id}`
        );
      }
    }
    for (const ev of XUANWUMEN_CASE.evidences) {
      assertVoice(voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: `${ev.title}。${ev.detail}` }), ev.id);
    }
    for (let i = 0; i < 3; i++) {
      assertVoice(voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: '', cutsceneKey: `xuanwumen:opening:${i}` }), `open:${i}`);
    }
    expect(voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: '', cutsceneKey: 'xuanwumen:briefing' })).toBeNull();
    for (const eid of Object.keys(XUANWUMEN_CASE.endings)) {
      assertVoice(voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: '', cutsceneKey: `xuanwumen:ending:${eid}` }), `end:${eid}`);
    }
    expect(resolvedUrls.size).toBe(50);
  });
});

const start7 = (): GameState => ({ ...createInitialGameState(FENGBOTING_CASE), phase: 'playing' });

describe('《风波亭狱案》卷宗柒对局闭环与三人防线校验', () => {
  it('必须审透王俊、万俟卨与周三畏三人防线方可查实全部 4 项疑点，4 破得甲中、≥6 破得甲上', () => {
    let s = start7();
    // 1. 王俊 × 首告状朱改底稿 -> 解锁 c7_f1_truth 并反咬万俟卨
    s = clash(s, 'c7_slip_w1', 'c7_ev_draft');
    expect(factStatus(s, 'c7_f1')).toBe('proven');
    expect(s.npcs.find((n) => n.id === 'moqi')!.guard).toBeLessThanOrEqual(40);

    // 2. 万俟卨 × 狱籍血供与淮西御札 -> 解锁 c7_f3_truth 并反咬周三畏，压松周三畏口风交出密札抄本（但不白送 c7_f4_truth）
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    const zhou = s.npcs.find((n) => n.id === 'zhou')!;
    expect(zhou.guard).toBeLessThanOrEqual(40);
    expect(zhou.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'c7_slip_z4_secret')?.locked).toBe(false);
    expect(factStatus(s, 'c7_f3')).toBe('proven');
    expect(factStatus(s, 'c7_f4')).toBe('open'); // 未亲审周三畏前不白送 f4

    // 3. 亲审周三畏：十月未见驳议 × 密札抄本 -> 解锁 c7_f2_truth
    s = clash(s, 'c7_slip_z2', 'c7_slip_z4_secret');
    expect(factStatus(s, 'c7_f2')).toBe('proven');
    expect(factStatus(s, 'c7_f4')).toBe('open');

    // 4. 亲审周三畏：十一月狱籍签押 × 狱籍血供 -> 压穿周三畏心理防线崩溃招供，解锁 c7_f4_truth
    s = clash(s, 'c7_slip_z3', 'c7_ev_torture');
    expect(s.npcs.find((n) => n.id === 'zhou')!.confessed).toBe(true);
    expect(factStatus(s, 'c7_f4')).toBe('proven');
    expect(FENGBOTING_CASE.facts.every((f) => factStatus(s, f.id) === 'proven')).toBe(true);

    // 仅勘破 4/9 处疑窦直接结案 -> 甲中 · 实录得要
    const fastEnd = resolveVerdict(s, {
      c7_f1: 'c7_f1_truth',
      c7_f2: 'c7_f2_truth',
      c7_f3: 'c7_f3_truth',
      c7_f4: 'c7_f4_truth',
    });
    expect(fastEnd.ending?.id).toBe('truth');
    expect(fastEnd.ending?.grade).toBe('甲中 · 实录得要');

    // 再勘破 2 处（含修复后的 w4 × 东厢密札）达到 6/9 -> 甲上 · 铁笔直书
    s = clash(s, 'c7_slip_m4', 'c7_ev_slip');
    s = clash(s, 'c7_slip_w4', 'c7_ev_slip');
    expect(s.usedRuleIds).toContain('c7-wang-w2-slip');
    const end = resolveVerdict(s, {
      c7_f1: 'c7_f1_truth',
      c7_f2: 'c7_f2_truth',
      c7_f3: 'c7_f3_truth',
      c7_f4: 'c7_f4_truth',
    });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.truthCount).toBe(4);
    expect(end.ending?.rulesCleared).toBe(6);
    expect(end.ending?.grade).toBe('甲上 · 铁笔直书');
  });

  it('支持连锁规则 c7-moqi-draft、双路径解锁密档以及 5 种结局（真相/曲笔/替罪/封存/残卷）全部可达', () => {
    // 未先戳穿王俊前，c7-moqi-draft 不会误触发
    const blocked = clash(start7(), 'c7_slip_m1', 'c7_slip_w1');
    expect(blocked.cutscene?.outcome).toBe('miss');

    // 经东厢密札路径也可独立解锁周三畏密档并走通密档连锁 c7-zhou-z2-secret
    let s = start7();
    s = clash(s, 'c7_slip_w1', 'c7_ev_draft');
    s = clash(s, 'c7_slip_m1', 'c7_slip_w1');
    expect(s.usedRuleIds).toContain('c7-moqi-draft');
    s = clash(s, 'c7_slip_m4', 'c7_ev_slip');
    expect(s.npcs.find((n) => n.id === 'zhou')!.secretUnlocked).toBe(true);
    s = clash(s, 'c7_slip_z2', 'c7_slip_z4_secret');
    expect(s.usedRuleIds).toContain('c7-zhou-z2-secret');
    expect(factStatus(s, 'c7_f2')).toBe('proven');

    // 曲笔定本（罗生门结局）
    const curved = resolveVerdict(s, {
      c7_f1: 'c7_f1_official',
      c7_f2: 'c7_f2_official',
      c7_f3: 'c7_f3_official',
      c7_f4: 'c7_f4_official',
    });
    expect(curved.ending?.id).toBe('curved');

    // 孤臣代过（替罪羊）
    const scapegoat = resolveVerdict(s, {
      c7_f1: 'c7_f1_truth',
      c7_f2: 'c7_f2_truth',
      c7_f3: 'c7_f3_scapegoat',
      c7_f4: 'doubt',
    });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    // 疑案封存
    const sealed = resolveVerdict(start7(), {
      c7_f1: 'doubt',
      c7_f2: 'doubt',
      c7_f3: 'doubt',
      c7_f4: 'doubt',
    });
    expect(sealed.ending?.id).toBe('sealed');

    // 残卷存真（部分真相）
    const partial = resolveVerdict(s, {
      c7_f1: 'c7_f1_truth',
      c7_f2: 'c7_f2_truth',
      c7_f3: 'doubt',
      c7_f4: 'c7_f4_official',
    });
    expect(partial.ending?.id).toBe('partial');
  });
});

const start4 = (): GameState => ({ ...createInitialGameState(SHAQIU_CASE), phase: 'playing' });

describe('《沙丘之谋》卷宗肆对局闭环与无死局校验', () => {
  it('破赵高假改口并触发反咬解锁胡亥袖中密档，审透三人防线且 4/4 达成“铁笔直书”甲上结局', () => {
    let s = start4();
    expect(s.candles).toBe(10);
    expect(SHAQIU_CASE.facts.every((f) => factStatus(s, f.id) === 'open')).toBe(true);

    // 连环前置校验：未先让赵高甩锅前，c4_slip_h1 × c4_slip_z1 不会触发
    const premature = clash(start4(), 'c4_slip_h1', 'c4_slip_z1');
    expect(premature.cutscene?.outcome).toBe('miss');

    // 1. 先审李斯（陛下静养）× 行宫驿簿与鲍鱼采买单 -> 解锁 c4_f2_truth
    s = clash(s, 'c4_slip_l2', 'c4_ev_fish');
    expect(factStatus(s, 'c4_f2')).toBe('proven');

    // 2. 赵高两轮硬逼破假改口门槛（z1 × 封泥 -> bluff；z4 × 伪诏 -> bluff；回头免费击穿 z1 -> 反咬解锁胡亥密档）
    s = clash(s, 'c4_slip_z1', 'c4_ev_seal');
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'c4_slip_z4', 'c4_ev_edict');
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'c4_slip_z1', 'c4_ev_seal');
    expect(s.cutscene?.outcome).toBe('hit');
    const huhai = s.npcs.find((n) => n.id === 'huhai')!;
    expect(huhai.guard).toBeLessThanOrEqual(40);
    expect(huhai.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'c4_slip_h4_secret')?.locked).toBe(false);
    expect(factStatus(s, 'c4_f1')).toBe('proven');
    expect(factStatus(s, 'c4_f3')).toBe('open'); // 密档不白送真相

    // 3. 免费击穿赵高 z4 × 伪诏 -> 赵高破绽冲破 75 招供，解锁 c4_f3_scapegoat
    s = clash(s, 'c4_slip_z4', 'c4_ev_edict');
    expect(s.npcs.find((n) => n.id === 'zhao')!.confessed).toBe(true);
    expect(factStatus(s, 'c4_f3')).toBe('claims');

    // 4. 审胡亥（连锁 + 伪诏）-> 破防招供解锁 c4_f3_truth
    s = clash(s, 'c4_slip_h1', 'c4_slip_z1');
    expect(s.usedRuleIds).toContain('c4-huhai-z1');
    expect(factStatus(s, 'c4_f3')).toBe('proven');
    s = clash(s, 'c4_slip_h3', 'c4_ev_edict');
    expect(s.npcs.find((n) => n.id === 'huhai')!.confessed).toBe(true);

    // 5. 审李斯密档 -> 解锁 c4_f4_truth 且李斯招供，达第 6 处疑窦
    s = clash(s, 'c4_slip_l3', 'c4_slip_h4_secret');
    expect(s.npcs.find((n) => n.id === 'lisi')!.confessed).toBe(true);
    expect(factStatus(s, 'c4_f4')).toBe('proven');
    expect(SHAQIU_CASE.facts.every((f) => factStatus(s, f.id) === 'proven')).toBe(true);

    const end = resolveVerdict(s, {
      c4_f1: 'c4_f1_truth',
      c4_f2: 'c4_f2_truth',
      c4_f3: 'c4_f3_truth',
      c4_f4: 'c4_f4_truth',
    });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.truthCount).toBe(4);
    expect(end.ending?.grade).toContain('甲上');

    const share = buildShareText(end);
    expect(share).toContain('卷宗肆《沙丘之谋》');
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).toContain('还原 4/4');
    expect(share).not.toContain('赵高');
    expect(share).not.toContain('鲍鱼');
  });

  it('双保险解锁密档且全部 5 种结局（真相/曲笔/替罪/封存/残卷）均可达', () => {
    // 备选路径：先用驿簿击穿赵高 z3，再用伪诏竹简戳穿赵高 z4，同样反咬胡亥解锁密档
    let alt = start4();
    alt = clash(alt, 'c4_slip_z3', 'c4_ev_fish');
    alt = clash(alt, 'c4_slip_z4', 'c4_ev_edict');
    expect(alt.npcs.find((n) => n.id === 'huhai')!.secretUnlocked).toBe(true);

    let s = alt;
    s = clash(s, 'c4_slip_l2', 'c4_ev_fish');

    // 曲笔定本（罗生门结局）
    const curved = resolveVerdict(s, {
      c4_f1: 'c4_f1_official',
      c4_f2: 'c4_f2_official',
      c4_f3: 'c4_f3_official',
      c4_f4: 'c4_f4_official',
    });
    expect(curved.ending?.id).toBe('curved');

    // 幼主代过（替罪羊结局）
    const scapegoat = resolveVerdict(s, {
      c4_f1: 'c4_f1_truth',
      c4_f2: 'c4_f2_truth',
      c4_f3: 'c4_f3_scapegoat',
      c4_f4: 'doubt',
    });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    // 沙丘成谜（封存结局）
    const sealed = resolveVerdict(start4(), {
      c4_f1: 'doubt',
      c4_f2: 'doubt',
      c4_f3: 'doubt',
      c4_f4: 'doubt',
    });
    expect(sealed.ending?.id).toBe('sealed');
    expect(sealed.ending?.truthCount).toBe(0);

    // 残卷存真（部分真相结局）
    const partial = resolveVerdict(s, {
      c4_f1: 'c4_f1_truth',
      c4_f2: 'c4_f2_truth',
      c4_f3: 'doubt',
      c4_f4: 'doubt',
    });
    expect(partial.ending?.id).toBe('partial');
    expect(partial.ending?.truthCount).toBe(2);
  });
});

const start6 = (): GameState => ({ ...createInitialGameState(GANLU_CASE), phase: 'playing' });

describe('《甘露之变》卷宗陆 对局与三人防线无死局闭环', () => {
  it('双通道反咬均可解锁仇士良密录，须审透三人防线且勘破 ≥6 处达成甲上铁笔直书真结局', () => {
    let s = start6();
    // 1. 审韩约：石榴树蜜浆 -> 解锁 f1 并反咬砸穿舒元舆口风（55 -> 25）
    s = clash(s, 'c6_slip_h1', 'c6_ev_dew');
    expect(factStatus(s, 'c6_f1')).toBe('proven');
    expect(s.usedRuleIds).toContain('c6-han-dew');

    // 2. 审舒元舆：密约残笺 -> 口风已破一击击穿，解锁 f3 并反咬砸穿仇士良口风（60 -> 30）逼出密录（但不白送 f2）
    s = clash(s, 'c6_slip_s1', 'c6_ev_dew');
    const qiu = s.npcs.find((n) => n.id === 'qiu')!;
    expect(qiu.guard).toBeLessThanOrEqual(40);
    expect(qiu.secretUnlocked).toBe(true);
    expect(s.slips.find((x) => x.id === 'c6_slip_q4_secret')?.locked).toBe(false);
    expect(factStatus(s, 'c6_f3')).toBe('proven');
    expect(factStatus(s, 'c6_f2')).toBe('open');

    // 3. 审仇士良：劈裂软舆帷角 -> 口风已破一击击穿，解锁 f2 与替罪羊版本
    s = clash(s, 'c6_slip_q3', 'c6_ev_armor');
    expect(factStatus(s, 'c6_f2')).toBe('proven');

    // 4. 审仇士良：王涯血渍供状 -> 口风已破一击击穿，解锁 f4
    s = clash(s, 'c6_slip_q2', 'c6_ev_confession');
    expect(factStatus(s, 'c6_f4')).toBe('proven');

    // 5~6. 补勘 2 处支线矛盾达 6/9 -> 甲上
    s = clash(s, 'c6_slip_h2', 'c6_ev_armor');
    s = clash(s, 'c6_slip_s2', 'c6_slip_h1');

    expect(GANLU_CASE.facts.every((f) => factStatus(s, f.id) === 'proven')).toBe(true);
    const res = resolveVerdict(s, {
      c6_f1: 'c6_f1_truth',
      c6_f2: 'c6_f2_truth',
      c6_f3: 'c6_f3_truth',
      c6_f4: 'c6_f4_truth',
    });
    expect(res.ending?.id).toBe('truth');
    expect(res.ending?.truthCount).toBe(4);
    expect(res.ending?.grade).toBe('甲上 · 铁笔直书');

    const share = buildShareText(res);
    expect(share).toContain('卷宗陆《甘露之变》');
    expect(share).toContain('🟩🟩🟩🟩');
    expect(share).not.toContain('王涯');
    expect(share).not.toContain('仇士良');

    // 验证韩约反咬仇士良的第二通道同样可解锁密录
    const sB = clash(start6(), 'c6_slip_h2', 'c6_ev_armor');
    expect(sB.npcs.find((n) => n.id === 'qiu')!.secretUnlocked).toBe(true);
    expect(sB.slips.find((x) => x.id === 'c6_slip_q4_secret')?.locked).toBe(false);
  });

  it('全部 9 条连环矛盾规则均可正常触发，且 5 种结局（真相/曲笔/替罪/封存/残卷）全部可达', () => {
    let s = start6();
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
    expect(s.unlockedVersionIds).toContain('c6_f3_scapegoat');

    const curved = resolveVerdict(s, {
      c6_f1: 'c6_f1_official',
      c6_f2: 'c6_f2_official',
      c6_f3: 'c6_f3_official',
      c6_f4: 'c6_f4_official',
    });
    expect(curved.ending?.id).toBe('curved');

    const scapegoat = resolveVerdict(s, {
      c6_f1: 'c6_f1_truth',
      c6_f2: 'c6_f2_truth',
      c6_f3: 'c6_f3_scapegoat',
      c6_f4: 'doubt',
    });
    expect(scapegoat.ending?.id).toBe('scapegoat');

    const sealed = resolveVerdict(start6(), {
      c6_f1: 'doubt',
      c6_f2: 'doubt',
      c6_f3: 'doubt',
      c6_f4: 'doubt',
    });
    expect(sealed.ending?.id).toBe('sealed');

    const partial = resolveVerdict(s, {
      c6_f1: 'c6_f1_truth',
      c6_f2: 'c6_f2_truth',
      c6_f3: 'doubt',
      c6_f4: 'doubt',
    });
    expect(partial.ending?.id).toBe('partial');
  });
});
