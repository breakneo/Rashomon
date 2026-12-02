import type { CaseDefinition } from '../engine/types';
import { ZHUYING_CASE, type CaseCatalogCard } from './zhuying';
import { SHIWUGUAN_CASE } from './shiwuguan';
import { HONGWAN_CASE } from './hongwan';
import { GANLU_CASE } from './ganlu';

export const PLAYABLE_CASES: Record<string, CaseDefinition> = {
  [ZHUYING_CASE.id]: ZHUYING_CASE,
  [SHIWUGUAN_CASE.id]: SHIWUGUAN_CASE,
  [HONGWAN_CASE.id]: HONGWAN_CASE,
  [GANLU_CASE.id]: GANLU_CASE,
};

export const DEFAULT_CASE_ID = ZHUYING_CASE.id;

export const ALL_CASE_CATALOG: CaseCatalogCard[] = [
  { id: ZHUYING_CASE.id, orderLabel: '卷宗壹', title: '烛影斧声', eraTag: '北宋 · 开宝九年', playable: true },
  { id: SHIWUGUAN_CASE.id, orderLabel: '卷宗贰', title: '十五贯', eraTag: '明 · 苏州无锡', playable: true },
  { id: HONGWAN_CASE.id, orderLabel: '卷宗叁', title: '红丸案', eraTag: '明 · 泰昌元年', playable: true },
  { id: GANLU_CASE.id, orderLabel: '卷宗陆', title: '甘露之变', eraTag: '唐 · 大和九年', playable: true },
  { id: 'custom-case', orderLabel: '自拟卷宗', title: '自定义公案', eraTag: '任选史料疑案', playable: false, custom: true },
];

export function getCaseById(caseId: string): CaseDefinition {
  return PLAYABLE_CASES[caseId] ?? ZHUYING_CASE;
}

export { ZHUYING_CASE, SHIWUGUAN_CASE, HONGWAN_CASE, GANLU_CASE };
