/**
 * 《罗生门》自拟卷宗题材配置中心（底层完全与题材解耦）
 * 当前《羅生門》主作严格锁定「中国古代历史/公案」风貌；
 * 未来罗生门系列扩展欧美/日韩/科幻等作品时，只需在 GENRE_REGISTRY 中新增配置项即可复用整套生成与图校验架构。
 */

export const DEFAULT_GENRE_ID = 'ancient-china';

export const ANCIENT_CHINA_GENRE = {
  id: 'ancient-china',
  name: '中国古代历史 / 公案',
  badge: '中国古代公案专场',
  tagline: '先秦至明清 · 史料疑案与公堂对质',
  placeholder: '例如：唐代长安西市胡商骤死案，三名目击者对胡姬玉佩与更夫梆声各执一词……（10~260字，仅限中国古代历史或公案题材）',
  eraOptions: [
    { id: 'any', label: '不限朝代', hint: '由卷宗自动匹配最贴切的古代朝代' },
    { id: 'qin-han', label: '先秦两汉', hint: '咸阳、长安、未央宫、简牍廷尉风貌' },
    { id: 'sui-tang', label: '隋唐风华', hint: '长安、洛阳、大理寺、不良人、胡市灯影' },
    { id: 'song', label: '两宋烟云', hint: '开封府、临安、史馆提刑司、瓦舍勾栏' },
    { id: 'ming-qing', label: '明清公案', hint: '紫禁城、江南府衙、驿道典当行、刑部复勘' },
    { id: 'zhiguai', label: '古代志怪公案', hint: '古刹荒驿、借鬼神掩人祸的古代悬疑公案（真相须合情合理）' },
  ],
  presetIdeas: [
    {
      id: 'tang-shendu',
      label: '唐 · 神都金简失窃案',
      eraId: 'sui-tang',
      prompt: '武周圣历年间洛阳神都，祭天金简于封禅前夜失窃，负责守库的大理寺评事、铸简工匠与宫中女官各执一词，背后暗藏朝堂党争。',
    },
    {
      id: 'song-kaifeng',
      label: '宋 · 开封府漕银沉船案',
      eraId: 'song',
      prompt: '北宋嘉祐年间汴河大雾夜，押运十万两赈灾漕银的官船离奇沉没，押运巡检、船行东家与水手头目互指对方私换船底木塞。',
    },
    {
      id: 'ming-tax',
      label: '明 · 江南税银烧库案',
      eraId: 'ming-qing',
      prompt: '明代万历年间苏州府银库深夜走水，十万两税银化作熔块，偏偏账房先生失踪前留下一枚缺角官印，知府幕僚、库吏与当铺掌柜口径矛盾重重。',
    },
    {
      id: 'qing-inn',
      label: '清 · 雨夜驿馆贡茶毒杀案',
      eraId: 'ming-qing',
      prompt: '清乾隆年间徽州古道雨夜驿馆，押解进京贡茶的茶商暴毙房中，驿丞、同行镖头与茶行账房对子时敲门声和茶盏残渣说法完全冲突。',
    },
    {
      id: 'han-palace',
      label: '汉 · 未央宫符节伪造案',
      eraId: 'qin-han',
      prompt: '西汉征和年间长安城门夜启，有人持半枚铜虎符调动北军未遂，城门校尉、尚符玺郎与诸侯府门客三人供词环环相咬。',
    },
    {
      id: 'tang-temple',
      label: '唐 · 寒山古刹藏经阁血案',
      eraId: 'zhiguai',
      prompt: '唐代苏州城外雪夜古刹，借宿的御史骤死藏经阁内，坊间盛传古画妖祟索命，然寺中知客僧、随行书吏与画师的证词里藏着人祸铁证。',
    },
  ],
  systemConstraints: [
    '题材红线：本卷宗必须严格属于「中国古代历史或中国古代公案」风貌（先秦至晚清，公元前 770 年至公元 1911 年之间）。',
    '人物、官职、地名、物证、货币、度量衡、时辰（如戌时、亥时、子时或古代纪日）与叙事语言必须100%符合中国古代史实与公案语境，严禁出现任何现代科技、现代法律词汇、西方/欧美/日韩设定或科幻元素。',
    '叙事风格：承袭《羅生門》“一桩旧案，各执一词，纸上未必是真相，落笔方成史载”的冷峻史笔质感；语言采用精炼通俗的古代白话夹少量典雅古风词，既有烟火气又有公堂压迫感。',
    '历史与演绎界限：若取材真实历史事件，史料对照应贴近正史与笔记体风格；若为虚构古代公案，historicalRecords 须标明为“卷宗笔录 / 地方县志 / 民间笔记（本卷演绎）”，避免伪造不存在的真实正史原文。',
  ],
  rejectMessage:
    '本作品仅支持「中国古代历史 / 公案」题材（先秦至明清）。请将设想调整为中国古代朝代、官府公案或历史疑云后再试。',
  blockedPatterns: [
    /(赛博朋克|cyberpunk|太空|飞船|星际|外星人|机器人|机甲|ai\s*模型|人工智能|黑客|编程|代码|互联网|区块链)/i,
    /(手机|微信|监控摄像头|dna|指纹鉴定|法医验尸报告|手枪|步枪|炸弹|高铁|飞机|地铁|汽车|电梯|信用卡)/i,
    /(纽约|伦敦|巴黎|东京|首尔|莫斯科|华盛顿|好莱坞|福尔摩斯|华生|中世纪欧洲|吸血鬼|魔法学院|精灵|矮人|克苏鲁)/i,
  ],
};

