import type { CaseCategory, CaseDefinition, DifficultyTier } from '../engine/types';
import { CASE_CATEGORIES, sortCategoryCases } from '../engine/progression';

/** 首页轻量卷宗目录元信息（同步首屏仅加载此轻量索引，32 卷完整剧情按卷动态 import() 懒加载） */
export interface CaseCatalogCard {
  id: string;
  orderLabel: string;
  title: string;
  eraTag: string;
  eraYear: number;
  category: CaseCategory;
  playable: boolean;
  difficultyTier?: DifficultyTier;
  /** 卷宗上架日期（YYYY-MM-DD），用于首页分类标签与卡片的「未玩新卷」小红点提示 */
  addedAt?: string;
  custom?: boolean;
  /** 首页背景画键（轻量字段，选卷瞬间即切换背景与天气，无需阻塞等待完整卷宗） */
  backdropKey?: string;
  weatherTheme?: CaseDefinition['weatherTheme'];
}

export const DEFAULT_CASE_ID = 'zhuying-fusheng';

const RAW_CATALOG: Omit<CaseCatalogCard, 'orderLabel'>[] = [
  // 易鼎秘档（2 一阶 + 2 二阶 + 2 三阶 + 1 四阶 + 1 五阶）
  { id: 'zhuying-fusheng', title: '烛影斧声', eraTag: '北宋 · 开宝九年', eraYear: 976, category: 'yiding', playable: true, difficultyTier: 1, addedAt: '2026-11-28', backdropKey: 'cover_desktop', weatherTheme: 'snow' },
  { id: 'jinglong', title: '景龙毒饼案', eraTag: '唐 · 景龙四年', eraYear: 710, category: 'yiding', playable: true, difficultyTier: 1, addedAt: '2026-12-04', backdropKey: 'jl_cover', weatherTheme: 'heat-dust' },
  { id: 'hongwan', title: '红丸案', eraTag: '明 · 泰昌元年', eraYear: 1620, category: 'yiding', playable: true, difficultyTier: 2, addedAt: '2026-11-29', backdropKey: 'c3_open_1', weatherTheme: 'autumn-rain' },
  { id: 'shaqiu-zhimou', title: '沙丘之谋', eraTag: '秦 · 始皇三十七年', eraYear: -210, category: 'yiding', playable: true, difficultyTier: 2, addedAt: '2026-11-30', backdropKey: 'c4_open_1', weatherTheme: 'heat-dust' },
  { id: 'xuanwumen', title: '玄武门密档', eraTag: '唐 · 武德九年', eraYear: 626, category: 'yiding', playable: true, difficultyTier: 3, addedAt: '2026-11-30', backdropKey: 'c5_cover', weatherTheme: 'dawn-mist' },
  { id: 'yingtai', title: '瀛台暴崩案', eraTag: '清 · 光绪三十四年', eraYear: 1908, category: 'yiding', playable: true, difficultyTier: 3, addedAt: '2026-12-04', backdropKey: 'yt_cover', weatherTheme: 'autumn-rain' },
  { id: 'ganlu-zhibian', title: '甘露之变', eraTag: '唐 · 大和九年', eraYear: 835, category: 'yiding', playable: true, difficultyTier: 4, addedAt: '2026-12-01', backdropKey: 'c6_cover', weatherTheme: 'blizzard' },
  { id: 'gaopingling', title: '高平陵洛水盟', eraTag: '三国曹魏 · 正始十年', eraYear: 249, category: 'yiding', playable: true, difficultyTier: 5, addedAt: '2026-12-06', backdropKey: 'gpl_cover', weatherTheme: 'blizzard' },
  // 朝堂大狱（2 一阶 + 2 二阶 + 2 三阶 + 1 四阶 + 1 五阶）
  { id: 'chaocuo', title: '东市斩晁错案', eraTag: '西汉 · 景帝前元三年', eraYear: -154, category: 'chaotang', playable: true, difficultyTier: 1, addedAt: '2026-12-04', backdropKey: 'chaocuo_cover', weatherTheme: 'blizzard' },
  { id: 'fengboting', title: '风波亭狱案', eraTag: '南宋 · 绍兴十一年', eraYear: 1142, category: 'chaotang', playable: true, difficultyTier: 1, addedAt: '2026-12-01', backdropKey: 'c7_cover', weatherTheme: 'sleet' },
  { id: 'wutai', title: '乌台诗案', eraTag: '北宋 · 元丰二年', eraYear: 1079, category: 'chaotang', playable: true, difficultyTier: 2, addedAt: '2026-12-04', backdropKey: 'wutai_cover', weatherTheme: 'autumn-rain' },
  { id: 'yuqian', title: '于谦「意欲」案', eraTag: '明 · 天顺元年', eraYear: 1457, category: 'chaotang', playable: true, difficultyTier: 2, addedAt: '2026-12-04', backdropKey: 'yuqian_cover', weatherTheme: 'sleet' },
  { id: 'chengyibo-poison', title: '诚意伯毒药案', eraTag: '明 · 洪武十三年', eraYear: 1380, category: 'chaotang', playable: true, difficultyTier: 3, addedAt: '2026-12-03', backdropKey: 'c10_cover', weatherTheme: 'rain' },
  { id: 'lianghuai-salt', title: '两淮盐引泄密案', eraTag: '清 · 乾隆三十三年', eraYear: 1768, category: 'chaotang', playable: true, difficultyTier: 3, addedAt: '2026-12-03', backdropKey: 'c8_cover', weatherTheme: 'heat-dust' },
  { id: 'kongyin', title: '洪武空印案', eraTag: '明 · 洪武十五年', eraYear: 1382, category: 'chaotang', playable: true, difficultyTier: 4, addedAt: '2026-12-06', backdropKey: 'ky_cover', weatherTheme: 'rain' },
  { id: 'dingyou', title: '江南丁酉科场案', eraTag: '清 · 顺治十四年冬', eraYear: 1657, category: 'chaotang', playable: true, difficultyTier: 5, addedAt: '2026-12-06', backdropKey: 'dyk_cover', weatherTheme: 'sleet' },
  // 郡县奇冤（2 一阶 + 2 二阶 + 2 三阶 + 1 四阶 + 1 五阶）
  { id: 'donghai-xiaofu', title: '东海孝妇案', eraTag: '西汉 · 东海郡', eraYear: -70, category: 'junxian', playable: true, difficultyTier: 1, addedAt: '2026-12-03', backdropKey: 'c9_cover', weatherTheme: 'heat-dust' },
  { id: 'tongzhou', title: '同州留狱辨奴案', eraTag: '北宋 · 淳化年间', eraYear: 992, category: 'junxian', playable: true, difficultyTier: 1, addedAt: '2026-12-04', backdropKey: 'tongzhou_cover', weatherTheme: 'rain' },
  { id: 'shanyang', title: '山阳查赈毒杀案', eraTag: '清 · 嘉庆十三年', eraYear: 1808, category: 'junxian', playable: true, difficultyTier: 2, addedAt: '2026-12-04', backdropKey: 'sy_cover', weatherTheme: 'snow' },
  { id: 'zhenping', title: '镇平顶凶冤案', eraTag: '清 · 光绪七年', eraYear: 1881, category: 'junxian', playable: true, difficultyTier: 2, addedAt: '2026-12-04', backdropKey: 'zp_cover', weatherTheme: 'autumn-rain' },
  { id: 'beique', title: '长安北阙假太子案', eraTag: '西汉 · 始元五年', eraYear: -82, category: 'junxian', playable: true, difficultyTier: 3, addedAt: '2026-12-04', backdropKey: 'bq_cover', weatherTheme: 'sleet' },
  { id: 'ayun', title: '阿云之狱', eraTag: '北宋 · 熙宁元年', eraYear: 1068, category: 'junxian', playable: true, difficultyTier: 3, addedAt: '2026-12-04', backdropKey: 'ay_cover', weatherTheme: 'rain' },
  { id: 'yangnaiwu', title: '杨乃武与小白菜', eraTag: '清 · 光绪二年腊月', eraYear: 1876, category: 'junxian', playable: true, difficultyTier: 4, addedAt: '2026-12-06', backdropKey: 'ynw_cover', weatherTheme: 'snow' },
  { id: 'cima', title: '刺马案', eraTag: '清 · 同治九年秋', eraYear: 1870, category: 'junxian', playable: true, difficultyTier: 5, addedAt: '2026-12-06', backdropKey: 'cm_cover', weatherTheme: 'autumn-rain' },
  // 稗官公案（2 一阶 + 2 二阶 + 2 三阶 + 1 四阶 + 1 五阶）
  { id: 'kanpixue', title: '勘皮靴单证二郎神', eraTag: '北宋 · 宣和年间', eraYear: 1121, category: 'baiguan', playable: true, difficultyTier: 1, addedAt: '2026-12-04', backdropKey: 'kpx_cover', weatherTheme: 'heat-dust' },
  { id: 'shiwuguan', title: '十五贯', eraTag: '明 · 苏州无锡', eraYear: 1430, category: 'baiguan', playable: true, difficultyTier: 1, addedAt: '2026-11-28', backdropKey: 'c2_open_1', weatherTheme: 'rain' },
  { id: 'hongfuyuan', title: '洪福院停棺案', eraTag: '北宋 · 明道元年', eraYear: 1032, category: 'baiguan', playable: true, difficultyTier: 2, addedAt: '2026-12-04', backdropKey: 'hfy_cover', weatherTheme: 'rain' },
  { id: 'hongdong', title: '洪洞毒面案', eraTag: '明 · 正德年间', eraYear: 1520, category: 'baiguan', playable: true, difficultyTier: 2, addedAt: '2026-12-04', backdropKey: 'hd_cover', weatherTheme: 'dawn-mist' },
  { id: 'yanzhi', title: '胭脂绣鞋冤案', eraTag: '清 · 顺治末年', eraYear: 1661, category: 'baiguan', playable: true, difficultyTier: 3, addedAt: '2026-12-04', backdropKey: 'yz_cover', weatherTheme: 'dawn-mist' },
  { id: 'panyu', title: '番禺石室七尸案', eraTag: '清 · 雍正五年', eraYear: 1727, category: 'baiguan', playable: true, difficultyTier: 3, addedAt: '2026-12-04', backdropKey: 'py_cover', weatherTheme: 'autumn-rain' },
  { id: 'wupenji', title: '乌盆记', eraTag: '北宋 · 嘉祐年间', eraYear: 1056, category: 'baiguan', playable: true, difficultyTier: 4, addedAt: '2026-12-06', backdropKey: 'wpj_cover', weatherTheme: 'autumn-rain' },
  { id: 'shenxiaoxia', title: '沈小霞相会出师表', eraTag: '明 · 嘉靖三十六年冬', eraYear: 1557, category: 'baiguan', playable: true, difficultyTier: 5, addedAt: '2026-12-06', backdropKey: 'sxx_cover', weatherTheme: 'snow' },
];

