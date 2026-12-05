import { describe, expect, it } from 'vitest';
import { DEFAULT_CASE_ID, PLAYABLE_CASES } from '../src/cases';
import {
  CASE_CHRONICLE_PROFILES,
  DEFAULT_ENDING_COMMENTARIES,
} from '../src/data/chronicleClauses';
import {
  assembleChronicle,
  buildCaseShareUrl,
  resolveCaseIdFromSearch,
  resolveChronicleMaterial,
  splitClauseRedaction,
} from '../src/engine/chronicle';
import { createInitialGameState, DOUBT, resolveVerdict } from '../src/engine/gameReducer';
import { generateQrMatrix } from '../src/engine/qrcode';
import type { CaseDefinition, VerdictEnding } from '../src/engine/types';

const ALL_ENDING_IDS: VerdictEnding['id'][] = ['truth', 'curved', 'scapegoat', 'sealed', 'partial'];

describe('结局动态古籍卷宗引擎（全仓正卷 100% 精修与字数硬红线）', () => {
  const allCases = Object.values(PLAYABLE_CASES);

  it('全仓所有可玩正卷均配备专属浅文言定稿数据（非 fallback）', () => {
    expect(allCases.length).toBeGreaterThanOrEqual(25);
    for (const c of allCases) {
      expect(CASE_CHRONICLE_PROFILES[c.id], `缺少卷宗 ${c.id} 的精修词元库`).toBeDefined();
      const base = createInitialGameState(c);
      const truthChoices = Object.fromEntries(
        c.facts.map((f) => [f.id, f.versions.find((v) => v.isTruth)!.id])
      );
      const ended = resolveVerdict(base, truthChoices);
      const doc = assembleChronicle(ended);
      expect(doc.isCurated).toBe(true);
      expect(doc.docHeader.length).toBeGreaterThanOrEqual(4);
      expect(doc.docHeader.length).toBeLessThanOrEqual(8);
      expect(doc.docTitle.length).toBeGreaterThanOrEqual(6);
      expect(doc.docTitle.length).toBeLessThanOrEqual(14);
      expect(doc.authorRole.length).toBeGreaterThanOrEqual(4);
      expect(doc.authorRole.length).toBeLessThanOrEqual(10);
    }
  });

  it('每卷每条疑点版本及存疑句段均满足 14–38 字硬红线且 redact 精确为子串', () => {
    for (const c of allCases) {
      const profile = CASE_CHRONICLE_PROFILES[c.id];
      for (const f of c.facts) {
        const factMap = profile.facts[f.id];
        expect(factMap, `${c.id} 缺少疑点 ${f.id}`).toBeDefined();
        const keys = [...f.versions.map((v) => v.id), DOUBT];
        for (const k of keys) {
          const entry = factMap[k];
          expect(entry, `${c.id}.${f.id} 缺少版本 ${k}`).toBeDefined();
          expect(entry.clause.length, `${c.id}.${f.id}.${k} 过短`).toBeGreaterThanOrEqual(14);
          expect(entry.clause.length, `${c.id}.${f.id}.${k} 超出 38 字上限`).toBeLessThanOrEqual(38);
          expect(entry.redact.length, `${c.id}.${f.id}.${k} redact 过短`).toBeGreaterThanOrEqual(4);
          expect(entry.redact.length, `${c.id}.${f.id}.${k} redact 过长`).toBeLessThanOrEqual(12);
          expect(
            entry.clause.includes(entry.redact),
            `${c.id}.${f.id}.${k}: redact「${entry.redact}」不是 clause 子串`
          ).toBe(true);

          const split = splitClauseRedaction(entry.clause, entry.redact, true);
          expect(split.some((s) => s.redacted && s.text === entry.redact)).toBe(true);
          expect(split.map((s) => s.text).join('')).toBe(entry.clause);
        }
      }
    }
  });

  it('全仓每卷任意合法 4 项组合总正文长度严格 <= 148 字', () => {
    for (const c of allCases) {
      const profile = CASE_CHRONICLE_PROFILES[c.id];
      const factOptionLists = c.facts.map((f) =>
        [...f.versions.map((v) => v.id), DOUBT].map((k) => profile.facts[f.id][k].clause)
      );
      // 穷举每卷全部笛卡尔组合
      const checkCombos = (idx: number, accLen: number) => {
        if (idx === factOptionLists.length) {
          expect(accLen, `${c.id} 存在超长组合 ${accLen} 字`).toBeLessThanOrEqual(148);
          return;
        }
        for (const clause of factOptionLists[idx]) {
          checkCombos(idx + 1, accLen + clause.length);
        }
      };
      checkCombos(0, 0);
    }
  });

  it('五种结局按语均满足 <= 42 字硬红线', () => {
    for (const eid of ALL_ENDING_IDS) {
      const def = DEFAULT_ENDING_COMMENTARIES[eid];
      expect(def.commentaryLabel.length).toBeGreaterThanOrEqual(2);
      expect(def.commentary.length).toBeGreaterThanOrEqual(20);
      expect(def.commentary.length).toBeLessThanOrEqual(42);
    }
    for (const c of allCases) {
      const base = createInitialGameState(c);
      for (const eid of ALL_ENDING_IDS) {
        const fakeEnded = {
          ...base,
          phase: 'ended' as const,
          ending: {
            id: eid,
            ...c.endings[eid],
            truthCount: eid === 'truth' ? 4 : 2,
            rulesCleared: 6,
            totalRules: c.contradictions.length,
            coveragePct: 75,
          },
        };
        const doc = assembleChronicle(fakeEnded);
        expect(doc.commentary.length, `${c.id}/${eid} 按语超限`).toBeLessThanOrEqual(42);
        expect(doc.stamp).toHaveLength(4);
      }
    }
  });

  it('五大朝代载体按公元纪年精确路由（秦汉/唐/宋/明/清）', () => {
    expect(resolveChronicleMaterial(PLAYABLE_CASES['shaqiu-zhimou'])).toBe('bamboo');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['chaocuo'])).toBe('bamboo');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['beique'])).toBe('bamboo');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['donghai-xiaofu'])).toBe('bamboo');

    expect(resolveChronicleMaterial(PLAYABLE_CASES['xuanwumen'])).toBe('tang');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['jinglong'])).toBe('tang');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['ganlu-zhibian'])).toBe('tang');

    expect(resolveChronicleMaterial(PLAYABLE_CASES['zhuying-fusheng'])).toBe('song');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['fengboting'])).toBe('song');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['wutai'])).toBe('song');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['ayun'])).toBe('song');

    expect(resolveChronicleMaterial(PLAYABLE_CASES['chengyibo-poison'])).toBe('ming');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['shiwuguan'])).toBe('ming');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['yuqian'])).toBe('ming');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['hongwan'])).toBe('ming');

    expect(resolveChronicleMaterial(PLAYABLE_CASES['lianghuai-salt'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['shanyang'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['zhenping'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['yingtai'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['yanzhi'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['panyu'])).toBe('qing');

    // 明清载体均配有 4 字朱批
    for (const c of allCases) {
      const mat = resolveChronicleMaterial(c);
      const prof = CASE_CHRONICLE_PROFILES[c.id];
      if (mat === 'ming' || mat === 'qing') {
        expect(prof.redGloss, `${c.id} 应配有明清朱批`).toBeTruthy();
        expect(prof.redGloss!.length).toBe(4);
      }
    }
  });

  it('自拟卷宗（CustomCase）fallback 确定性组装并严格满足字数上限与 redact 子串约束', () => {
    const base = PLAYABLE_CASES['zhuying-fusheng'];
    const customCase: CaseDefinition = {
      ...base,
      id: 'custom-night-ink-1234',
      title: '姑苏夜渡失印案',
      eraYear: undefined,
      eraLine: '清 · 康熙二十四年冬 · 姑苏枫桥驿',
      facts: base.facts.map((f, idx) => ({
        ...f,
        id: `cf_${idx}`,
        versions: f.versions.map((v, vi) => ({
          ...v,
          id: `cv_${idx}_${vi}`,
          text:
            vi === 0
              ? '这是一段特别冗长超过四十个字的自拟测试说法用于验证确定性裁剪逻辑绝对不会溢出单条三十八字的硬上限（甲某原话）'
              : '姑苏枫桥驿夜渡官印失窃，实系驿丞监守自盗暗藏舱底铁匣之中',
        })),
      })),
    };

    const st = createInitialGameState(customCase);
    const ended = resolveVerdict(st, {
      cf_0: 'cv_0_0',
      cf_1: 'cv_1_1',
      cf_2: DOUBT,
      cf_3: 'cv_3_1',
    });
    const doc = assembleChronicle(ended);

    expect(doc.isCurated).toBe(false);
    expect(doc.material.id).toBe('qing');
    expect(doc.redGloss).toBeTruthy();
    expect(doc.fullBodyText.length).toBeLessThanOrEqual(148);
    for (const cl of doc.clauses) {
      expect(cl.clause.length).toBeLessThanOrEqual(38);
      expect(cl.redact.length).toBeGreaterThanOrEqual(4);
      expect(cl.clause.includes(cl.redact)).toBe(true);
    }
  });
});

describe('纯前端 ISO QR Code 编码器与 URL 直达解析', () => {
  const verifyFinderAt = (modules: boolean[][], top: number, left: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const expected =
          r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        expect(modules[top + r][left + c]).toBe(expected);
      }
    }
  };

  it('可为全仓全部 25 卷直达链接生成合法 ISO 奇数阶 QR 矩阵（定位符/定时线/对齐图形/暗模块）', () => {
    for (const caseId of Object.keys(PLAYABLE_CASES)) {
      const { fullUrl } = buildCaseShareUrl(caseId);
      const qr = generateQrMatrix(fullUrl);
      expect(qr.size % 2).toBe(1);
      expect(qr.size).toBe(21 + (qr.version - 1) * 4);
      expect(qr.modules).toHaveLength(qr.size);
      expect(qr.modules.every((row) => row.length === qr.size)).toBe(true);

      // 三组 7×7 定位符
      verifyFinderAt(qr.modules, 0, 0);
      verifyFinderAt(qr.modules, 0, qr.size - 7);
      verifyFinderAt(qr.modules, qr.size - 7, 0);

      // 定时线（第 6 行/列交替黑白）
      for (let i = 8; i < qr.size - 8; i++) {
        expect(qr.modules[6][i]).toBe(i % 2 === 0);
        expect(qr.modules[i][6]).toBe(i % 2 === 0);
      }

      // 规范强制暗模块 (4*version + 9, 8)
      expect(qr.modules[qr.size - 8][8]).toBe(true);

      // Version >= 2 对齐图形 5×5 中心与外框
      if (qr.version >= 2) {
        const center = qr.size - 7;
        expect(qr.modules[center][center]).toBe(true);
        for (let d = -2; d <= 2; d++) {
          expect(qr.modules[center - 2][center + d]).toBe(true);
          expect(qr.modules[center + 2][center + d]).toBe(true);
          expect(qr.modules[center + d][center - 2]).toBe(true);
          expect(qr.modules[center + d][center + 2]).toBe(true);
        }
      }
    }
  });

  it('resolveCaseIdFromSearch 准确解析 ?case=<caseId> 并兜底无效参数', () => {
    const ids = Object.keys(PLAYABLE_CASES);
    expect(resolveCaseIdFromSearch('?case=shaqiu-zhimou', ids, DEFAULT_CASE_ID)).toBe('shaqiu-zhimou');
    expect(resolveCaseIdFromSearch('?foo=1&case=lianghuai-salt', ids, DEFAULT_CASE_ID)).toBe(
      'lianghuai-salt'
    );
    expect(resolveCaseIdFromSearch('?case=not-exist', ids, DEFAULT_CASE_ID)).toBe(DEFAULT_CASE_ID);
    expect(resolveCaseIdFromSearch('', ids, DEFAULT_CASE_ID)).toBe(DEFAULT_CASE_ID);
  });
});
