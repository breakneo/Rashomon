import type { CaseDefinition } from '../engine/types';
import { ZHUYING_CASE, type CaseCatalogCard } from './zhuying';
import { SHIWUGUAN_CASE } from './shiwuguan';
import { HONGWAN_CASE } from './hongwan';
import { SHAQIU_CASE } from './shaqiu';
import { XUANWUMEN_CASE } from './xuanwumen';
import { GANLU_CASE } from './ganlu';
import { FENGBOTING_CASE } from './fengboting';
import { LIANGHUAI_CASE } from './lianghuai';
import { DONGHAI_CASE } from './donghai';
import { CHENGYIBO_CASE } from './chengyibo';

export const PLAYABLE_CASES: Record<string, CaseDefinition> = {
  [ZHUYING_CASE.id]: ZHUYING_CASE,
  [SHIWUGUAN_CASE.id]: SHIWUGUAN_CASE,
  [HONGWAN_CASE.id]: HONGWAN_CASE,
  [SHAQIU_CASE.id]: SHAQIU_CASE,
  [XUANWUMEN_CASE.id]: XUANWUMEN_CASE,
  [GANLU_CASE.id]: GANLU_CASE,
  [FENGBOTING_CASE.id]: FENGBOTING_CASE,
  [LIANGHUAI_CASE.id]: LIANGHUAI_CASE,
  [DONGHAI_CASE.id]: DONGHAI_CASE,
  [CHENGYIBO_CASE.id]: CHENGYIBO_CASE,
};

export const DEFAULT_CASE_ID = ZHUYING_CASE.id;

export const ALL_CASE_CATALOG: CaseCatalogCard[] = [
  { id: ZHUYING_CASE.id, orderLabel: '卷宗壹', title: '烛影斧声', eraTag: '北宋 · 开宝九年', playable: true, difficultyTier: 1 },
  { id: SHIWUGUAN_CASE.id, orderLabel: '卷宗贰', title: '十五贯', eraTag: '明 · 苏州无锡', playable: true, difficultyTier: 1 },
  { id: HONGWAN_CASE.id, orderLabel: '卷宗叁', title: '红丸案', eraTag: '明 · 泰昌元年', playable: true, difficultyTier: 1 },
  { id: SHAQIU_CASE.id, orderLabel: '卷宗肆', title: '沙丘之谋', eraTag: '秦 · 始皇三十七年', playable: true, difficultyTier: 1 },
  { id: XUANWUMEN_CASE.id, orderLabel: '卷宗伍', title: '玄武门密档', eraTag: '唐 · 武德九年', playable: true, difficultyTier: 1 },
  { id: GANLU_CASE.id, orderLabel: '卷宗陆', title: '甘露之变', eraTag: '唐 · 大和九年', playable: true, difficultyTier: 2 },
  { id: FENGBOTING_CASE.id, orderLabel: '卷宗柒', title: '风波亭狱案', eraTag: '南宋 · 绍兴十一年', playable: true, difficultyTier: 2 },
  { id: LIANGHUAI_CASE.id, orderLabel: '卷宗捌', title: '两淮盐引泄密案', eraTag: '清 · 乾隆三十三年', playable: true, difficultyTier: 2 },
  { id: DONGHAI_CASE.id, orderLabel: '卷宗玖', title: '东海孝妇案', eraTag: '西汉 · 东海郡', playable: true, difficultyTier: 2 },
  { id: CHENGYIBO_CASE.id, orderLabel: '卷宗拾', title: '诚意伯毒药案', eraTag: '明 · 洪武十三年', playable: true, difficultyTier: 2 },
];

export function getCaseById(caseId: string): CaseDefinition {
  return PLAYABLE_CASES[caseId] ?? ZHUYING_CASE;
}

export {
  ZHUYING_CASE,
  SHIWUGUAN_CASE,
  HONGWAN_CASE,
  SHAQIU_CASE,
  XUANWUMEN_CASE,
  GANLU_CASE,
  FENGBOTING_CASE,
  LIANGHUAI_CASE,
  DONGHAI_CASE,
  CHENGYIBO_CASE,
};
