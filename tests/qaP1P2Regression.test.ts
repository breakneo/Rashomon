/**
 * 《羅生門》双端 QA 全量 P1 + P2 打包修复（Item #119 / NEO-81 & NEO-82）自动化回归守卫
 */
import { describe, expect, it } from 'vitest';
import { PLAYABLE_CASES } from '../src/cases';
import { ZHUYING_CASE } from '../src/cases/zhuying';
import { YANGNAIWU_CASE } from '../src/cases/yangnaiwu';
import { KONGYIN_CASE } from '../src/cases/kongyin';
import { WUPENJI_CASE } from '../src/cases/wupenji';
import { SHENXIAOXIA_CASE } from '../src/cases/shenxiaoxia';
import { GAOPINGLING_CASE } from '../src/cases/gaopingling';
import { DINGYOU_CASE } from '../src/cases/dingyou';
import { CIMA_CASE } from '../src/cases/cima';
import {
  applyClash,
  buildLocalProposal,
  canBreakSilenceByAccuse,
  createInitialGameState,
  factStatus,
  findRule,
  formatSlipReplySnippet,
  isNpcSilentLocked,
  previewClash,
  resolveVerdict,
  sanitizeDialogueDisplay,
  stripOuterPairedQuotes,
} from '../src/engine/gameReducer';
import { assembleChronicle, resolveEndingRedGloss } from '../src/engine/chronicle';
import { buildCrosstalk } from '../src/engine/crosstalk';
import {
  applyReverseTurn,
  buildReverseChallenges,
  createReverseState,
  evaluateReverseTurnLocal,
} from '../src/engine/reverseMode';
import { resolveInitialMasterVolume, soundEngine } from '../src/audio/soundEngine';
import {
  buildSessionCheckpoint,
  clearActiveSession,
  hasMeaningfulProgress,
  loadActiveSession,
  restoreGameStateFromCheckpoint,
  saveActiveSession,
} from '../src/services/sessionCheckpointStore';
import type { CaseDefinition, GameState } from '../src/engine/types';

function startCase(caseDef: CaseDefinition): GameState {
  return { ...createInitialGameState(caseDef), phase: 'playing' };
}

function clashPair(state: GameState, a: string, b: string): GameState {
  const proposal = buildLocalProposal(state, a, b);
  return applyClash(state, a, b, proposal, '');
}

async function readTextRel(relPath: string): Promise<string> {
  const fsModuleName = 'node:fs';
  const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
    readFileSync: (p: URL, enc: 'utf8') => string;
  };
  return fsMod.readFileSync(new URL(relPath, import.meta.url), 'utf8');
}