/** 按四大门类归组，门类内严格按「难度阶梯由浅入深、同阶按朝代先后、《烛影斧声》居首」自动排序 */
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

export const CASE_CATALOG_MAP: Record<string, CaseCatalogCard> = Object.fromEntries(
  ALL_CASE_CATALOG.map((c) => [c.id, c])
);

export const PLAYABLE_CASE_IDS: readonly string[] = Object.freeze(ALL_CASE_CATALOG.map((c) => c.id));

export function isBuiltinCaseId(caseId: string): boolean {
  return Object.prototype.hasOwnProperty.call(CASE_CATALOG_MAP, caseId);
}

export function getCatalogCardById(caseId: string): CaseCatalogCard {
  return CASE_CATALOG_MAP[caseId] ?? CASE_CATALOG_MAP[DEFAULT_CASE_ID];
}

/** 32 卷按卷动态分包加载器（Vite 自动为每卷产出独立 chunk，大幅压降首屏 JS 体积） */
export const CASE_LOADERS: Record<string, () => Promise<CaseDefinition>> = {
  'zhuying-fusheng': () => import('./zhuying').then((m) => m.ZHUYING_CASE),
  shiwuguan: () => import('./shiwuguan').then((m) => m.SHIWUGUAN_CASE),
  hongwan: () => import('./hongwan').then((m) => m.HONGWAN_CASE),
  'shaqiu-zhimou': () => import('./shaqiu').then((m) => m.SHAQIU_CASE),
  xuanwumen: () => import('./xuanwumen').then((m) => m.XUANWUMEN_CASE),
  'ganlu-zhibian': () => import('./ganlu').then((m) => m.GANLU_CASE),
  fengboting: () => import('./fengboting').then((m) => m.FENGBOTING_CASE),
  'lianghuai-salt': () => import('./lianghuai').then((m) => m.LIANGHUAI_CASE),
  'donghai-xiaofu': () => import('./donghai').then((m) => m.DONGHAI_CASE),
  'chengyibo-poison': () => import('./chengyibo').then((m) => m.CHENGYIBO_CASE),
  chaocuo: () => import('./chaocuo').then((m) => m.CHAOCUO_CASE),
  jinglong: () => import('./jinglong').then((m) => m.JINGLONG_CASE),
  tongzhou: () => import('./tongzhou').then((m) => m.TONGZHOU_CASE),
  kanpixue: () => import('./kanpixue').then((m) => m.KANPIXUE_CASE),
  shanyang: () => import('./shanyang').then((m) => m.SHANYANG_CASE),
  wutai: () => import('./wutai').then((m) => m.WUTAI_CASE),
  yuqian: () => import('./yuqian').then((m) => m.YUQIAN_CASE),
  hongfuyuan: () => import('./hongfuyuan').then((m) => m.HONGFUYUAN_CASE),
  zhenping: () => import('./zhenping').then((m) => m.ZHENPING_CASE),
  hongdong: () => import('./hongdong').then((m) => m.HONGDONG_CASE),
  yingtai: () => import('./yingtai').then((m) => m.YINGTAI_CASE),
  beique: () => import('./beique').then((m) => m.BEIQUE_CASE),
  ayun: () => import('./ayun').then((m) => m.AYUN_CASE),
  yanzhi: () => import('./yanzhi').then((m) => m.YANZHI_CASE),
  panyu: () => import('./panyu').then((m) => m.PANYU_CASE),
  kongyin: () => import('./kongyin').then((m) => m.KONGYIN_CASE),
  wupenji: () => import('./wupenji').then((m) => m.WUPENJI_CASE),
  yangnaiwu: () => import('./yangnaiwu').then((m) => m.YANGNAIWU_CASE),
  shenxiaoxia: () => import('./shenxiaoxia').then((m) => m.SHENXIAOXIA_CASE),
  dingyou: () => import('./dingyou').then((m) => m.DINGYOU_CASE),
  gaopingling: () => import('./gaopingling').then((m) => m.GAOPINGLING_CASE),
  cima: () => import('./cima').then((m) => m.CIMA_CASE),
};

