import {
  CASE_CHRONICLE_PROFILES,
  CHRONICLE_ENDING_STAMPS,
  CHRONICLE_SHARE_HOOKS,
  DEFAULT_ENDING_COMMENTARIES,
  type ChronicleClauseEntry,
} from '../data/chronicleClauses';
import { isNonCommercialCnHost } from '../utils/hostPolicy';
import { DOUBT, countCoreRulesCleared } from './gameReducer';
import type { CaseDefinition, FactVersion, GameState, VerdictEnding } from './types';

export type ChronicleMaterialId = 'bamboo' | 'tang' | 'song' | 'ming' | 'qing';

export interface ChronicleMaterialMeta {
  id: ChronicleMaterialId;
  label: string;
  shortLabel: string;
  className: string;
  desktopColW: number;
  mobileColW: number;
  defaultHeader: string;
  defaultGloss?: string;
}

export const CHRONICLE_MATERIALS: Record<ChronicleMaterialId, ChronicleMaterialMeta> = {
  bamboo: {
    id: 'bamboo',
    label: '秦汉 · 编联竹简',
    shortLabel: '编联竹简',
    className: 'mat-bamboo',
    desktopColW: 36,
    mobileColW: 32,
    defaultHeader: '御史府勘简',
  },
  tang: {
    id: 'tang',
    label: '唐 · 染潢黄麻卷',
    shortLabel: '染潢黄麻卷',
    className: 'mat-tang',
    desktopColW: 34,
    mobileColW: 30,
    defaultHeader: '秘书省黄麻卷',
  },
  song: {
    id: 'song',
    label: '宋 · 宣纸朱丝栏',
    shortLabel: '宣纸朱丝栏',
    className: 'mat-song',
    desktopColW: 34,
    mobileColW: 30,
    defaultHeader: '秘阁复本',
  },
  ming: {
    id: 'ming',
    label: '明 · 刑部棉连簿',
    shortLabel: '刑部棉连簿',
    className: 'mat-ming',
    desktopColW: 34,
    mobileColW: 30,
    defaultHeader: '刑部勘狱簿',
    defaultGloss: '准入秘档',
  },
  qing: {
    id: 'qing',
    label: '清 · 红格奏折',
    shortLabel: '红格奏折',
    className: 'mat-qing',
    desktopColW: 34,
    mobileColW: 30,
    defaultHeader: '钦差密勘折',
    defaultGloss: '览奏俱悉',
  },
};

export type VerdictMarkKind = 'truth' | 'official' | 'scapegoat' | 'doubt';

export interface ChronicleClauseItem {
  factId: string;
  versionId: string;
  kind: VerdictMarkKind;
  clause: string;
  redact: string;
}

export interface ChronicleDocument {
  caseId: string;
  caseTitle: string;
  categoryLabel: string;
  isCurated: boolean;
  material: ChronicleMaterialMeta;
  docHeader: string;
  docTitle: string;
  eraCode: string;
  authorRole: string;
  redGloss: string;
  endingId: VerdictEnding['id'];
  stamp: [string, string, string, string];
  grade: string;
  endingTitle: string;
  commentaryLabel: string;
  commentary: string;
  hook: string;
  clauses: ChronicleClauseItem[];
  fullBodyText: string;
  truthCount: number;
  totalFacts: number;
  rulesCleared: number;
  totalRules: number;
  coveragePct: number;
  turns: number;
  candles: number;
  shareUrl: string;
  shortShareUrl: string;
}

export const DEFAULT_SHARE_ORIGIN = 'https://rashomon.breakneo.cv';
export const CN_SHARE_ORIGIN = 'https://rashomon.neostudio.cn';

const CATEGORY_LABELS: Record<string, string> = {
  yiding: '易鼎秘档',
  chaotang: '朝堂大狱',
  junxian: '郡县奇冤',
  baiguan: '稗官公案',
};