describe('P1-2：招供阈值不再吞掉当前规则与后续同卡连锁专属改口词', () => {
  it('《杨乃武与小白菜》刘锡彤突破 65 招供后，当次与后续同卡连锁均保留专属改口词且绝不重复招供独白', () => {
    let s = startCase(YANGNAIWU_CASE);
    // 先踩两次假改口把刘锡彤破绽推至 50（20 + 15 + 15）
    s = clashPair(s, 'ynw_slip_l2', 'ynw_ev_pharmacy');
    s = clashPair(s, 'ynw_slip_l3', 'ynw_ev_torture');
    expect(s.npcs.find((n) => n.id === 'liuxitong')!.crack).toBe(50);
    expect(s.npcs.find((n) => n.id === 'liuxitong')!.confessed).toBe(false);

    // 第三次命中 ynw-liu-pharmacy，破绽 50 -> 80 >= 65 首次招供
    s = clashPair(s, 'ynw_slip_l2', 'ynw_ev_pharmacy');
    const liu = s.npcs.find((n) => n.id === 'liuxitong')!;
    const rulePharmacy = YANGNAIWU_CASE.contradictions.find((r) => r.id === 'ynw-liu-pharmacy')!;
    expect(liu.confessed).toBe(true);
    // 当次对话必须是该规则专属回复，而非通用 confessText
    expect(s.cutscene?.dialogue).toBe(rulePharmacy.fallbackDialogue);
    expect(s.cutscene?.dialogue).not.toBe(liu.confessText);
    // 首次跨越招供阈值时独立附带 confessDialogue
    expect(s.cutscene?.confessDialogue).toBe(liu.confessText);

    // 后续再触发同卡连锁 ynw-liu-l2-autopsy（白骨无毒反杀另处买毒）：必须展示该规则专属台词，且不再重复 confessDialogue
    s = clashPair(s, 'ynw_slip_l2', 'ynw_ev_autopsy');
    const ruleAutopsy = YANGNAIWU_CASE.contradictions.find((r) => r.id === 'ynw-liu-l2-autopsy')!;
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.ruleId).toBe('ynw-liu-l2-autopsy');
    expect(s.cutscene?.dialogue).toBe(ruleAutopsy.fallbackDialogue);
    expect(s.cutscene?.dialogue).not.toBe(liu.confessText);
    expect(s.cutscene?.confessDialogue).toBeUndefined();

    // 再次命中 ynw-liu-torture：同样只展示酷刑专属台词，不重播招供
    s = clashPair(s, 'ynw_slip_l3', 'ynw_ev_torture');
    const ruleTorture = YANGNAIWU_CASE.contradictions.find((r) => r.id === 'ynw-liu-torture')!;
    expect(s.cutscene?.dialogue).toBe(ruleTorture.fallbackDialogue);
    expect(s.cutscene?.confessDialogue).toBeUndefined();
  });

  it('《烛影斧声》王继恩突破 65 招供后对质柱斧，仍展示柱斧专属台词而非通用传召德芳招供词', () => {
    let s = startCase(ZHUYING_CASE);
    s = clashPair(s, 'j3', 'ev-axe'); // 解锁 c-wang-axe 前置并压低王继恩口风
    s = clashPair(s, 'w3', 'ev-edict'); // 命中王继恩，破绽上升
    s = clashPair(s, 's2', 'w1'); // 命中王继恩，确保突破 65 招供
    const wang = s.npcs.find((n) => n.id === 'wang')!;
    expect(wang.confessed).toBe(true);

    // 再对质柱斧规则 c-wang-axe
    const axeRule = ZHUYING_CASE.contradictions.find((r) => r.id === 'c-wang-axe')!;
    s = clashPair(s, 'w2', 'j3');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.dialogue).toBe(axeRule.fallbackDialogue);
    expect(s.cutscene?.dialogue).not.toBe(wang.confessText);
    expect(s.cutscene?.confessedNpcId).not.toBe('wang');
    expect(s.cutscene?.confessDialogue).not.toBe(wang.confessText);
  });
});

describe('P1-6：问偏拒答不污染证词卡，摘要与对话清洗零双引号乱码/零舞台指示', () => {
  it('问偏（miss）绝不写入涉事证词卡的 lastReply', () => {
    let s = startCase(YANGNAIWU_CASE);
    s = clashPair(s, 'ynw_slip_x2', 'ynw_ev_torture');
    expect(s.cutscene?.outcome).toBe('miss');
    expect(s.slips.find((x) => x.id === 'ynw_slip_x2')!.lastReply).toBeUndefined();
  });

  it('sanitizeDialogueDisplay 与 formatSlipReplySnippet 彻底消灭 ““、。”…” 及行首括号舞台指示', () => {
    const dirty1 = '“（双膝软跪，颤手指着刘锡彤）海会寺白骨雪白无毒，小的招了！”';
    expect(sanitizeDialogueDisplay(dirty1)).toBe('海会寺白骨雪白无毒，小的招了！');
    const snip1 = formatSlipReplySnippet(dirty1, 30);
    expect(snip1).not.toContain('““');
    expect(snip1).not.toContain('”…”');
    expect(snip1).not.toContain('（');
    expect(snip1.startsWith('“')).toBe(true);
    expect(snip1.endsWith('”')).toBe(true);

    const dirty2 = '沈祥：“小的真没洗针。”';
    const snip2 = formatSlipReplySnippet(dirty2, 30);
    expect(snip2).toBe('“小的真没洗针。”');
    expect(snip2).not.toContain('”…”');
  });
});

