import type { CaseDefinition } from '../engine/types';
import {
  ALL_CASE_CATALOG,
  CATALOG_BY_CATEGORY,
  CASE_CATALOG_MAP,
  CASE_LOADERS,
  DEFAULT_CASE_ID,
  PLAYABLE_CASE_IDS,
  getCachedCaseById,
  getCatalogCardById,
  isBuiltinCaseId,
  loadAllCases,
  loadCaseById,
  prefetchCaseById,
  type CaseCatalogCard,
} from './catalog';
import { ZHUYING_CASE } from './zhuying';
import { SHIWUGUAN_CASE } from './shiwuguan';
import { HONGWAN_CASE } from './hongwan';
import { SHAQIU_CASE } from './shaqiu';
import { XUANWUMEN_CASE } from './xuanwumen';
import { GANLU_CASE } from './ganlu';
import { FENGBOTING_CASE } from './fengboting';
import { LIANGHUAI_CASE } from './lianghuai';
import { DONGHAI_CASE } from './donghai';
import { CHENGYIBO_CASE } from './chengyibo';
import { CHAOCUO_CASE } from './chaocuo';
import { JINGLONG_CASE } from './jinglong';
import { TONGZHOU_CASE } from './tongzhou';
import { KANPIXUE_CASE } from './kanpixue';
import { SHANYANG_CASE } from './shanyang';
import { WUTAI_CASE } from './wutai';
import { YUQIAN_CASE } from './yuqian';
import { HONGFUYUAN_CASE } from './hongfuyuan';
import { ZHENPING_CASE } from './zhenping';
import { HONGDONG_CASE } from './hongdong';
import { YINGTAI_CASE } from './yingtai';
import { BEIQUE_CASE } from './beique';
import { AYUN_CASE } from './ayun';
import { YANZHI_CASE } from './yanzhi';
import { PANYU_CASE } from './panyu';
import { KONGYIN_CASE } from './kongyin';
import { WUPENJI_CASE } from './wupenji';
import { YANGNAIWU_CASE } from './yangnaiwu';
import { SHENXIAOXIA_CASE } from './shenxiaoxia';
import { DINGYOU_CASE } from './dingyou';
import { GAOPINGLING_CASE } from './gaopingling';
import { CIMA_CASE } from './cima';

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
  [CHAOCUO_CASE.id]: CHAOCUO_CASE,
  [JINGLONG_CASE.id]: JINGLONG_CASE,
  [TONGZHOU_CASE.id]: TONGZHOU_CASE,
  [KANPIXUE_CASE.id]: KANPIXUE_CASE,
  [SHANYANG_CASE.id]: SHANYANG_CASE,
  [WUTAI_CASE.id]: WUTAI_CASE,
  [YUQIAN_CASE.id]: YUQIAN_CASE,
  [HONGFUYUAN_CASE.id]: HONGFUYUAN_CASE,
  [ZHENPING_CASE.id]: ZHENPING_CASE,
  [HONGDONG_CASE.id]: HONGDONG_CASE,
  [YINGTAI_CASE.id]: YINGTAI_CASE,
  [BEIQUE_CASE.id]: BEIQUE_CASE,
  [AYUN_CASE.id]: AYUN_CASE,
  [YANZHI_CASE.id]: YANZHI_CASE,
  [PANYU_CASE.id]: PANYU_CASE,
  [KONGYIN_CASE.id]: KONGYIN_CASE,
  [WUPENJI_CASE.id]: WUPENJI_CASE,
  [YANGNAIWU_CASE.id]: YANGNAIWU_CASE,
  [SHENXIAOXIA_CASE.id]: SHENXIAOXIA_CASE,
  [DINGYOU_CASE.id]: DINGYOU_CASE,
  [GAOPINGLING_CASE.id]: GAOPINGLING_CASE,
  [CIMA_CASE.id]: CIMA_CASE,
};

export function getCaseById(caseId: string): CaseDefinition {
  return PLAYABLE_CASES[caseId] ?? ZHUYING_CASE;
}

export {
  ALL_CASE_CATALOG,
  CATALOG_BY_CATEGORY,
  CASE_CATALOG_MAP,
  CASE_LOADERS,
  DEFAULT_CASE_ID,
  PLAYABLE_CASE_IDS,
  getCachedCaseById,
  getCatalogCardById,
  isBuiltinCaseId,
  loadAllCases,
  loadCaseById,
  prefetchCaseById,
};
export type { CaseCatalogCard };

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
  CHAOCUO_CASE,
  JINGLONG_CASE,
  TONGZHOU_CASE,
  KANPIXUE_CASE,
  SHANYANG_CASE,
  WUTAI_CASE,
  YUQIAN_CASE,
  HONGFUYUAN_CASE,
  ZHENPING_CASE,
  HONGDONG_CASE,
  YINGTAI_CASE,
  BEIQUE_CASE,
  AYUN_CASE,
  YANZHI_CASE,
  PANYU_CASE,
  KONGYIN_CASE,
  WUPENJI_CASE,
  YANGNAIWU_CASE,
  SHENXIAOXIA_CASE,
  DINGYOU_CASE,
  GAOPINGLING_CASE,
  CIMA_CASE,
};