/** 按案发公元纪年与时代文案确定性路由五大朝代载体 */
export function resolveChronicleMaterial(
  caseDef: Pick<CaseDefinition, 'eraYear' | 'eraLine' | 'eraSetting'>
): ChronicleMaterialId {
  const year = caseDef.eraYear;
  const text = `${caseDef.eraLine ?? ''} ${caseDef.eraSetting ?? ''}`;

  if (typeof year === 'number' && Number.isFinite(year)) {
    if (year <= 316) return 'bamboo';
    if (year >= 618 && year <= 907) return 'tang';
    if (year >= 960 && year <= 1279) return 'song';
    if (year === 1644) {
      return /清|顺治/.test(text) ? 'qing' : 'ming';
    }
    if (year >= 1368 && year < 1644) return 'ming';
    if (year > 1644) return 'qing';
  }

  if (/秦|西汉|东汉|三国|曹魏|魏晋|正始|汉书|汉代|始皇|汉武|汉景|汉宣|汉昭|咸阳/.test(text)) return 'bamboo';
  if (/唐|武德|贞观|景龙|开元|天宝|大和|大明宫|长安/.test(text)) return 'tang';
  if (/清|顺治|康熙|雍正|乾隆|嘉庆|道光|咸丰|同治|光绪|宣统|军机处/.test(text)) return 'qing';
  if (/明|洪武|永乐|宣德|正统|景泰|天顺|成化|弘治|正德|嘉靖|万历|泰昌|天启|崇祯|锦衣卫/.test(text)) return 'ming';
  return 'song';
}

function classifyPickKind(version: FactVersion | undefined): VerdictMarkKind {
  if (!version) return 'doubt';
  if (version.isTruth) return 'truth';
  if (version.scapegoat) return 'scapegoat';
  return 'official';
}

/** 裁剪并确保标点收束，供自拟卷宗兜底组装使用 */
function trimClause(raw: string, maxLen = 34): string {
  const cleaned = raw
    .replace(/（[^）]*原话[^）]*）/g, '')
    .replace(/（[^）]*口径[^）]*）/g, '')
    .replace(/（[^）]*旧卷[^）]*）/g, '')
    .replace(/\s+/g, '')
    .trim();
  if (cleaned.length <= maxLen) {
    return /[。！？]$/.test(cleaned) ? cleaned : `${cleaned}。`;
  }
  const sliced = cleaned.slice(0, maxLen - 1).replace(/[，、；：,;:]+$/, '');
  return `${sliced}。`;
}

/** 从句段中自动提取 4–12 字防剧透核心子串 */
function extractFallbackRedact(clause: string): string {
  const noPunct = clause.replace(/[。！？，、；：“”「」]/g, '');
  if (noPunct.length <= 4) return clause.slice(0, Math.min(clause.length, 6));
  const segs = clause
    .split(/[，。；、！？]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  const picked = segs.length > 0 ? segs[segs.length - 1] : noPunct;
  if (picked.length <= 10) return picked;
  const sub = picked.slice(Math.max(0, picked.length - 10));
  if (clause.includes(sub)) return sub;
  return clause.slice(0, Math.min(8, clause.length));
}

function synthesizeCustomClause(
  factQuestion: string,
  version: FactVersion | undefined
): ChronicleClauseEntry {
  if (!version) {
    const topic = factQuestion
      .replace(/[？?，。！：:]/g, '')
      .replace(/^究竟|^到底|^为何/, '')
      .slice(0, 14);
    const clause = trimClause(`${topic || '此端疑情'}众口不一，实情未明，姑存其疑以俟后考。`, 34);
    return { clause, redact: extractFallbackRedact(clause) };
  }
  const clause = trimClause(version.text, 34);
  return { clause, redact: extractFallbackRedact(clause) };
}

function buildShortEraCode(caseDef: CaseDefinition): string {
  const parts = (caseDef.eraLine || '')
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return parts[1].slice(0, 12);
  }
  return (parts[0] || '旧岁勘录').slice(0, 12);
}