describe('P1-F & P1-G：结局朱批与评定等级严格一致 + 旁听插嘴全时辰通顺', () => {
  it('全 32 卷非 truth 结局（sealed/curved/scapegoat/partial）绝不盖「平反/昭雪/准奏」等正面朱批', () => {
    const positiveGlossRe = /平反|昭雪|准奏|悉准|平反极当/;
    const nonTruthEndings = ['sealed', 'curved', 'scapegoat', 'partial'] as const;

    for (const c of Object.values(PLAYABLE_CASES)) {
      // 1) 真实对局：0 查证全选官方口径 -> 必为 sealed 且红批为「存疑候勘」
      const s0 = startCase(c);
      const officialChoices: Record<string, string> = {};
      for (const f of c.facts) {
        const off = f.versions.find((v) => v.isOfficial) ?? f.versions[0];
        officialChoices[f.id] = off.id;
      }
      const endedSealed = resolveVerdict(s0, officialChoices);
      expect(endedSealed.ending?.id).toBe('sealed');
      const docSealed = assembleChronicle(endedSealed);
      if (docSealed.material.id === 'ming' || docSealed.material.id === 'qing') {
        expect(docSealed.redGloss).toBe('存疑候勘');
      }
      expect(docSealed.redGloss).not.toMatch(positiveGlossRe);

      // 2) 直接校验所有非 truth 结局映射
      for (const eid of nonTruthEndings) {
        const g = resolveEndingRedGloss(eid, 'ming', '着即平反');
        expect(g).toBeTruthy();
        expect(g).not.toMatch(positiveGlossRe);
      }
    }

    // truth 结局保留原专属正面朱批
    expect(resolveEndingRedGloss('truth', 'ming', '着即平反')).toBe('着即平反');
    expect(resolveEndingRedGloss('truth', 'qing', '着即昭雪')).toBe('着即昭雪');
  });

  it('三方插嘴模板不含硬编码「当夜」，避免白昼行刺/午间验尸违和', async () => {
    const src = await readTextRel('../src/engine/crosstalk.ts');
    expect(src).not.toContain('当夜');

    const s = clashPair(startCase(CIMA_CASE), 'cm_slip_z3', 'cm_ev_blade');
    const ev = buildCrosstalk(s, s.cutscene!);
    if (ev) expect(ev.line).not.toContain('当夜');
  });
});