const loadedCaseCache = new Map<string, CaseDefinition>();
const inflightLoads = new Map<string, Promise<CaseDefinition>>();

export function getCachedCaseById(caseId: string): CaseDefinition | null {
  return loadedCaseCache.get(caseId) ?? null;
}

export async function loadCaseById(caseId: string): Promise<CaseDefinition> {
  const targetId = isBuiltinCaseId(caseId) ? caseId : DEFAULT_CASE_ID;
  const cached = loadedCaseCache.get(targetId);
  if (cached) return cached;

  const existing = inflightLoads.get(targetId);
  if (existing) return existing;

  const loader = CASE_LOADERS[targetId] ?? CASE_LOADERS[DEFAULT_CASE_ID];
  const promise = loader()
    .then((def) => {
      loadedCaseCache.set(targetId, def);
      inflightLoads.delete(targetId);
      return def;
    })
    .catch((err) => {
      inflightLoads.delete(targetId);
      throw err;
    });
  inflightLoads.set(targetId, promise);
  return promise;
}

/** 后台静默预取目标卷宗分包，用户点击「启卷」时毫秒级秒开 */
export function prefetchCaseById(caseId: string): void {
  if (!isBuiltinCaseId(caseId) || loadedCaseCache.has(caseId) || inflightLoads.has(caseId)) {
    return;
  }
  void loadCaseById(caseId).catch(() => {
    // 预取失败不打扰用户，真正点击启卷时会重试
  });
}

let allCasesPromise: Promise<CaseDefinition[]> | null = null;

/** 仅在打开「案头自拟」工坊需要汇总全量素材池时按需加载全部内置卷宗 */
export async function loadAllCases(): Promise<CaseDefinition[]> {
  if (loadedCaseCache.size === PLAYABLE_CASE_IDS.length) {
    return PLAYABLE_CASE_IDS.map((id) => loadedCaseCache.get(id)!);
  }
  if (!allCasesPromise) {
    allCasesPromise = Promise.all(PLAYABLE_CASE_IDS.map((id) => loadCaseById(id))).finally(() => {
      allCasesPromise = null;
    });
  }
  return allCasesPromise;
}
