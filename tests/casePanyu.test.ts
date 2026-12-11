import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, PANYU_CASE } from '../src/cases';
import { buildAssetPoolFromCases } from '../server/assetPoolCore.mjs';
import { validateCaseGraph } from '../server/caseValidator.mjs';
import {
  applyClash,
  buildLocalProposal,
  buildShareText,
  createInitialGameState,
  factStatus,
  findRule,
  isBluffBlocked,
  previewClash,
  resolveVerdict,
} from '../src/engine/gameReducer';
import { CASE_CATEGORIES, MAX_TIER1_PER_CATEGORY, MAX_TIER2_PER_CATEGORY } from '../src/engine/progression';
import type { GameState } from '../src/engine/types';
import { extractSpokenText, voiceEngine } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import { checkDuplicateCasePrompt } from '../server/genreConfig.mjs';
import {
  LOCKED_MODEL,
  ROLE_ACTING,
  buildJobsForCase,
  orderCasesForTtsQueue,
} from '../scripts/remake_cases4_7_31flash.mjs';

const startPy = (): GameState => ({ ...createInitialGameState(PANYU_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('稗官公案（新 3 阶）：清雍正五年 · 《番禺石室七尸案》全量黄金标准、同卡连锁与 TTS 队列校验', () => {
  it('元数据、岭南秋雨气候、权威史料典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(PANYU_CASE.id).toBe('panyu');
    expect(PANYU_CASE.title).toBe('番禺石室七尸案');
    expect(PANYU_CASE.category).toBe('baiguan');
    expect(PANYU_CASE.difficultyTier).toBe(3);
    expect(PANYU_CASE.eraYear).toBe(1727);
    expect(PANYU_CASE.weatherTheme).toBe('autumn-rain');
    expect(PANYU_CASE.bgmTheme).toBe('panyu-rain');
    expect(PANYU_CASE.candles).toBe(10);

    // 权威史料与典籍 >= 4 部（乾隆二年鄂弥达/徐本题本、霭楼逸志、警富新书、九命奇冤、粤小记）
    expect(PANYU_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = PANYU_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('鄂弥达');
    expect(titles).toContain('霭楼逸志');
    expect(titles).toContain('警富新书');
    expect(titles).toContain('九命奇冤');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(PANYU_CASE.npcs.length).toBe(3);
    expect(PANYU_CASE.relatedFigures?.length).toBe(4);
    expect(PANYU_CASE.slips.length).toBe(12);
    expect(PANYU_CASE.evidences.length).toBe(3);
    expect(PANYU_CASE.contradictions.length).toBe(9);
    expect(PANYU_CASE.facts.length).toBe(4);

    for (const npc of PANYU_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = PANYU_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('py_slip_c4_secret');
    expect(PANYU_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(PANYU_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of PANYU_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = PANYU_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(PANYU_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('清雍正五年番禺石室七尸案九命奇冤').ok).toBe(false);
    expect(checkDuplicateCasePrompt('梁天来告御状凌贵兴买通穿腮七烧石室').ok).toBe(false);

    // 全 9 规则无死局图校验（且必含同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(PANYU_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(1);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'py-ling-bandit',
      revisedSlipId: 'py_slip_g1',
      cascadeRuleId: 'py-ling-g1-ironbolt',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 3 阶核心：「同卡改口后才产生新破绽」连锁反应（py-ling-bandit -> py_slip_g1 v1→v2 -> py-ling-g1-ironbolt v2→v3）严谨运行', () => {
    // 1) 未击穿 py-ling-bandit 前，点选 [py_slip_g1, py_ev_ironbolt] 正反序均走常规问偏 miss（扣 1 烛）
    const s0 = startPy();
    expect(findRule(s0, 'py_slip_g1', 'py_ev_ironbolt')).toBeUndefined();
    expect(previewClash(s0, 'py_slip_g1', 'py_ev_ironbolt').outcome).toBe('miss');
    expect(previewClash(s0, 'py_ev_ironbolt', 'py_slip_g1').outcome).toBe('miss');
    const missRes = clash(s0, 'py_slip_g1', 'py_ev_ironbolt');
    expect(missRes.cutscene?.outcome).toBe('miss');
    expect(missRes.candles).toBe(9);

    // 2) 若 py-ling-bandit 仅触发路线 B 假改口（bluff）而未真击穿，后序连锁 py-ling-g1-ironbolt 绝不得提前解锁
    const afterBluff = clash(s0, 'py_slip_g1', 'py_ev_bandit');
    expect(afterBluff.cutscene?.outcome).toBe('bluff');
    expect(afterBluff.bluffedRuleIds).toContain('py-ling-bandit');
    expect(afterBluff.usedRuleIds).not.toContain('py-ling-bandit');
    expect(previewClash(afterBluff, 'py_slip_g1', 'py_ev_ironbolt').outcome).toBe('miss');

    // 3) 先用梁忠反咬压松凌贵兴口风，再真击穿 py-ling-bandit（py_slip_g1 翻版至 v2 退守强辩“九月初三夜纯属穿腮七见财起意顺路洗劫梁宅放火”），随即同卡反杀 py-ling-g1-ironbolt（v2 -> v3）
    let s = startPy();
    s = clash(s, 'py_slip_l2', 'py_ev_ironbolt'); // 反咬凌贵兴，guard 60->30
    s = clash(s, 'py_slip_g1', 'py_ev_bandit'); // 真击穿 R1 -> py_slip_g1 翻版 v2
    expect(s.cutscene?.outcome).toBe('hit');
    const slipV2 = s.slips.find((x) => x.id === 'py_slip_g1')!;
    expect(slipV2.version).toBe(2);
    expect(slipV2.currentText).toContain('见财起意');

    expect(findRule(s, 'py_slip_g1', 'py_ev_ironbolt')?.id).toBe('py-ling-g1-ironbolt');
    expect(previewClash(s, 'py_slip_g1', 'py_ev_ironbolt').outcome).toBe('hit');
    s = clash(s, 'py_slip_g1', 'py_ev_ironbolt'); // 连锁击穿 R2 -> 同卡 py_slip_g1 翻版 v3
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.ruleId).toBe('py-ling-g1-ironbolt');
    const slipV3 = s.slips.find((x) => x.id === 'py_slip_g1')!;
    expect(slipV3.version).toBe(3);
    expect(slipV3.currentText).toContain('外院金银绸缎库房竟分文未动');
    expect(s.unlockedVersionIds).toContain('py_f2_scapegoat');
  });

  it('新 3 阶路线 B 假改口（凌贵兴 2 + 蔡仁 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = PANYU_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'lingguixing:py-ling-bandit',
      'lingguixing:py-ling-prison',
      'cairen:py-cai-ironbolt',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻凌贵兴 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startPy();
    expect(previewClash(checkHold, 'py_slip_g1', 'py_ev_bandit').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'py_slip_g1', 'py_ev_bandit');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'cairen')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'py_slip_g1', 'py_ev_bandit').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'py_slip_g1', 'py_ev_bandit');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'lingguixing')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startPy();
    s = clash(s, 'py_slip_c2', 'py_ev_ironbolt'); // bluff #1 (蔡仁 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'py_slip_g1', 'py_ev_bandit'); // bluff #2 (凌贵兴 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'py_slip_g4', 'py_ev_prison'); // bluff #3 (凌贵兴 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['py-cai-ironbolt', 'py-ling-bandit', 'py-ling-prison']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿凌贵兴 g1 -> 反咬砸穿蔡仁口风 50->20 解锁《雍正五年九月初四潭村石室初勘未改草稿与凌府银庄兑票抄件》
    const ruleG1 = PANYU_CASE.contradictions.find((r) => r.id === 'py-ling-bandit')!;
    expect(isBluffBlocked(ruleG1, s.npcs.find((n) => n.id === 'lingguixing')!, 3)).toBe(false);
    s = clash(s, 'py_slip_g1', 'py_ev_bandit');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'cairen')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'py_f2')).toBe('open'); // 密档不白送 py_f2

    // 0 烛免费击穿凌贵兴 g4 & 蔡仁 c2
    s = clash(s, 'py_slip_g4', 'py_ev_prison');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'py_slip_c2', 'py_ev_ironbolt');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'py_f2')).toBe('proven');

    // 审蔡仁密档 & 梁忠 l2 -> 4/4 真相齐备，余 5 烛（>= 3）
    s = clash(s, 'py_slip_c3', 'py_slip_c4_secret');
    expect(factStatus(s, 'py_f4')).toBe('proven');
    s = clash(s, 'py_slip_l2', 'py_ev_ironbolt');
    expect(factStatus(s, 'py_f3')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含同卡二次改口连锁 py-ling-g1-ironbolt）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'py_slip_l4', 'py_ev_prison');
    s = clash(s, 'py_slip_g1', 'py_ev_ironbolt');
    s = clash(s, 'py_slip_g3', 'py_slip_l3');
    s = clash(s, 'py_slip_g2', 'py_slip_c4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      py_f1: 'py_f1_truth',
      py_f2: 'py_f2_truth',
      py_f3: 'py_f3_truth',
      py_f4: 'py_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《番禺石室七尸案》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过梁忠、凌贵兴或蔡仁任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过梁忠 -> py_f3 永远无法查实
    let skipLiang = startPy();
    skipLiang = clash(skipLiang, 'py_slip_g1', 'py_ev_bandit'); // bluff
    skipLiang = clash(skipLiang, 'py_slip_g4', 'py_ev_prison'); // bluff -> 破凌贵兴门槛
    skipLiang = clash(skipLiang, 'py_slip_g1', 'py_ev_bandit'); // hit -> 解锁蔡仁密档
    skipLiang = clash(skipLiang, 'py_slip_g1', 'py_ev_ironbolt'); // hit -> 同卡连锁，解 py_f2_scapegoat
    skipLiang = clash(skipLiang, 'py_slip_c2', 'py_ev_ironbolt'); // hit -> 蔡仁直接击穿
    skipLiang = clash(skipLiang, 'py_slip_c3', 'py_slip_c4_secret'); // hit -> 蔡仁招供
    skipLiang = clash(skipLiang, 'py_slip_g2', 'py_slip_c4_secret'); // hit -> 凌贵兴招供
    expect(skipLiang.npcs.find((n) => n.id === 'lingguixing')!.confessed).toBe(true);
    expect(skipLiang.npcs.find((n) => n.id === 'cairen')!.confessed).toBe(true);
    expect(skipLiang.npcs.find((n) => n.id === 'liangzhong')!.confessed).toBe(false);
    expect(factStatus(skipLiang, 'py_f3')).toBe('open');
    expect(skipLiang.unlockedVersionIds).not.toContain('py_f3_truth');

    // 场景 B：跳过蔡仁 -> py_f2 永远无法查实（即便密档已解锁且梁忠/凌贵兴均招供）
    let skipCai = startPy();
    skipCai = clash(skipCai, 'py_slip_l2', 'py_ev_ironbolt'); // 反咬凌贵兴
    skipCai = clash(skipCai, 'py_slip_l4', 'py_ev_prison'); // 梁忠招供 + 反咬蔡仁解锁密档
    skipCai = clash(skipCai, 'py_slip_g1', 'py_ev_bandit'); // 凌贵兴直接 hit
    skipCai = clash(skipCai, 'py_slip_g1', 'py_ev_ironbolt'); // 同卡连锁 hit -> py_f2_scapegoat（非真相）
    skipCai = clash(skipCai, 'py_slip_g2', 'py_slip_c4_secret'); // 凌贵兴招供
    expect(skipCai.npcs.find((n) => n.id === 'liangzhong')!.confessed).toBe(true);
    expect(skipCai.npcs.find((n) => n.id === 'lingguixing')!.confessed).toBe(true);
    expect(skipCai.npcs.find((n) => n.id === 'cairen')!.secretUnlocked).toBe(true);
    expect(skipCai.npcs.find((n) => n.id === 'cairen')!.confessed).toBe(false);
    expect(factStatus(skipCai, 'py_f2')).not.toBe('proven');
    expect(skipCai.unlockedVersionIds).not.toContain('py_f2_truth');

    // 场景 C：跳过凌贵兴 -> py_f1 永远无法查实
    let skipLing = startPy();
    skipLing = clash(skipLing, 'py_slip_l2', 'py_ev_ironbolt');
    skipLing = clash(skipLing, 'py_slip_l4', 'py_ev_prison'); // 梁忠招供 + 解锁蔡仁密档
    skipLing = clash(skipLing, 'py_slip_c2', 'py_ev_ironbolt'); // 蔡仁直接 hit
    skipLing = clash(skipLing, 'py_slip_c3', 'py_slip_c4_secret'); // 蔡仁招供
    expect(skipLing.npcs.find((n) => n.id === 'liangzhong')!.confessed).toBe(true);
    expect(skipLing.npcs.find((n) => n.id === 'cairen')!.confessed).toBe(true);
    expect(skipLing.npcs.find((n) => n.id === 'lingguixing')!.confessed).toBe(false);
    expect(factStatus(skipLing, 'py_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startPy(), {
      py_f1: 'py_f1_official',
      py_f2: 'py_f2_official',
      py_f3: 'py_f3_official',
      py_f4: 'py_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startPy();
    s = clash(s, 'py_slip_l2', 'py_ev_ironbolt'); // py_f3_truth + 压低凌贵兴口风
    s = clash(s, 'py_slip_g1', 'py_ev_bandit'); // py_f1_truth + 解锁蔡仁密档
    s = clash(s, 'py_slip_g1', 'py_ev_ironbolt'); // 同卡连锁 -> py_f2_scapegoat
    s = clash(s, 'py_slip_c2', 'py_ev_ironbolt'); // py_f2_truth
    s = clash(s, 'py_slip_c3', 'py_slip_c4_secret'); // py_f4_truth

    expect(
      resolveVerdict(s, {
        py_f1: 'py_f1_truth',
        py_f2: 'py_f2_truth',
        py_f3: 'py_f3_truth',
        py_f4: 'py_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('py_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        py_f1: 'py_f1_truth',
        py_f2: 'py_f2_scapegoat',
        py_f3: 'py_f3_truth',
        py_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        py_f1: 'py_f1_official',
        py_f2: 'py_f2_official',
        py_f3: 'py_f3_official',
        py_f4: 'py_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        py_f1: 'py_f1_truth',
        py_f2: 'py_f2_truth',
        py_f3: 'doubt',
        py_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 py_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      PANYU_CASE.backdropKey || 'py_cover',
      ...PANYU_CASE.openingShots.map((x) => x.artKey),
      ...PANYU_CASE.timeSlots.map((x) => x.artKey),
      ...PANYU_CASE.evidences.map((x) => x.artKey),
      ...(PANYU_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(PANYU_CASE.endings).map((x) => x.artKey),
      ...PANYU_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^py_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_panyu.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_panyu.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（当前 >=49 条、每条 > 5KB），杜绝假路径
    for (const s of PANYU_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing panyu slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/py_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing panyu mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `panyu mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${PANYU_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/py_nar_open_0.mp3');
    const pyMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/py_') || u.includes('panyu')
      )
    );
    expect(pyMappedUrls.size).toBeGreaterThanOrEqual(49);
    for (const url of pyMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom py voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `py voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、稗官公案按阶梯与朝代纪年排序校验，以及新 3 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const baiguan = CATALOG_BY_CATEGORY.baiguan;
    const idxHongdong = baiguan.findIndex((c) => c.id === 'hongdong');
    const idxYanzhi = baiguan.findIndex((c) => c.id === 'yanzhi');
    const idxPanyu = baiguan.findIndex((c) => c.id === 'panyu');
    expect(idxPanyu).toBeGreaterThan(idxHongdong); // 新 3 阶排在 2 阶洪洞毒面案之后
    expect(idxPanyu).toBeGreaterThan(idxYanzhi); // 同为新 3 阶，1727 年排在 1661 年《胭脂绣鞋冤案》之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'panyu')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const pyVoices = PANYU_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(pyVoices).size).toBe(3);
    for (const v of pyVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const pyJobs = buildJobsForCase(PANYU_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(pyJobs).toHaveLength(50);

    // TTS 优先队列：panyu 自动排入新 3 阶队列（位于全部 2 阶卷宗之后、4 阶卷宗之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxHongdongQueue = ordered.findIndex((c) => c.id === 'hongdong');
    const idxPyQueue = ordered.findIndex((c) => c.id === 'panyu');
    const idxGanluQueue = ordered.findIndex((c) => c.id === 'ganlu-zhibian');
    expect(idxPyQueue).toBeGreaterThan(idxHongdongQueue);
    expect(idxPyQueue).toBeLessThan(idxGanluQueue);
  });
});