describe('Part B（P1-1 / P1-B / P1-D / P1-8 / P1-A）：7 卷四/五阶数据、逻辑与文案品控铁律', () => {
  const TARGET_7: CaseDefinition[] = [
    YANGNAIWU_CASE,
    KONGYIN_CASE,
    WUPENJI_CASE,
    SHENXIAOXIA_CASE,
    GAOPINGLING_CASE,
    DINGYOU_CASE,
    CIMA_CASE,
  ];

  it('P1-1：杨乃武与沈小霞的 unlockFacts 严格语义对齐（不验药铺解酷刑、不验松云斋解南驿调包）', () => {
    // 杨乃武：单打 ynw-liu-pharmacy（先破刘锡彤口风不使其招供）-> 解 ynw_f2 而绝不解 ynw_f3
    let sYnw = startCase(YANGNAIWU_CASE);
    sYnw = clashPair(sYnw, 'ynw_slip_x1', 'ynw_ev_autopsy'); // 压低刘锡彤口风 60->30（破绽 20）
    sYnw = clashPair(sYnw, 'ynw_slip_l2', 'ynw_ev_pharmacy'); // 刘锡彤破绽 20->50（未招供）
    expect(sYnw.npcs.find((n) => n.id === 'liuxitong')!.confessed).toBe(false);
    expect(factStatus(sYnw, 'ynw_f2')).toBe('proven');
    expect(factStatus(sYnw, 'ynw_f3')).toBe('open');

    // ynw-cai-c1-x1 -> 解 ynw_f1 而非 ynw_f2；ynw-liu-l2-autopsy -> 解 ynw_f1_scapegoat 而非 ynw_f3
    expect(YANGNAIWU_CASE.contradictions.find((r) => r.id === 'ynw-cai-c1-x1')!.unlockFacts).toEqual(['ynw_f1_truth']);
    expect(YANGNAIWU_CASE.contradictions.find((r) => r.id === 'ynw-liu-l2-autopsy')!.unlockFacts).toEqual([
      'ynw_f1_scapegoat',
    ]);

    // 沈小霞：松云斋见面 / 验棺转送 / 密牌赴京均不提前越权解出 f1/f2
    expect(SHENXIAOXIA_CASE.contradictions.find((r) => r.id === 'sxx-zhang-q3-j1')!.unlockFacts).toEqual([]);
    expect(SHENXIAOXIA_CASE.contradictions.find((r) => r.id === 'sxx-zhou-w2-q4')!.unlockFacts).toEqual([]);
    expect(SHENXIAOXIA_CASE.contradictions.find((r) => r.id === 'sxx-zhou-w3-q3')!.unlockFacts).toEqual([]);
  });

  it('P1-B：3 处玩家高频自然直觉组合全部顺畅命中（不再判问偏空耗烛火）', () => {
    // 1) 《高平陵洛水盟》程熙·甲午寅时(gpl_slip_c1) × 桓范·甲午寅时(gpl_slip_h1)
    const sGpl = startCase(GAOPINGLING_CASE);
    expect(findRule(sGpl, 'gpl_slip_c1', 'gpl_slip_h1')?.id).toBe('gpl-cheng-c2-h1');
    expect(previewClash(sGpl, 'gpl_slip_c1', 'gpl_slip_h1').outcome).toBe('hit');

    // 2) 《江南丁酉科场案》陆澄·八月十二(dyk_slip_l2) × 贡院关防印簿(dyk_ev_seal)
    const sDyk = startCase(DINGYOU_CASE);
    expect(findRule(sDyk, 'dyk_slip_l2', 'dyk_ev_seal')?.id).toBe('dyk-lu-bill');
    expect(previewClash(sDyk, 'dyk_slip_l2', 'dyk_ev_seal').outcome).toBe('hit');

    // 3) 《杨乃武与小白菜》沈彩泉·仓前药铺(ynw_slip_c2) × 爱仁堂十月真底账密档(ynw_slip_c4_secret)
    let sYnw = startCase(YANGNAIWU_CASE);
    sYnw = clashPair(sYnw, 'ynw_slip_x3', 'ynw_slip_l1'); // 解锁沈彩泉密档并压低其口风至 30
    expect(sYnw.npcs.find((n) => n.id === 'shencaiquan')!.secretUnlocked).toBe(true);
    expect(findRule(sYnw, 'ynw_slip_c2', 'ynw_slip_c4_secret')?.id).toBe('ynw-cai-pharmacy');
    expect(previewClash(sYnw, 'ynw_slip_c2', 'ynw_slip_c4_secret').outcome).toBe('hit');
  });

  it('P1-D / P1-8 / P1-A / P1-6：7 卷精炼文案、零 AI 画图服装提示词、零 + 号、零外层引号/舞台指示、零未解锁密档剧透', () => {
    const spoilerRe =
      /缝在铁甲里留了下来|原帛与手简既已摊在|抄进靴底小册|靴底对勘小册既已呈堂|缝在官靴夹底交上来|官靴夹底的撤防回执和封口密笺既已呈上|缝在棉袄里交上来|棉袄夹层里的密札和真底账既已呈堂|抄进了秘录|袖囊秘录既已呈堂|亲览了画筒暗管中的严府密札|嫁妆夹底的染药残绢和融银暗账都呈上|才偷藏那角蓝布和暗账在妆匣夹底/;

    for (const c of TARGET_7) {
      expect(c.mission.length, `${c.id}.mission too long`).toBeLessThanOrEqual(28);
      expect((c.briefingSummary ?? '').length, `${c.id}.briefingSummary too long`).toBeLessThanOrEqual(185);

      for (const ts of c.timeSlots) {
        expect(ts.label.length, `${c.id} timeSlot.label too long: ${ts.label}`).toBeLessThanOrEqual(10);
        expect(ts.clock.length, `${c.id} timeSlot.clock too long: ${ts.clock}`).toBeLessThanOrEqual(10);
      }

      for (const npc of c.npcs) {
        expect(npc.shortDesc.length, `${c.id}.${npc.id}.shortDesc too long`).toBeLessThanOrEqual(45);
        expect(npc.shortDesc, `${c.id}.${npc.id}.shortDesc has clothing prompt`).not.toMatch(
          /身着|身披|穿.*袍|穿.*服|戴.*帽|束.*巾|佩朝珠/
        );
        expect(npc.confessText, `${c.id}.${npc.id}.confessText leaks locked secret`).not.toMatch(spoilerRe);
      }

      for (const ev of c.evidences) {
        expect(ev.shortLabel, `${c.id}.${ev.id}.shortLabel contains +`).not.toContain('+');
      }

      for (const sl of c.slips) {
        expect(sl.summary.length, `${c.id}.${sl.id}.summary too long`).toBeLessThanOrEqual(30);
      }

      const spokenFields = [
        ...c.slips.map((s) => s.originalText),
        ...c.npcs.flatMap((n) => [n.confessText, n.secretUnlockText].filter(Boolean) as string[]),
        ...c.contradictions.flatMap((r) =>
          [r.newText, r.fallbackDialogue, r.bluff?.newText, r.bluff?.fallbackDialogue].filter(Boolean) as string[]
        ),
      ];
      for (const txt of spokenFields) {
        expect(txt, `${c.id} spoken has outer quotes: ${txt.slice(0, 24)}`).not.toMatch(/^[“”"]|[“”"]$/);
        expect(txt, `${c.id} spoken has stage direction parens: ${txt.slice(0, 24)}`).not.toMatch(/^[（(][^）)]+[）)]/);
      }
    }
  });
});