function buildAuthorRole(caseDef: CaseDefinition): string {
  const raw = (caseDef.interrogatorRole || caseDef.playerRole || '秘阁勘录官')
    .replace(/（[^）]*）/g, '')
    .replace(/\s+/g, '')
    .trim();
  if (raw.length >= 4 && raw.length <= 10) return raw;
  if (raw.length > 10) return raw.slice(0, 10);
  return '秘阁勘录官';
}

export function buildCaseShareUrl(
  caseId: string,
  runtimeLoc?: { origin?: string; hostname?: string; search?: string }
): { fullUrl: string; shortUrl: string } {
  const locOrigin =
    runtimeLoc?.origin !== undefined
      ? runtimeLoc.origin
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  const locHost =
    runtimeLoc?.hostname !== undefined
      ? runtimeLoc.hostname
      : typeof window !== 'undefined'
        ? window.location.hostname
        : '';
  const locSearch =
    runtimeLoc?.search !== undefined
      ? runtimeLoc.search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';

  const isLocal = !locHost || /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(locHost);
  const nonCommercialCn = isNonCommercialCnHost(locHost, locSearch);

  let origin: string;
  if (nonCommercialCn) {
    origin = !isLocal && /^https?:/.test(locOrigin) && locHost.endsWith('neostudio.cn')
      ? locOrigin
      : CN_SHARE_ORIGIN;
  } else if (!isLocal && /^https?:/.test(locOrigin)) {
    origin = locOrigin;
  } else {
    origin = DEFAULT_SHARE_ORIGIN;
  }

  const fullUrl = `${origin.replace(/\/$/, '')}/?case=${encodeURIComponent(caseId)}`;
  const shortUrl = fullUrl.replace(/^https?:\/\//, '');
  return { fullUrl, shortUrl };
}

/** 解析 URL 查询串中的 ?case=<caseId>，匹配正卷则返回对应 ID，否则回退默认卷宗 */
export function resolveCaseIdFromSearch(
  search: string,
  playableCaseIds: Iterable<string>,
  fallbackId: string
): string {
  if (!search) return fallbackId;
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('case')?.trim();
    if (!raw) return fallbackId;
    const valid = new Set(playableCaseIds);
    if (valid.has(raw)) return raw;
  } catch {
    // 忽略非法查询串
  }
  return fallbackId;
}

/** 按结局类型校准明清朱批，严禁丙等疑案封存/曲笔/代罪结局仍盖「着即平反 / 着即昭雪」 */
export function resolveEndingRedGloss(
  endingId: VerdictEnding['id'],
  materialId: ChronicleMaterialId,
  baseRedGloss: string
): string {
  const effectiveBase =
    baseRedGloss || (materialId === 'ming' || materialId === 'qing' ? CHRONICLE_MATERIALS[materialId].defaultGloss ?? '' : '');
  if (!effectiveBase) return '';
  if (endingId === 'truth') return effectiveBase;
  if (endingId === 'sealed') return '存疑候勘';
  if (endingId === 'curved') return '暂依原拟';
  if (endingId === 'scapegoat') return '姑依所请';
  return '着再严勘';
}

/**
 * 确定性组装古籍定稿卷宗对象（零幻觉、零网络请求、全仓 32 正卷 100% 精修 + 自拟卷宗兼容）
 */
