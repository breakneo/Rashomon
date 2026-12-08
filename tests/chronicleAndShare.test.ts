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
    expect(resolveChronicleMaterial(PLAYABLE_CASES['gaopingling'])).toBe('bamboo');

    expect(resolveChronicleMaterial(PLAYABLE_CASES['xuanwumen'])).toBe('tang');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['jinglong'])).toBe('tang');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['ganlu-zhibian'])).toBe('tang');

    expect(resolveChronicleMaterial(PLAYABLE_CASES['zhuying-fusheng'])).toBe('song');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['fengboting'])).toBe('song');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['wutai'])).toBe('song');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['ayun'])).toBe('song');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['wupenji'])).toBe('song');

    expect(resolveChronicleMaterial(PLAYABLE_CASES['chengyibo-poison'])).toBe('ming');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['shiwuguan'])).toBe('ming');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['yuqian'])).toBe('ming');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['hongwan'])).toBe('ming');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['shenxiaoxia'])).toBe('ming');

    expect(resolveChronicleMaterial(PLAYABLE_CASES['lianghuai-salt'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['shanyang'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['zhenping'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['yingtai'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['yanzhi'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['panyu'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['yangnaiwu'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['dingyou'])).toBe('qing');
    expect(resolveChronicleMaterial(PLAYABLE_CASES['cima'])).toBe('qing');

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

/** 零依赖解析 WOFF2 二进制内的 cmap 表，提取实际包含的全部 Unicode 码点 */
function readUIntBase128(bytes: Uint8Array, pos: number): [number, number] {
  let accum = 0;
  for (let i = 0; i < 5; i++) {
    const b = bytes[pos++];
    accum = (accum << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) return [accum, pos];
  }
  throw new Error('Invalid WOFF2 UIntBase128');
}

const WOFF2_KNOWN_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT',
  'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH',
  'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar',
  'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill',
];

function asciiSlice(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) out += String.fromCharCode(bytes[start + i]);
  return out;
}

interface NodeFsLike {
  existsSync(p: string): boolean;
  statSync(p: string): { size: number };
  readFileSync(p: string): Uint8Array;
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string): string[];
}

interface NodeZlibLike {
  brotliDecompressSync(data: Uint8Array): Uint8Array;
}

function extractWoff2Codepoints(bytes: Uint8Array, zlib: NodeZlibLike): Set<number> {
  expect(asciiSlice(bytes, 0, 4)).toBe('wOF2');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numTables = view.getUint16(12, false);
  const totalCompressedSize = view.getUint32(20, false);
  let pos = 48;
  let dataOffset = 0;
  let cmapOffset = -1;
  let cmapLen = -1;
  for (let i = 0; i < numTables; i++) {
    const flags = bytes[pos++];
    const tagIdx = flags & 0x3f;
    let tag: string;
    if (tagIdx === 63) {
      tag = asciiSlice(bytes, pos, 4);
      pos += 4;
    } else {
      tag = WOFF2_KNOWN_TAGS[tagIdx];
    }
    const transformVer = (flags >> 6) & 0x03;
    let origLen: number;
    [origLen, pos] = readUIntBase128(bytes, pos);
    let storedLen = origLen;
    const isTransformed = tag === 'glyf' || tag === 'loca' ? transformVer !== 3 : transformVer !== 0;
    if (isTransformed) {
      [storedLen, pos] = readUIntBase128(bytes, pos);
    }
    if (tag === 'cmap') {
      cmapOffset = dataOffset;
      cmapLen = storedLen;
    }
    dataOffset += storedLen;
  }
  expect(cmapOffset).toBeGreaterThanOrEqual(0);
  const raw = zlib.brotliDecompressSync(bytes.subarray(pos, pos + totalCompressedSize));
  const cmap = raw.subarray(cmapOffset, cmapOffset + cmapLen);
  const cmapView = new DataView(cmap.buffer, cmap.byteOffset, cmap.byteLength);
  const numSub = cmapView.getUint16(2, false);
  const cps = new Set<number>();
  for (let i = 0; i < numSub; i++) {
    const subOff = cmapView.getUint32(4 + i * 8 + 4, false);
    const fmt = cmapView.getUint16(subOff, false);
    if (fmt === 4) {
      const segCount = cmapView.getUint16(subOff + 6, false) / 2;
      const endCodesOff = subOff + 14;
      const startCodesOff = endCodesOff + segCount * 2 + 2;
      for (let s = 0; s < segCount; s++) {
        const endC = cmapView.getUint16(endCodesOff + s * 2, false);
        const startC = cmapView.getUint16(startCodesOff + s * 2, false);
        if (startC === 0xffff && endC === 0xffff) break;
        for (let c = startC; c <= endC; c++) cps.add(c);
      }
    } else if (fmt === 12) {
      const numGroups = cmapView.getUint32(subOff + 12, false);
      for (let g = 0; g < numGroups; g++) {
        const startC = cmapView.getUint32(subOff + 16 + g * 12, false);
        const endC = cmapView.getUint32(subOff + 16 + g * 12 + 4, false);
        for (let c = startC; c <= endC; c++) cps.add(c);
      }
    }
  }
  return cps;
}

async function loadNodeHelpers() {
  const fsMod = 'node:fs';
  const pathMod = 'node:path';
  const urlMod = 'node:url';
  const zlibMod = 'node:zlib';
  const fs = (await import(/* @vite-ignore */ fsMod)) as NodeFsLike;
  const path = (await import(/* @vite-ignore */ pathMod)) as {
    resolve(...parts: string[]): string;
    join(...parts: string[]): string;
    dirname(p: string): string;
  };
  const { fileURLToPath } = (await import(/* @vite-ignore */ urlMod)) as {
    fileURLToPath(u: string): string;
  };
  const zlib = (await import(/* @vite-ignore */ zlibMod)) as NodeZlibLike;
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  return { fs, path, zlib, root };
}

describe('同源马善政毛笔楷书 Webfont（RashomonBrush）完整性与双端绑定', () => {
  it('同源 WOFF2 核心包、扩展包、微补丁与 SIL OFL 版权文件均存在且已清理旧大体积文楷包', async () => {
    const { fs, path, root } = await loadNodeHelpers();
    const coreFontPath = path.join(root, 'public/fonts/rashomon-brush-core.woff2');
    const extFontPath = path.join(root, 'public/fonts/rashomon-brush-ext.woff2');
    const fbFontPath = path.join(root, 'public/fonts/rashomon-kai-fallback.woff2');
    const mszLicensePath = path.join(root, 'public/fonts/OFL-MaShanZheng.txt');
    const kaiLicensePath = path.join(root, 'public/fonts/OFL-LXGW-WenKai.txt');

    expect(fs.existsSync(coreFontPath)).toBe(true);
    expect(fs.existsSync(extFontPath)).toBe(true);
    expect(fs.existsSync(fbFontPath)).toBe(true);
    expect(fs.existsSync(mszLicensePath)).toBe(true);
    expect(fs.existsSync(kaiLicensePath)).toBe(true);

    // 确认旧版大体积霞鹜文楷 core/ext 已清理，避免仓库体积膨胀
    expect(fs.existsSync(path.join(root, 'public/fonts/rashomon-kai-core.woff2'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public/fonts/rashomon-kai-ext.woff2'))).toBe(false);

    const coreSize = fs.statSync(coreFontPath).size;
    const extSize = fs.statSync(extFontPath).size;
    const fbSize = fs.statSync(fbFontPath).size;
    expect(coreSize).toBeGreaterThan(300 * 1024);
    expect(coreSize).toBeLessThanOrEqual(900 * 1024);
    expect(fbSize).toBeGreaterThan(2 * 1024);
    expect(fbSize).toBeLessThanOrEqual(20 * 1024);
    expect(coreSize + extSize + fbSize).toBeLessThanOrEqual(2200 * 1024);

    expect(asciiSlice(fs.readFileSync(coreFontPath), 0, 4)).toBe('wOF2');
    expect(asciiSlice(fs.readFileSync(extFontPath), 0, 4)).toBe('wOF2');
    expect(asciiSlice(fs.readFileSync(fbFontPath), 0, 4)).toBe('wOF2');
    expect(fs.readFileSync(mszLicensePath, 'utf8')).toContain('SIL OPEN FONT LICENSE');
    expect(fs.readFileSync(kaiLicensePath, 'utf8')).toContain('SIL OPEN FONT LICENSE');
  });

  it('rashomon-brush（核心包 + 扩展包）+ 微补丁 100% 覆盖 chronicleClauses.ts 全仓所有汉字与标点及全部正卷结局输出（0 漏字）', async () => {
    const { fs, path, zlib, root } = await loadNodeHelpers();
    const coreCps = extractWoff2Codepoints(
      fs.readFileSync(path.join(root, 'public/fonts/rashomon-brush-core.woff2')),
      zlib
    );
    const extCps = extractWoff2Codepoints(
      fs.readFileSync(path.join(root, 'public/fonts/rashomon-brush-ext.woff2')),
      zlib
    );
    const fbCps = extractWoff2Codepoints(
      fs.readFileSync(path.join(root, 'public/fonts/rashomon-kai-fallback.woff2')),
      zlib
    );
    const brushCps = new Set<number>([...coreCps, ...extCps]);
    const coreWithFbCps = new Set<number>([...brushCps, ...fbCps]);

    const clausesSrc = fs.readFileSync(path.join(root, 'src/data/chronicleClauses.ts'), 'utf8');
    const uniqueHanzi = Array.from(new Set(clausesSrc)).filter((ch) => {
      const cp = ch.codePointAt(0)!;
      return cp >= 0x4e00 && cp <= 0x9fff;
    });
    const mszCoveredHanzi = uniqueHanzi.filter((ch) => brushCps.has(ch.codePointAt(0)!));
    // 马善政字体包（core + ext）须覆盖全仓定稿中马善政字库收录的 >99.5% 汉字
    expect(mszCoveredHanzi.length / uniqueHanzi.length).toBeGreaterThan(0.995);

    // 加上 11KB 生僻字微补丁后全 25 卷 chronicleClauses.ts 100% 覆盖（0 漏字）
    const missingInClauses: string[] = [];
    for (const ch of Array.from(new Set(clausesSrc))) {
      if (ch === '\r' || ch === '\n' || ch === '\t') continue;
      if (!coreWithFbCps.has(ch.codePointAt(0)!)) {
        missingInClauses.push(ch);
      }
    }
    expect(missingInClauses, `chronicleClauses.ts 存在漏字: ${missingInClauses.join('')}`).toEqual([]);

    // 额外校验全 25 卷 × 5 结局实际组装出的所有定稿卷宗字段 100% 命中（核心包 + 微补丁）
    const missingInAssembled = new Set<string>();
    for (const c of Object.values(PLAYABLE_CASES)) {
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
        const verticalCombined = [
          doc.docHeader,
          doc.docTitle,
          doc.eraCode,
          doc.authorRole,
          doc.redGloss,
          doc.commentaryLabel,
          doc.commentary,
          ...doc.clauses.map((cl) => cl.clause),
        ].join('');
        expect(
          verticalCombined,
          `${c.id}/${eid} 竖排卷宗字段不应含现代括号`
        ).not.toMatch(/[〔〕【】（）()]/);
        const combined = [
          doc.categoryLabel,
          doc.caseTitle,
          doc.docHeader,
          doc.docTitle,
          doc.eraCode,
          doc.authorRole,
          doc.redGloss,
          doc.commentaryLabel,
          doc.commentary,
          doc.hook,
          doc.grade,
          doc.stamp.join(''),
          ...doc.clauses.map((cl) => cl.clause),
        ].join('');
        for (const ch of combined) {
          if (!coreWithFbCps.has(ch.codePointAt(0)!)) {
            missingInAssembled.add(ch);
          }
        }
      }
    }
    expect(
      Array.from(missingInAssembled),
      `全 25 卷结局定稿输出存在漏字: ${Array.from(missingInAssembled).join('')}`
    ).toEqual([]);
  });

  it('核心包 + 扩展包 + 微补丁合集 100% 覆盖 src/cases/*.ts 与 src/ui/*.tsx 中全部中文字符（0 漏字）', async () => {
    const { fs, path, zlib, root } = await loadNodeHelpers();
    const unionCps = new Set<number>([
      ...extractWoff2Codepoints(
        fs.readFileSync(path.join(root, 'public/fonts/rashomon-brush-core.woff2')),
        zlib
      ),
      ...extractWoff2Codepoints(
        fs.readFileSync(path.join(root, 'public/fonts/rashomon-brush-ext.woff2')),
        zlib
      ),
      ...extractWoff2Codepoints(
        fs.readFileSync(path.join(root, 'public/fonts/rashomon-kai-fallback.woff2')),
        zlib
      ),
    ]);
    const dirs = [path.join(root, 'src/cases'), path.join(root, 'src/ui')];
    const missing = new Set<string>();
    for (const dir of dirs) {
      for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith('.ts') && !name.endsWith('.tsx')) continue;
        const content = fs.readFileSync(path.join(dir, name), 'utf8');
        for (const ch of content) {
          const cp = ch.codePointAt(0)!;
          if (cp >= 0x4e00 && cp <= 0x9fff && !unionCps.has(cp)) {
            missing.add(ch);
          }
        }
      }
    }
    expect(Array.from(missing), `src/cases 或 src/ui 存在未覆盖汉字: ${Array.from(missing).join('')}`).toEqual([]);
  });

  it('styles.css、rashomonBrushExt.css、sharePosterCanvas.ts、EndingScreen.tsx 与 server/index.mjs 均将 RashomonBrush 置于首位', async () => {
    const { fs, path, root } = await loadNodeHelpers();
    const stylesCss = fs.readFileSync(path.join(root, 'src/ui/styles.css'), 'utf8');
    const extCss = fs.readFileSync(path.join(root, 'src/ui/rashomonBrushExt.css'), 'utf8');
    const canvasTs = fs.readFileSync(path.join(root, 'src/ui/sharePosterCanvas.ts'), 'utf8');
    const endingTsx = fs.readFileSync(path.join(root, 'src/ui/EndingScreen.tsx'), 'utf8');
    const serverMjs = fs.readFileSync(path.join(root, 'server/index.mjs'), 'utf8');

    expect(stylesCss).toContain("@import './rashomonBrushExt.css';");
    expect(stylesCss).toContain("font-family: 'RashomonBrush'");
    expect(stylesCss).toContain("url('/fonts/rashomon-brush-core.woff2') format('woff2')");
    expect(stylesCss).toContain("font-family: 'RashomonKaiFallback'");
    expect(stylesCss).toContain("url('/fonts/rashomon-kai-fallback.woff2') format('woff2')");
    expect(stylesCss).toContain('font-display: swap');
    expect(stylesCss).toContain("--font-brush-body: 'RashomonBrush', 'RashomonKaiFallback'");
    expect(stylesCss).toContain("--font-brush-title: 'RashomonBrush', 'RashomonKaiFallback'");
    expect(stylesCss).toContain("--font-brush-gloss: 'RashomonBrush', 'RashomonKaiFallback'");
    expect(stylesCss).not.toMatch(/font-family:\s*'Kaiti SC'/);
    expect(stylesCss).not.toMatch(/https?:\/\/.*fonts/i);

    expect(extCss).toContain("font-family: 'RashomonBrush'");
    expect(extCss).toContain("url('/fonts/rashomon-brush-ext.woff2') format('woff2')");

    expect(canvasTs).toContain("BRUSH_BODY_FONT = \"'RashomonBrush', 'RashomonKaiFallback'");
    expect(canvasTs).toContain("BRUSH_TITLE_FONT = \"'RashomonBrush', 'RashomonKaiFallback'");
    expect(canvasTs).toContain('export async function ensureChronicleFontLoaded');
    expect(canvasTs).toContain('document.fonts.load(\'400 24px "RashomonBrush"\'');
    expect(canvasTs).toContain('document.fonts.check(\'16px "RashomonBrush"\')');

    expect(endingTsx).toContain('await ensureChronicleFontLoaded');
    expect(endingTsx).toContain('ensurePosterLogoLoaded');
    expect(endingTsx).toContain('<Emblem size={22} className="poster-brand-logo" />');
    expect(canvasTs).toContain('export async function ensurePosterLogoLoaded');
    expect(canvasTs).toContain('export function drawRashomonLogoVector');
    expect(endingTsx).not.toContain('〔{doc.docHeader}〕');
    expect(endingTsx).toContain('<span className="tag-bracket">{doc.docHeader}</span>');
    expect(serverMjs).toContain("'.woff2': 'font/woff2'");
  });

  it('9:16 分享长图 Canvas 渲染器在全 5 种古籍载体与完整/墨涂双模式下均于「羅生門」左侧绘制游戏 Logo（支持同步矢量兜底与预加载图片）', async () => {
    const { drawRashomonLogoVector, renderSharePosterCanvas } = await import('../src/ui/sharePosterCanvas');

    const drawCalls: Array<{ op: string; args: unknown[] }> = [];
    const makeMockCtx = () => {
      const grad = { addColorStop: () => {} };
      return {
        scale: (...args: unknown[]) => drawCalls.push({ op: 'scale', args }),
        save: () => drawCalls.push({ op: 'save', args: [] }),
        restore: () => drawCalls.push({ op: 'restore', args: [] }),
        translate: (...args: unknown[]) => drawCalls.push({ op: 'translate', args }),
        rotate: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        arc: () => {},
        fill: () => drawCalls.push({ op: 'fill', args: [] }),
        stroke: () => drawCalls.push({ op: 'stroke', args: [] }),
        fillRect: (...args: unknown[]) => drawCalls.push({ op: 'fillRect', args }),
        strokeRect: () => {},
        drawImage: (...args: unknown[]) => drawCalls.push({ op: 'drawImage', args }),
        fillText: (...args: unknown[]) => drawCalls.push({ op: 'fillText', args }),
        measureText: (txt: string) => ({ width: txt.length * 10 }),
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        font: '',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        textAlign: 'left',
        textBaseline: 'alphabetic',
        shadowColor: '',
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
      };
    };

    const prevDoc = (globalThis as unknown as { document?: unknown }).document;
    (globalThis as unknown as { document: unknown }).document = {
      createElement: (tag: string) => {
        if (tag === 'canvas') {
          return { width: 0, height: 0, getContext: () => makeMockCtx() };
        }
        return {};
      },
    };

    try {
      // 覆盖 5 种不同古籍载体代表卷宗
      const representativeIds = ['shaqiu-zhimou', 'xuanwumen', 'zhuying-fusheng', 'hongwan', 'cima'];
      for (const caseId of representativeIds) {
        const def = PLAYABLE_CASES[caseId];
        const ended = resolveVerdict(createInitialGameState(def), {});
        const doc = assembleChronicle(ended);

        for (const redacted of [false, true]) {
          drawCalls.length = 0;
          // 1) 无 logoImage 时走同步矢量兜底绘制
          renderSharePosterCanvas(doc, { redacted, scale: 2 });
          const logoTranslate = drawCalls.find(
            (c) => c.op === 'translate' && Number(c.args[0]) === 12 && Number(c.args[1]) === 10
          );
          expect(logoTranslate, `${caseId} redacted=${redacted} should draw vector logo at (12,10)`).toBeDefined();
          const firstBrandChar = drawCalls.find((c) => c.op === 'fillText' && c.args[0] === '羅');
          expect(firstBrandChar).toBeDefined();
          expect(Number(firstBrandChar!.args[1])).toBeGreaterThan(12 + 24);

          // 2) 传入已加载 logoImage 时调用 drawImage 绘制于「羅生門」左侧
          drawCalls.length = 0;
          const fakeImg = { complete: true, naturalWidth: 96, naturalHeight: 96 } as unknown as HTMLImageElement;
          renderSharePosterCanvas(doc, { redacted, scale: 2, logoImage: fakeImg });
          const imgDraw = drawCalls.find((c) => c.op === 'drawImage' && c.args[0] === fakeImg);
          expect(imgDraw, `${caseId} redacted=${redacted} should drawImage logo`).toBeDefined();
          expect(imgDraw!.args.slice(1)).toEqual([12, 10, 24, 24]);
        }
      }

      // 单独验证矢量徽标函数无异常绘制
      drawCalls.length = 0;
      drawRashomonLogoVector(makeMockCtx() as unknown as CanvasRenderingContext2D, 12, 10, 24);
      expect(drawCalls.filter((c) => c.op === 'fillRect').length).toBeGreaterThanOrEqual(6);
    } finally {
      (globalThis as unknown as { document?: unknown }).document = prevDoc;
    }
  });
});