describe('P1-E / UI / P2 静态护栏校验', () => {
  it('styles.css RashomonKaiFallback unicode-range 包含「贻」(U+8D3B) 及全部补丁字，且 UI 修复关键样式齐全', async () => {
    const css = await readTextRel('../src/ui/styles.css');
    const app =
      (await readTextRel('../src/ui/App.tsx')) +
      '\n' +
      (await readTextRel('../src/ui/GameSession.tsx'));
    const ending = await readTextRel('../src/ui/EndingScreen.tsx');
    const home = await readTextRel('../src/ui/HomeCover.tsx');

    // P1-E：补丁字库 unicode-range 涵盖 贻(U+8D3B) 及全部 10 个曾漏写字
    const fbMatch = css.match(/font-family:\s*'RashomonKaiFallback'[\s\S]*?unicode-range:\s*([^;]+);/);
    expect(fbMatch).not.toBeNull();
    const ur = fbMatch![1];
    for (const hex of ['U+8D3B', 'U+5315', 'U+5BEE', 'U+5D69', 'U+5F01', 'U+64E2', 'U+6684', 'U+8543', 'U+94E4', 'U+9977']) {
      expect(ur, `missing ${hex} in RashomonKaiFallback unicode-range`).toContain(hex);
    }

    // P1-4, P1-5, P1-7, P1-9, P1-C, P1-F, P2-2, P2-3, P2-4
    expect(css).toContain('.notes-backdrop');
    expect(css).toContain('rgba(18, 14, 11, 0.98)');
    expect(css).toContain('deltaFloatInline');
    expect(css).toContain('min-width: 48px');
    expect(css).toContain('.ending-stamp.stamp-2x2');
    expect(css).toContain('.chronicle-horiz-frame');
    expect(css).toContain('.app.font-scale-lg');

    // 修法 1B：证词卡面与详情预览框净化，彻底移除 AI 临场「最近回应」污染段落
    expect(app).not.toContain('最近回应：');
    expect(app).not.toContain('className="slip-reply"');
    expect(app).not.toContain('className="reader-reply"');
    expect(app).toContain('notes-backdrop');
    expect(app).toContain("ev.key !== 'Escape'");
    expect(ending).toContain('横排阅读');
    expect(ending).toContain('stamp-2x2');
    expect(home).toContain("entryTab === 'custom' && !isCustomSelected");
  });
});