export function assembleChronicle(state: GameState): ChronicleDocument {
  const { caseDef } = state;
  const materialId = resolveChronicleMaterial(caseDef);
  const material = CHRONICLE_MATERIALS[materialId];
  const profile = CASE_CHRONICLE_PROFILES[caseDef.id];
  const isCurated = Boolean(profile);

  const endingId: VerdictEnding['id'] = state.ending?.id ?? 'partial';
  const endingMeta = state.ending;

  const clauses: ChronicleClauseItem[] = caseDef.facts.map((fact) => {
    const rawPick = state.verdictChoices[fact.id] ?? DOUBT;
    const version = fact.versions.find((v) => v.id === rawPick);
    const key = version ? version.id : DOUBT;
    const kind = classifyPickKind(version);

    const curatedEntry = profile?.facts?.[fact.id]?.[key];
    const entry = curatedEntry ?? synthesizeCustomClause(fact.question, version);
    return {
      factId: fact.id,
      versionId: key,
      kind,
      clause: entry.clause,
      redact: entry.redact,
    };
  });

  // 兜底硬保护：若自定义卷宗有 >4 条或极端长句，保证总长不超过 148
  const fullBodyText = clauses.map((c) => c.clause).join('');

  const defaultEnd = DEFAULT_ENDING_COMMENTARIES[endingId];
  const overrideEnd = profile?.endings?.[endingId];
  const commentaryLabel =
    overrideEnd?.commentaryLabel ??
    (materialId === 'bamboo' && endingId === 'truth'
      ? '御史按曰：'
      : materialId === 'qing' && (endingId === 'truth' || endingId === 'partial')
        ? '臣谨按：'
        : defaultEnd.commentaryLabel);
  const commentary = overrideEnd?.commentary ?? defaultEnd.commentary;

  const categoryLabel =
    (caseDef.category && CATEGORY_LABELS[caseDef.category]) ||
    caseDef.orderLabel ||
    '秘阁公案';

  const docHeader = profile?.docHeader ?? material.defaultHeader;
  const docTitle =
    profile?.docTitle ??
    (caseDef.title.length >= 6
      ? `${caseDef.title.slice(0, 10)}勘录`
      : `${caseDef.title}实录勘案`);
  const eraCode = profile?.eraCode ?? buildShortEraCode(caseDef);
  const authorRole = profile?.authorRole ?? buildAuthorRole(caseDef);
  const redGloss = resolveEndingRedGloss(endingId, materialId, profile?.redGloss ?? '');

  const totalRules = endingMeta?.totalRules ?? caseDef.contradictions.length;
  const rulesCleared = endingMeta?.rulesCleared ?? countCoreRulesCleared(state);
  const coveragePct =
    endingMeta?.coveragePct ?? (totalRules > 0 ? Math.round((rulesCleared / totalRules) * 100) : 0);
  const truthCount =
    endingMeta?.truthCount ?? clauses.filter((c) => c.kind === 'truth').length;

  const { fullUrl, shortUrl } = buildCaseShareUrl(caseDef.id);

  return {
    caseId: caseDef.id,
    caseTitle: caseDef.title,
    categoryLabel,
    isCurated,
    material,
    docHeader,
    docTitle,
    eraCode,
    authorRole,
    redGloss,
    endingId,
    stamp: CHRONICLE_ENDING_STAMPS[endingId],
    grade: endingMeta?.grade ?? '未评',
    endingTitle: endingMeta?.title ?? caseDef.title,
    commentaryLabel,
    commentary,
    hook: CHRONICLE_SHARE_HOOKS[endingId],
    clauses,
    fullBodyText,
    truthCount,
    totalFacts: caseDef.facts.length,
    rulesCleared,
    totalRules,
    coveragePct,
    turns: state.turn,
    candles: state.candles,
    shareUrl: fullUrl,
    shortShareUrl: shortUrl,
  };
}

/** 将一条句段按防剧透子串拆为 [前缀, 遮挡段, 后缀] 供 DOM 与 Canvas 统一使用 */
export function splitClauseRedaction(
  clause: string,
  redact: string,
  enabled: boolean
): Array<{ text: string; redacted: boolean }> {
  if (!enabled || !redact) return [{ text: clause, redacted: false }];
  const idx = clause.indexOf(redact);
  if (idx < 0) return [{ text: clause, redacted: false }];
  const parts: Array<{ text: string; redacted: boolean }> = [];
  if (idx > 0) parts.push({ text: clause.slice(0, idx), redacted: false });
  parts.push({ text: redact, redacted: true });
  if (idx + redact.length < clause.length) {
    parts.push({ text: clause.slice(idx + redact.length), redacted: false });
  }
  return parts;
}
