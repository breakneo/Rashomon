/**
 * 《罗生门》宿主感知策略（个人非经营性 ICP 隔离 × 非 .cn 极客开源推广）
 *
 * - 当站点运行于 neostudio.cn / *.neostudio.cn 或显式带 ?hostMode=cn 时，
 *   严格关闭任何定价调研、预约、商业或外链推广组件，仅保留纯净历史公案体验。
 * - 当站点运行于魔搭（*.ms.show / modelscope.cn）、rashomon.breakneo.cv、localhost
 *   或显式带 ?hostMode=promo 时，启用克制的极客开源推广与无 PII 早鸟意愿轻调研。
 */

export const GITHUB_REPO_URL = 'https://github.com/breakneo/Rashomon';
export const GITHUB_RELEASES_URL = 'https://github.com/breakneo/Rashomon/releases';
export const DEFAULT_SHARE_ORIGIN = 'https://rashomon.breakneo.cv';
export const CN_SHARE_ORIGIN = 'https://rashomon.neostudio.cn';

export const GOLDEN_ACE_CASE_IDS = Object.freeze([
  'yangnaiwu',
  'gaopingling',
  'cima',
  'ganlu-zhibian',
] as const);

const GOLDEN_ACE_SET = new Set<string>(GOLDEN_ACE_CASE_IDS);

function normalizeHost(rawHostname: string): string {
  return rawHostname.trim().toLowerCase().replace(/:\d+$/, '');
}

/**
 * 判断当前是否处于 .cn 个人非经营性 ICP 隔离模式
 */
export function isNonCommercialCnHost(hostname?: string, search?: string): boolean {
  const effectiveSearch =
    search !== undefined ? search : typeof window !== 'undefined' ? window.location.search : '';

  if (effectiveSearch) {
    try {
      const mode = (new URLSearchParams(effectiveSearch).get('hostMode') || '').trim().toLowerCase();
      if (mode === 'cn') return true;
      if (mode === 'promo') return false;
    } catch {
      // 忽略非法查询串
    }
  }

  const effectiveHost = normalizeHost(
    hostname !== undefined ? hostname : typeof window !== 'undefined' ? window.location.hostname : ''
  );

  if (!effectiveHost) return false;
  return effectiveHost === 'neostudio.cn' || effectiveHost.endsWith('.neostudio.cn');
}

export function isModelScopeHost(hostname?: string): boolean {
  const effectiveHost = normalizeHost(
    hostname !== undefined ? hostname : typeof window !== 'undefined' ? window.location.hostname : ''
  );
  if (!effectiveHost) return false;
  return (
    effectiveHost === 'modelscope.cn' ||
    effectiveHost.endsWith('.modelscope.cn') ||
    effectiveHost.endsWith('.ms.show')
  );
}

export function isGoldenAceCase(caseId: string): boolean {
  return GOLDEN_ACE_SET.has(caseId);
}

export interface HostPolicy {
  isNonCommercialCn: boolean;
  isModelScope: boolean;
  showOpenSourcePromo: boolean;
  showCollectorSurvey: boolean;
}

export function getHostPolicy(hostname?: string, search?: string): HostPolicy {
  const nonCommercialCn = isNonCommercialCnHost(hostname, search);
  return {
    isNonCommercialCn: nonCommercialCn,
    isModelScope: isModelScopeHost(hostname),
    showOpenSourcePromo: !nonCommercialCn,
    showCollectorSurvey: !nonCommercialCn,
  };
}
