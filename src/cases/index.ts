import type { CaseCategory, CaseDefinition } from '../engine/types';
import { CASE_CATEGORIES, sortCategoryCases } from '../engine/progression';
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

export const DEFAULT_CASE_ID = ZHUYING_CASE.id;

const RAW_CATALOG: Omit<CaseCatalogCard, 'orderLabel'>[] = [
  // 易鼎秘档（2 一阶 + 2 二阶 + 2 三阶 + 1 四阶）
  { id: ZHUYING_CASE.id, title: '烛影斧声', eraTag: '北宋 · 开宝九年', eraYear: 976, category: 'yiding', playable: true, difficultyTier: 1, addedAt: '2026-11-28' },
  { id: JINGLONG_CASE.id, title: '景龙毒饼案', eraTag: '唐 · 景龙四年', eraYear: 710, category: 'yiding', playable: true, difficultyTier: 1, addedAt: '2026-12-04' },
  { id: HONGWAN_CASE.id, title: '红丸案', eraTag: '明 · 泰昌元年', eraYear: 1620, category: 'yiding', playable: true, difficultyTier: 2, addedAt: '2026-11-29' },
  { id: SHAQIU_CASE.id, title: '沙丘之谋', eraTag: '秦 · 始皇三十七年', eraYear: -210, category: 'yiding', playable: true, difficultyTier: 2, addedAt: '2026-11-30' },
  { id: XUANWUMEN_CASE.id, title: '玄武门密档', eraTag: '唐 · 武德九年', eraYear: 626, category: 'yiding', playable: true, difficultyTier: 3, addedAt: '2026-11-30' },
  { id: YINGTAI_CASE.id, title: '瀛台暴崩案', eraTag: '清 · 光绪三十四年', eraYear: 1908, category: 'yiding', playable: true, difficultyTier: 3, addedAt: '2026-12-04' },
  { id: GANLU_CASE.id, title: '甘露之变', eraTag: '唐 · 大和九年', eraYear: 835, category: 'yiding', playable: true, difficultyTier: 4, addedAt: '2026-12-01' },
  { id: GAOPINGLING_CASE.id, title: '高平陵洛水盟', eraTag: '三国曹魏 · 正始十年', eraYear: 249, category: 'yiding', playable: true, difficultyTier: 5, addedAt: '2026-12-06' },
  // 朝堂大狱（2 一阶 + 2 二阶 + 2 三阶 + 1 四阶）
  { id: CHAOCUO_CASE.id, title: '东市斩晁错案', eraTag: '西汉 · 景帝前元三年', eraYear: -154, category: 'chaotang', playable: true, difficultyTier: 1, addedAt: '2026-12-04' },
  { id: FENGBOTING_CASE.id, title: '风波亭狱案', eraTag: '南宋 · 绍兴十一年', eraYear: 1142, category: 'chaotang', playable: true, difficultyTier: 1, addedAt: '2026-12-01' },
  { id: WUTAI_CASE.id, title: '乌台诗案', eraTag: '北宋 · 元丰二年', eraYear: 1079, category: 'chaotang', playable: true, difficultyTier: 2, addedAt: '2026-12-04' },
  { id: YUQIAN_CASE.id, title: '于谦「意欲」案', eraTag: '明 · 天顺元年', eraYear: 1457, category: 'chaotang', playable: true, difficultyTier: 2, addedAt: '2026-12-04' },
  { id: CHENGYIBO_CASE.id, title: '诚意伯毒药案', eraTag: '明 · 洪武十三年', eraYear: 1380, category: 'chaotang', playable: true, difficultyTier: 3, addedAt: '2026-12-03' },
  { id: LIANGHUAI_CASE.id, title: '两淮盐引泄密案', eraTag: '清 · 乾隆三十三年', eraYear: 1768, category: 'chaotang', playable: true, difficultyTier: 3, addedAt: '2026-12-03' },
  { id: KONGYIN_CASE.id, title: '洪武空印案', eraTag: '明 · 洪武十五年', eraYear: 1382, category: 'chaotang', playable: true, difficultyTier: 4, addedAt: '2026-12-06' },
  { id: DINGYOU_CASE.id, title: '江南丁酉科场案', eraTag: '清 · 顺治十四年冬', eraYear: 1657, category: 'chaotang', playable: true, difficultyTier: 5, addedAt: '2026-12-06' },
  // 郡县奇冤（2 一阶 + 2 二阶 + 2 三阶 + 1 四阶）
  { id: DONGHAI_CASE.id, title: '东海孝妇案', eraTag: '西汉 · 东海郡', eraYear: -70, category: 'junxian', playable: true, difficultyTier: 1, addedAt: '2026-12-03' },
  { id: TONGZHOU_CASE.id, title: '同州留狱辨奴案', eraTag: '北宋 · 淳化年间', eraYear: 992, category: 'junxian', playable: true, difficultyTier: 1, addedAt: '2026-12-04' },
  { id: SHANYANG_CASE.id, title: '山阳查赈毒杀案', eraTag: '清 · 嘉庆十三年', eraYear: 1808, category: 'junxian', playable: true, difficultyTier: 2, addedAt: '2026-12-04' },
  { id: ZHENPING_CASE.id, title: '镇平顶凶冤案', eraTag: '清 · 光绪七年', eraYear: 1881, category: 'junxian', playable: true, difficultyTier: 2, addedAt: '2026-12-04' },
  { id: BEIQUE_CASE.id, title: '长安北阙假太子案', eraTag: '西汉 · 始元五年', eraYear: -82, category: 'junxian', playable: true, difficultyTier: 3, addedAt: '2026-12-04' },
  { id: AYUN_CASE.id, title: '阿云之狱', eraTag: '北宋 · 熙宁元年', eraYear: 1068, category: 'junxian', playable: true, difficultyTier: 3, addedAt: '2026-12-04' },
  { id: YANGNAIWU_CASE.id, title: '杨乃武与小白菜', eraTag: '清 · 光绪二年腊月', eraYear: 1876, category: 'junxian', playable: true, difficultyTier: 4, addedAt: '2026-12-06' },
  { id: CIMA_CASE.id, title: '刺马案', eraTag: '清 · 同治九年秋', eraYear: 1870, category: 'junxian', playable: true, difficultyTier: 5, addedAt: '2026-12-06' },
  // 稗官公案（2 一阶 + 2 二阶 + 2 三阶 + 1 四阶 + 1 五阶）
  { id: KANPIXUE_CASE.id, title: '勘皮靴单证二郎神', eraTag: '北宋 · 宣和年间', eraYear: 1121, category: 'baiguan', playable: true, difficultyTier: 1, addedAt: '2026-12-04' },
  { id: SHIWUGUAN_CASE.id, title: '十五贯', eraTag: '明 · 苏州无锡', eraYear: 1430, category: 'baiguan', playable: true, difficultyTier: 1, addedAt: '2026-11-28' },
  { id: HONGFUYUAN_CASE.id, title: '洪福院停棺案', eraTag: '北宋 · 明道元年', eraYear: 1032, category: 'baiguan', playable: true, difficultyTier: 2, addedAt: '2026-12-04' },
  { id: HONGDONG_CASE.id, title: '洪洞毒面案', eraTag: '明 · 正德年间', eraYear: 1520, category: 'baiguan', playable: true, difficultyTier: 2, addedAt: '2026-12-04' },
  { id: YANZHI_CASE.id, title: '胭脂绣鞋冤案', eraTag: '清 · 顺治末年', eraYear: 1661, category: 'baiguan', playable: true, difficultyTier: 3, addedAt: '2026-12-04' },
  { id: PANYU_CASE.id, title: '番禺石室七尸案', eraTag: '清 · 雍正五年', eraYear: 1727, category: 'baiguan', playable: true, difficultyTier: 3, addedAt: '2026-12-04' },
  { id: WUPENJI_CASE.id, title: '乌盆记', eraTag: '北宋 · 嘉祐年间', eraYear: 1056, category: 'baiguan', playable: true, difficultyTier: 4, addedAt: '2026-12-06' },
  { id: SHENXIAOXIA_CASE.id, title: '沈小霞相会出师表', eraTag: '明 · 嘉靖三十六年冬', eraYear: 1557, category: 'baiguan', playable: true, difficultyTier: 5, addedAt: '2026-12-06' },
];

/** 按四大门类归组，门类内严格按「难度阶梯由浅入深、同阶按朝代先后、《烛影斧声》居首」自动排序（不编序号，方便随时插卷） */
export const CATALOG_BY_CATEGORY: Record<CaseCategory, CaseCatalogCard[]> = CASE_CATEGORIES.reduce(
  (acc, cat) => {
    const sorted = sortCategoryCases(RAW_CATALOG.filter((c) => c.category === cat.id));
    acc[cat.id] = sorted.map((c) => ({
      ...c,
      orderLabel: cat.label,
    }));
    return acc;
  },
  {} as Record<CaseCategory, CaseCatalogCard[]>
);

export const ALL_CASE_CATALOG: CaseCatalogCard[] = CASE_CATEGORIES.flatMap((cat) => CATALOG_BY_CATEGORY[cat.id]);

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