describe('Item #121 / NEO-83 苛刻 QA 全量回归守卫（1 P0 + 7 P1 + 5 P2 + 全 32 卷）', () => {
  it('Part B（P1-4）：全 32 卷主标题 <= 36 字、零 AI 穿衣词证人简介（<=45字）、零物证 + 号、零舞台指示与全量引号配对完整', () => {
    const allCases = Object.values(PLAYABLE_CASES);
    expect(allCases).toHaveLength(32);

    const clothingPromptRe =
      /身着|身披|穿.*袍|穿.*服|头戴|戴.*帽|梳.*髻|束.*巾|佩朝珠|披.*裘|着.*衣|着.*衫|衣着|穿.*衣|穿.*衫|发髻|乌纱|官服|锦袍|素衣|青衫|皂隶服|蓑衣|袈裟|道袍|铠甲|盔甲|长袍|布衣|圆领|儒衫|朝服|补服|官袍|蟒袍/;

    for (const c of allCases) {
      expect(c.mission.length, `${c.id}.mission exceeds 36 chars: ${c.mission}`).toBeLessThanOrEqual(36);
      expect(c.mission.length, `${c.id}.mission too short`).toBeGreaterThanOrEqual(16);

      for (const npc of c.npcs) {
        expect(npc.shortDesc.length, `${c.id}.${npc.id}.shortDesc exceeds 45 chars`).toBeLessThanOrEqual(45);
        expect(npc.shortDesc, `${c.id}.${npc.id}.shortDesc has clothing prompt`).not.toMatch(clothingPromptRe);
      }

      for (const ev of c.evidences) {
        expect(ev.shortLabel, `${c.id}.${ev.id}.shortLabel contains +`).not.toContain('+');
      }

      const spokenFields = [
        ...c.slips.filter((s) => !s.locked).map((s) => s.originalText),
        ...c.npcs.flatMap((n) => [n.confessText, n.secretUnlockText].filter(Boolean) as string[]),
        ...c.contradictions.flatMap((r) =>
          [r.newText, r.fallbackDialogue, r.bluff?.newText, r.bluff?.fallbackDialogue].filter(Boolean) as string[]
        ),
      ];
      for (const txt of spokenFields) {
        expect(txt, `${c.id} raw spoken has stage direction parens: ${txt.slice(0, 32)}`).not.toMatch(
          /^[“”"]?[（(][^）)]{1,45}[）)]/
        );
        const rawOpens = (txt.match(/“/g) ?? []).length;
        const rawCloses = (txt.match(/”/g) ?? []).length;
        expect(rawOpens, `${c.id} raw unbalanced quotes: ${txt.slice(0, 40)}`).toBe(rawCloses);

        const cleaned = sanitizeDialogueDisplay(txt);
        const cleanOpens = (cleaned.match(/“/g) ?? []).length;
        const cleanCloses = (cleaned.match(/”/g) ?? []).length;
        expect(cleanOpens, `${c.id} sanitized unbalanced quotes: ${cleaned.slice(0, 40)}`).toBe(cleanCloses);
      }
    }
  });

  it('P1-1：sanitizeDialogueDisplay 与 stripOuterPairedQuotes 严格配对剥离，绝不误删句中引文的末尾闭引号', () => {
    const withPrefix = '贾琰眸光一沉，冷笑道：“好细心的史官。墨是殿下扶斧时沾的，斧子落雪，必是那内侍慌了手脚！”';
    const cleaned = sanitizeDialogueDisplay(withPrefix);
    expect(cleaned).toBe(withPrefix);
    expect(cleaned.endsWith('”')).toBe(true);

    // 多个分段引文也不得错误剥除两端引号
    const multiQuote = '“前一句”接着又道“后一句”';
    expect(stripOuterPairedQuotes(multiQuote)).toBe(multiQuote);

    // 整段配对包裹的外层引号正常剥离
    expect(stripOuterPairedQuotes('“本官从未见过此人。”')).toBe('本官从未见过此人。');

    // 含叙述前缀的证词卡摘要避免嵌套双引号
    const snip = formatSlipReplySnippet(withPrefix, 30);
    expect(snip.startsWith('“')).toBe(true);
    expect(snip.endsWith('”')).toBe(true);
    expect(snip).not.toContain('““');
    expect(snip.indexOf('“', 1)).toBe(-1);
  });

  it('P1-2：冷启动 localStorage 无音量键时，总音量初值严格 > 0（默认 0.85），避免 Number(null) === 0 回归', () => {
    expect(resolveInitialMasterVolume(null)).toBe(0.85);
    expect(resolveInitialMasterVolume(undefined)).toBe(0.85);
    expect(resolveInitialMasterVolume('')).toBe(0.85);
    expect(resolveInitialMasterVolume('   ')).toBe(0.85);
    expect(resolveInitialMasterVolume('0')).toBe(0);
    expect(resolveInitialMasterVolume('0.5')).toBe(0.5);
    expect(soundEngine.getMasterVolume()).toBeGreaterThan(0);
  });

  it('P1-3：口风 >= 80 触发「闭口不言」锁态且绝不白耗烛火，他方当面指认压低口风后立刻解封无软锁死', () => {
    let s = startCase(YANGNAIWU_CASE);
    // 模拟刘锡彤口风推高至 84（>= 80 闭口不言）
    s = {
      ...s,
      npcs: s.npcs.map((n) => (n.id === 'liuxitong' ? { ...n, guard: 84 } : n)),
    };
    const liuBefore = s.npcs.find((n) => n.id === 'liuxitong')!;
    expect(isNpcSilentLocked(liuBefore, YANGNAIWU_CASE.difficultyTier)).toBe(true);
    expect(canBreakSilenceByAccuse(s, 'liuxitong')).toBe(true);

    // 直接对闭口的刘锡彤发起质证：preview 返回 locked，applyClash 消耗 0 支烛火
    const pre = previewClash(s, 'ynw_slip_l2', 'ynw_ev_pharmacy');
    expect(pre.outcome).toBe('locked');
    const afterLocked = clashPair(s, 'ynw_slip_l2', 'ynw_ev_pharmacy');
    expect(afterLocked.cutscene?.outcome).toBe('locked');
    expect(afterLocked.candles).toBe(s.candles);

    // 转向质证小白菜（ynw_slip_x1 × ynw_ev_autopsy）当面指认刘锡彤 -> 刘锡彤口风骤降 30（84 -> 54）立即解封
    const afterAccuse = clashPair(afterLocked, 'ynw_slip_x1', 'ynw_ev_autopsy');
    const liuAfter = afterAccuse.npcs.find((n) => n.id === 'liuxitong')!;
    expect(liuAfter.guard).toBe(54);
    expect(isNpcSilentLocked(liuAfter, YANGNAIWU_CASE.difficultyTier)).toBe(false);
    expect(previewClash(afterAccuse, 'ynw_slip_l2', 'ynw_ev_pharmacy').outcome).not.toBe('locked');
  });

  it('P0-1：断点存档持久化与刷新无缝恢复（含进度检测、暂离首页标记与结案清理）', () => {
    const storeMap = new Map<string, string>();
    const memStorage = {
      getItem: (k: string) => storeMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storeMap.set(k, v);
      },
      removeItem: (k: string) => {
        storeMap.delete(k);
      },
    };

    const s0 = startCase(ZHUYING_CASE);
    expect(hasMeaningfulProgress(s0)).toBe(false);

    const s1 = clashPair(s0, 'j3', 'ev-axe');
    expect(hasMeaningfulProgress(s1)).toBe(true);

    const cp = buildSessionCheckpoint(s1, { isDailyRun: true, dailyDateStr: '2026-12-06', pausedAtHome: false });
    expect(cp).not.toBeNull();
    saveActiveSession(cp!, memStorage);

    const loaded = loadActiveSession(memStorage);
    expect(loaded).not.toBeNull();
    expect(loaded!.caseId).toBe(ZHUYING_CASE.id);
    expect(loaded!.candles).toBe(9);
    expect(loaded!.turn).toBe(1);
    expect(loaded!.pausedAtHome).toBe(false);

    const restored = restoreGameStateFromCheckpoint(ZHUYING_CASE, loaded!);
    expect(restored.phase).toBe('playing');
    expect(restored.candles).toBe(9);
    expect(restored.turn).toBe(1);
    expect(restored.usedRuleIds).toEqual(s1.usedRuleIds);
    expect(restored.npcs.find((n) => n.id === 'wang')!.secretUnlocked).toBe(true);
    expect(restored.slips.find((x) => x.id === 'j3')!.version).toBe(2);

    clearActiveSession(memStorage);
    expect(loadActiveSession(memStorage)).toBeNull();
  });

  it('P2-1：易位自辩全 32 卷 4 轮更次严格连贯为「一更→二更→三更→四更」，且本地主审官评语连续 4 轮不复读', () => {
    for (const c of Object.values(PLAYABLE_CASES)) {
      const chs = buildReverseChallenges(c, c.npcs[0].id);
      expect(chs.map((x) => x.watchLabel), `${c.id} watch sequence`).toEqual(['一更', '二更', '三更', '四更']);
    }

    let rev = createReverseState(ZHUYING_CASE, 'jia');
    const replies: string[] = [];
    for (let i = 0; i < 4; i++) {
      const ch = rev.challenges[rev.roundIndex];
      const defense = `大人明鉴，${ch.mySlipTimeLabel}本就匆忙，单凭只言片语实难断定下官有失，容下官细陈其中缘由。`;
      const res = evaluateReverseTurnLocal(rev, 'excuse', defense, rev.allies[0].npcId);
      replies.push(res.interrogatorReply);
      rev = applyReverseTurn(rev, {
        tactic: 'excuse',
        playerDefense: defense,
        targetNpcId: rev.allies[0].npcId,
        result: res,
      });
    }
    expect(new Set(replies).size).toBe(4);
  });

  it('P0-1 / P1-5 / P1-6 / P1-7 / P2-2~5：UI 与样式关键护栏齐全', async () => {
    const app =
      (await readTextRel('../src/ui/App.tsx')) +
      '\n' +
      (await readTextRel('../src/ui/GameSession.tsx'));
    const studio = await readTextRel('../src/ui/CustomCaseStudio.tsx');
    const hist = await readTextRel('../src/ui/HistoryModal.tsx');
    const rev = await readTextRel('../src/ui/ReverseArena.tsx');
    const css = await readTextRel('../src/ui/styles.css');

    // P0-1：左上角静态化防误触 + 离开确认弹窗
    expect(app).toContain('brand brand-static');
    expect(app).not.toContain('<button className="brand" onClick={goHome}');
    expect(app).toContain('confirm-modal-box');
    expect(app).toContain('暂存并返回首页');

    // P1-5：离线无密钥隐藏安慰剂追问框
    expect(app).toContain('hasLiveAi');
    expect(app).toContain('{hasLiveAi && (');

    // P1-7：全部核心弹窗绑定 Escape
    expect(studio).toContain("ev.key === 'Escape'");
    expect(hist).toContain("ev.key === 'Escape'");
    expect(rev).toContain("ev.key !== 'Escape'");

    // P2-2 / P2-3 / P2-4 / P2-5 / P1-6 样式护栏
    expect(app).toContain('daily-objective-pop');
    expect(css).toContain('.slip-loc.is-status');
    expect(css).toContain('flex-shrink: 0');
    expect(css).toContain('left: -102px');
    expect(css).toContain('grid-template-columns: repeat(5, minmax(0, 1fr))');
    expect(studio).toContain('请先在上方填写接口密钥');
  });
});