export const GENRE_REGISTRY = {
  [ANCIENT_CHINA_GENRE.id]: ANCIENT_CHINA_GENRE,
};

export function getGenreConfig(genreId = DEFAULT_GENRE_ID) {
  return GENRE_REGISTRY[genreId] || ANCIENT_CHINA_GENRE;
}

/**
 * 校验用户输入是否符合当前题材配置约束（配置驱动，便于跨题材复用）
 */
export function checkPromptGenreCompliance(prompt, genreConfig = ANCIENT_CHINA_GENRE) {
  const clean = String(prompt || '').trim();
  if (clean.length < 6) {
    return { ok: false, reason: '请至少输入 6 个字的案件设想，或直接点选下方预设公案灵感。' };
  }
  if (clean.length > 320) {
    return { ok: false, reason: '案件设想请控制在 320 字以内，以便 15 秒内快速成卷。' };
  }
  const patterns = Array.isArray(genreConfig?.blockedPatterns) ? genreConfig.blockedPatterns : [];
  for (const re of patterns) {
    if (re.test(clean)) {
      return {
        ok: false,
        reason: genreConfig.rejectMessage || '该题材超出当前作品风格范围，请更换设想。',
      };
    }
  }
  return { ok: true };
}

/** 当前内置正卷与常见历史别名，防案头自拟与已有卷宗撞案 */
export const BUILTIN_CASE_DUPLICATE_RULES = [
  { title: '烛影斧声', pattern: /烛影斧声|赵匡胤.*骤崩|万岁殿.*柱斧/ },
  { title: '景龙毒饼案', pattern: /景龙毒饼|唐中宗.*毒饼|韦后.*毒饼|神龙殿.*毒饼|安乐公主.*毒/ },
  { title: '十五贯', pattern: /十五贯|娄阿鼠|苏戌娟|况钟.*十五贯/ },
  { title: '红丸案', pattern: /红丸案|李可灼.*红丸|明光宗.*红丸/ },
  { title: '沙丘之谋', pattern: /沙丘之谋|沙丘政变|沙丘遗诏|赵高.*李斯.*胡亥/ },
  { title: '玄武门密档', pattern: /玄武门之变|玄武门密档|李世民.*玄武门/ },
  { title: '甘露之变', pattern: /甘露之变|仇士良.*甘露|李训.*甘露/ },
  { title: '风波亭狱案', pattern: /风波亭|岳飞.*莫须有|万俟卨.*岳飞/ },
  { title: '两淮盐引泄密案', pattern: /两淮盐引|高恒.*盐引|卢见曾.*盐引/ },
  { title: '东海孝妇案', pattern: /东海孝妇|于定国.*孝妇|东海郡.*大旱.*孝妇/ },
  { title: '诚意伯毒药案', pattern: /诚意伯毒药|刘伯温.*毒|刘基.*胡惟庸.*毒/ },
  { title: '东市斩晁错案', pattern: /东市斩晁错|袁盎.*晁错|晁错.*腰斩|七国之乱.*晁错/ },
  { title: '同州留狱辨奴案', pattern: /同州留狱|钱若水.*留狱|钱若水.*女奴|同州.*录事参军.*富民/ },
  { title: '勘皮靴单证二郎神', pattern: /勘皮靴|勘靴儿|单证二郎神|孙神通.*二郎神|冉贵.*皮靴/ },
  { title: '山阳查赈毒杀案', pattern: /山阳查赈|山阳冒赈|李毓昌.*毒|李毓昌.*山阳|王伸汉.*李毓昌|善缘庵.*李毓昌/ },
  { title: '乌台诗案', pattern: /乌台诗案|乌台.*苏轼|苏东坡.*乌台|湖州谢上表|李定.*舒亶.*苏轼/ },
  { title: '于谦「意欲」案', pattern: /于谦.*意欲|夺门之变.*于谦|于谦.*夺门|徐有贞.*于谦|石亨.*于谦|虽无显迹.*意有之/ },
  { title: '洪福院停棺案', pattern: /洪福院|狸猫换太子|李宸妃.*停棺|李宸妃.*水银|刘太后.*李宸妃|吕夷简.*李宸妃|罗崇勋.*洪福院/ },
  { title: '镇平顶凶冤案', pattern: /镇平顶凶|王树汶|胡体安.*王树汶|马翥.*王树汶|河南王树汶|赵舒翘.*王树汶|镇平.*宰白鸭/ },
  { title: '洪洞毒面案', pattern: /洪洞毒面|玉堂春|苏三起解|女起解|三堂会审|崇公道.*苏三|王金龙.*苏三|皮氏.*毒面|沈燕林.*毒面|王春.*洪洞/ },
  { title: '瀛台暴崩案', pattern: /瀛台暴崩|光绪.*暴崩|光绪.*砒霜|光绪.*塌喇|涵元殿.*光绪|崔玉贵.*光绪|崇陵.*砒霜/ },
  { title: '长安北阙假太子案', pattern: /长安北阙|北阙假太子|假卫太子|成方遂|张延年.*太子|隽不疑.*太子|黄犊车.*太子|始元五年.*太子/ },
  { title: '阿云之狱', pattern: /阿云之狱|登州.*阿云|阿云.*韦阿大|阿云.*许遵|许遵.*按问欲举|阿云.*谋杀夫/ },
  { title: '胭脂绣鞋冤案', pattern: /胭脂绣鞋|聊斋.*胭脂|施闰章.*胭脂|施愚山.*胭脂|毛大.*宿介|鄂秋隼.*胭脂|宿介.*绣鞋|东昌.*胭脂/ },
  { title: '番禺石室七尸案', pattern: /番禺石室|九命奇冤|梁天来|凌贵兴|穿腮七|何信夔|张凤.*番禺|潭村.*石室|警富新书/ },
  { title: '洪武空印案', pattern: /空印案|洪武空印|郑士利.*空印|郑士元.*空印|户部.*空印|朱元璋.*空印|空印文书/ },
  { title: '乌盆记', pattern: /乌盆记|奇冤报|盆儿鬼|定远.*窑主|赵大.*乌盆|赵黑子.*乌盆|刘世昌.*乌盆|张别古.*乌盆/ },
  { title: '杨乃武与小白菜', pattern: /杨乃武|小白菜|毕秀姑|葛品连|刘锡彤|沈祥.*银针|爱仁堂.*砒|海会寺.*开棺|余杭.*开棺/ },
  { title: '沈小霞相会出师表', pattern: /沈小霞|相会出师表|沈炼.*白莲|沈鍊.*白莲|沈襄.*出师表|杨顺.*沈炼|杨顺.*沈鍊|闻淑女.*沈襄|贾石.*出师表/ },
  { title: '江南丁酉科场案', pattern: /丁酉科场|江南.*科场案|万金传奇.*科场|方犹.*钱开宗|方犹.*方章钺|任克溥.*科场|叶楚槐.*科场|江宁贡院.*买举/ },
  { title: '高平陵洛水盟', pattern: /高平陵|洛水之誓|指洛水为誓|司马懿.*曹爽|桓范.*高平陵|桓范.*大司农印|尹大目.*洛水|张当.*曹爽/ },
  { title: '刺马案', pattern: /刺马案|张文祥.*刺马|张文祥.*马新贻|马新贻.*遇刺|马新贻.*校场|马新贻.*箭道|郑敦谨.*刺马|曾国藩.*张文祥|喻吉三.*马新贻/ },
];

/** 校验用户自拟设想是否与游戏内已有正卷或已有自拟卷宗重复 */
export function checkDuplicateCasePrompt(prompt, existingCustomTitles = []) {
  const clean = String(prompt || '').trim();
  if (!clean) return { ok: true };
  for (const item of BUILTIN_CASE_DUPLICATE_RULES) {
    if (item.pattern.test(clean)) {
      return {
        ok: false,
        duplicateTitle: item.title,
        reason: `游戏中已收录《${item.title}》，案头自拟仅支持创作尚未收录的新公案，请更换其他古代奇案再试。`,
      };
    }
  }
  const normalizedPrompt = clean.replace(/[《》\s·]/g, '');
  for (const rawTitle of existingCustomTitles) {
    const title = String(rawTitle || '').trim();
    const normTitle = title.replace(/[《》\s·]/g, '');
    if (normTitle.length >= 3 && normalizedPrompt.includes(normTitle)) {
      return {
        ok: false,
        duplicateTitle: title,
        reason: `你的卷宗库中已有《${title}》，请换一桩新的古代公案构思再起草。`,
      };
    }
  }
  return { ok: true };
}
