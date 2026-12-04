/**
 * 《罗生门》两阶段自拟公案生成引擎（魔搭 API-Inference，OpenAI 兼容接口）
 * 架构设计：
 * - 题材完全由 genreConfig 注入（本作品锁定中国古代历史/公案，底层架构支持跨题材配置化扩展）
 * - 美术与配乐完全由动态 assetPool 注入（严禁硬编码素材列表）
 * - Phase 1 生成公案骨架与因果矛盾网 -> Phase 2 展开三方口供、史料与五结局 -> 确定性素材绑定 -> 防死局图校验（未过时触发定向修补，仍未过则拦截）
 */

import { DEFAULT_BASE_URL, DEFAULT_MODEL } from './clashCore.mjs';
import { ANCIENT_CHINA_GENRE, checkDuplicateCasePrompt, checkPromptGenreCompliance, getGenreConfig } from './genreConfig.mjs';
import { bindCaseAssets, summarizeAssetPoolForPrompt } from './assetPoolCore.mjs';
import { validateCaseGraph } from './caseValidator.mjs';

const ENDING_IDS = ['truth', 'curved', 'scapegoat', 'sealed', 'partial'];

export function extractJsonObject(rawText) {
  if (typeof rawText !== 'string') return null;
  let text = rawText.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence && fence[1]) text = fence[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  const candidate = text.slice(start, end + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    // 容错：去除对象/数组末尾多余逗号
    const cleaned = candidate.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(cleaned);
    } catch {
      return null;
    }
  }
}

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const DEFAULT_GEMINI_THINKING = 'HIGH';
const DASHSCOPE_CHAT_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DEFAULT_DASHSCOPE_MODEL = 'qwen-plus';
const VALID_WEATHERS = new Set(['snow', 'blizzard', 'sleet', 'rain', 'autumn-rain', 'heat-dust', 'dawn-mist']);

/** 根据配乐主题与文案关键词自动匹配「一卷一天气」氛围特效 */
function inferWeatherTheme(caseDef) {
  if (typeof caseDef?.weatherTheme === 'string' && VALID_WEATHERS.has(caseDef.weatherTheme)) {
    return caseDef.weatherTheme;
  }
  const text = `${caseDef?.eraLine || ''} ${caseDef?.title || ''} ${caseDef?.briefingSummary || ''}`;
  if (/大雪|暴雪|朔风|寒冬|冰/.test(text)) return 'blizzard';
  if (/除夕|腊月|雨雪/.test(text)) return 'sleet';
  if (/雪|霜/.test(text)) return 'snow';
  if (/盛夏|酷暑|沙丘|大漠|黄沙|干旱|暑/.test(text)) return 'heat-dust';
  if (/黎明|晨雾|卯初|浓雾|大雾/.test(text)) return 'dawn-mist';
  if (/秋雨|深秋|秋夜|红叶/.test(text)) return 'autumn-rain';
  if (/雨夜|骤雨|梅雨|江南|河/.test(text)) return 'rain';
  const bgmMap = {
    'snow-palace': 'snow',
    'rain-alley': 'rain',
    'court-mist': 'autumn-rain',
    'qin-desert': 'heat-dust',
    'changan-dawn': 'dawn-mist',
    'tang-palace': 'blizzard',
    fengboting: 'sleet',
    'lianghuai-salt': 'heat-dust',
  };
  return bgmMap[caseDef?.bgmTheme] || 'snow';
}

async function callModelJson({
  provider,
  apiKey,
  baseUrl,
  model,
  thinkingLevel,
  messages,
  maxTokens,
  temperature,
  timeoutMs,
  fetchImpl,
}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    if (provider === 'gemini') {
      const systemMsg = messages
        .filter((m) => m.role === 'system')
        .map((m) => m.content)
        .join('\n\n');
      const userContents = messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        }));
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetchImpl(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
          contents: userContents,
          generationConfig: {
            temperature,
            topP: 0.9,
            maxOutputTokens: Math.max(maxTokens, 16384),
            responseMimeType: 'application/json',
            ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
          },
        }),
      });
      if (!resp.ok) {
        return { ok: false, reason: `Gemini 接口返回 ${resp.status}` };
      }
      const payload = await resp.json();
      const parts = payload?.candidates?.[0]?.content?.parts || [];
      const content = parts
        .filter((p) => !p?.thought && typeof p?.text === 'string')
        .map((p) => p.text)
        .join('');
      const parsed = extractJsonObject(content);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, reason: '模型返回内容不是合法 JSON' };
      }
      return { ok: true, data: parsed, raw: content };
    }

    const resp = await fetchImpl(baseUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature,
        top_p: 0.9,
        max_tokens: maxTokens,
        ...(provider === 'dashscope' ? {} : { enable_thinking: false }),
        messages,
      }),
    });
    if (!resp.ok) {
      return { ok: false, reason: `模型接口返回 ${resp.status}` };
    }
    const payload = await resp.json();
    const content = payload?.choices?.[0]?.message?.content || '';
    const parsed = extractJsonObject(content);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, reason: '模型返回内容不是合法 JSON' };
    }
    return { ok: true, data: parsed, raw: content };
  } catch (err) {
    const aborted = err && typeof err === 'object' && 'name' in err && err.name === 'AbortError';
    return { ok: false, reason: aborted ? '生成超时，请稍后重试' : '网络请求异常' };
  } finally {
    clearTimeout(timer);
  }
}

/** Phase 1：生成案件骨架、人物、物证、疑点与因果矛盾网蓝图 */
export function buildBlueprintMessages({ prompt, eraLabel, assetPool, genreConfig = ANCIENT_CHINA_GENRE }) {
  const constraints = (genreConfig.systemConstraints || []).map((c, i) => `${i + 1}. ${c}`).join('\n');
  const assetSummary = summarizeAssetPoolForPrompt(assetPool);
  const eraHint = eraLabel && eraLabel !== '不限朝代' ? `玩家偏好朝代/风貌：${eraLabel}` : '朝代自定（须为中国古代）';

  const system = `你是古风推理游戏《羅生門》的资深公案编剧兼逻辑设计师。现在进入【第一阶段：公案骨架与推理图设计】。
题材规范（${genreConfig.name}）：
${constraints}

当前可用动态素材池（必须严格从下列 key 中按语义挑选，绝不编造不存在的 key）：
${assetSummary}

你必须设计一桩逻辑严密、反转精妙、可玩性极高的推理公案骨架，并严格遵守以下结构契约：
1. 恰好 3 位当堂证人，id 固定为 "n1"、"n2"、"n3"：
   - 为 3 人挑选 3 个**互不重复**且气质最贴合的 portraitKey。
   - initialCrack 设在 15~22 之间；initialGuard 设在 48~62 之间（n2 建议设 58~62，且为 n2 设定密档 secretSlipId="s2_3"）。
   - n1 通常是核心隐瞒者或主谋代言人；n2 握有关键密档 s2_3（初始锁定，当被同伙 COUNTER_ACCUSE 压低口风 <=40 时自动交出并解锁 c_truth）；n3 为知情佐证或利益相关者。
2. 恰好 4 个古代时辰 timeSlots（按时间先后），挑选 4 个互不重复的 artKey，label 互不重复。
3. 恰好 3 件物证 evidences，id 固定为 "ev1"、"ev2"、"ev3"，挑选 3 个互不重复且贴合物品的 artKey。
4. 恰好 4 个核心疑点 facts，id 固定为 "A"、"B"、"C"、"D"：
   - A 含 2 个版本：a_official(isOfficial:true, isTruth:false) 与 a_truth(isTruth:true)
   - B 含 3 个版本：b_official(isOfficial:true, isTruth:false)、b_scapegoat(scapegoat:true, isTruth:false) 与 b_truth(isTruth:true)
   - C 含 2 个版本：c_official(isOfficial:true, isTruth:false) 与 c_truth(isTruth:true)
   - D 含 2 个版本：d_official(isOfficial:true, isTruth:false) 与 d_truth(isTruth:true)
   - 每个 fact 的 initialVersionIds 只包含其 *_official 版本，绝不包含 *_truth！
5. 恰好 7 条因果矛盾规则 contradictions（id 为 "r1".."r7"），证词卡 id 固定约定为：n1 是 s1_0..s1_3，n2 是 s2_0..s2_3（其中 s2_3 为密档锁卡），n3 是 s3_0..s3_3：
   - r1（无 requiresRules，同时作为 starterPair）：n1 某证词 × ev1，speakerNpcId="n1"，action="COUNTER_ACCUSE"，accuseNpcId="n2"，crackDelta=30，unlockFacts=["b_scapegoat"]（此举会把 n2 口风降 30 跌破 40，立刻解锁 n2 的密档 s2_3 与 c_truth！）。
   - r2（requiresRules:["r1"]）：n2 某未锁定证词 × r1 中 n1 被改口的证词，speakerNpcId="n2"，action="COUNTER_ACCUSE"，accuseNpcId="n1"，crackDelta=20，unlockFacts=["b_truth"]（经典连环反咬）。
   - r3（无 requiresRules）：n1 另一张证词 × ev2，speakerNpcId="n1"，action="REVISE_ALIBI"，crackDelta=28，unlockFacts=["a_truth"]。
   - r4（无 requiresRules）：n3 某证词 × ev2 或 ev3，speakerNpcId="n3"，action="COUNTER_ACCUSE"，accuseNpcId="n1"，crackDelta=30，unlockFacts=["d_truth"]。
   - r5（无 requiresRules）：n1 某证词 × n3 某证词，speakerNpcId="n1"，action="REVISE_ALIBI"，crackDelta=25，unlockFacts=["a_truth"]（第二条破案路径）。
   - r6（无 requiresRules）：n2 某未锁定证词 × ev3，speakerNpcId="n2"，action="COUNTER_ACCUSE"，accuseNpcId="n1"，crackDelta=28，unlockFacts=["c_truth"]。
   - r7（无 requiresRules）：n3 某证词 × n2 某未锁定证词，speakerNpcId="n3"，action="REVISE_ALIBI"，crackDelta=24，unlockFacts=["d_truth"]。
   - 每条规则的 revisedSlipId 必须属于该规则的 speakerNpcId 且不能是初始锁定的 s2_3；任意两条无前置规则的 pair 不得重复。
   - n1.confessFacts=["a_truth","b_truth","d_truth"]，n2.confessFacts=["c_truth"]，n3.confessFacts=["d_truth"]，n2.secretUnlockFacts=["c_truth"]。

只输出纯 JSON（不要任何 markdown 说明文字），格式如下：
{
  "title": "四至六字公案标题",
  "eraLine": "朝代 · 年号时令 · 地点",
  "eraSetting": "具体朝代与地点",
  "playerRole": "玩家官职身份",
  "interrogatorRole": "对质时的问案官称谓",
  "caseBookTitle": "《某某实录/勘卷》",
  "mission": "一句话勘问目标",
  "briefingSummary": "80-120字开篇案情背景简述",
  "verdictLead": "40-70字执笔落案引导语",
  "backdropKey": "从可用场景底图挑选",
  "bgmTheme": "从可用配乐挑选",
  "openingShots": [
    {"artKey": "不重复key1", "caption": "20-38字第一幕"},
    {"artKey": "不重复key2", "caption": "20-38字第二幕"},
    {"artKey": "不重复key3", "caption": "20-38字第三幕"}
  ],
  "timeSlots": [
    {"label": "戌时三刻", "clock": "约 20:45", "caption": "四字事件", "artKey": "不重复slotKey0"},
    {"label": "亥时初刻", "clock": "约 21:00", "caption": "四字事件", "artKey": "不重复slotKey1"},
    {"label": "亥时三刻", "clock": "约 21:45", "caption": "四字事件", "artKey": "不重复slotKey2"},
    {"label": "子时初刻", "clock": "约 23:00", "caption": "四字事件", "artKey": "不重复slotKey3"}
  ],
  "npcs": [
    {"id":"n1","name":"姓名","title":"身份","shortDesc":"20字简介","historical":false,"portraitKey":"key1","initialCrack":15,"initialGuard":55,"secretMotive":"隐秘动机","confessFacts":["a_truth","b_truth","d_truth"]},
    {"id":"n2","name":"姓名","title":"身份","shortDesc":"20字简介","historical":false,"portraitKey":"key2","initialCrack":20,"initialGuard":60,"secretMotive":"隐秘动机","secretSlipId":"s2_3","secretUnlockFacts":["c_truth"],"confessFacts":["c_truth"]},
    {"id":"n3","name":"姓名","title":"身份","shortDesc":"20字简介","historical":false,"portraitKey":"key3","initialCrack":20,"initialGuard":48,"secretMotive":"隐秘动机","confessFacts":["d_truth"]}
  ],
  "evidences": [
    {"id":"ev1","title":"物证名","shortLabel":"12字内要害","artKey":"evKey1","detail":"35-65字物证详情"},
    {"id":"ev2","title":"物证名","shortLabel":"12字内要害","artKey":"evKey2","detail":"35-65字物证详情"},
    {"id":"ev3","title":"物证名","shortLabel":"12字内要害","artKey":"evKey3","detail":"35-65字物证详情"}
  ],
  "facts": [
    {"id":"A","question":"疑点一问句？","initialVersionIds":["a_official"],"versions":[{"id":"a_official","text":"官方/初始口径","isTruth":false,"isOfficial":true},{"id":"a_truth","text":"真相版本","isTruth":true}]},
    {"id":"B","question":"疑点二问句？","initialVersionIds":["b_official"],"versions":[{"id":"b_official","text":"官方/初始口径","isTruth":false,"isOfficial":true},{"id":"b_scapegoat","text":"甩锅替罪羊口径","isTruth":false,"scapegoat":true},{"id":"b_truth","text":"真相版本","isTruth":true}]},
    {"id":"C","question":"疑点三问句？","initialVersionIds":["c_official"],"versions":[{"id":"c_official","text":"官方/初始口径","isTruth":false,"isOfficial":true},{"id":"c_truth","text":"真相版本","isTruth":true}]},
    {"id":"D","question":"疑点四问句？","initialVersionIds":["d_official"],"versions":[{"id":"d_official","text":"官方/初始口径","isTruth":false,"isOfficial":true},{"id":"d_truth","text":"真相版本","isTruth":true}]}
  ],
  "starterPair": ["与r1.pair完全一致的两张卡id"],
  "starterHint": "先试试：选「...」和「...」，再按“对质”。",
  "contradictions": [
    {"id":"r1","pair":["s1_2","ev1"],"speakerNpcId":"n1","revisedSlipId":"s1_2","action":"COUNTER_ACCUSE","accuseNpcId":"n2","crackDelta":30,"unlockFacts":["b_scapegoat"],"logicBrief":"25字因果逻辑概要"}
  ]
}`;

  const user = `玩家创意：${prompt}\n${eraHint}\n请严格按上述 JSON 结构输出第一阶段公案骨架与推理图蓝图。`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/** Phase 2：基于锁定骨架，补全 12 张证词、改口台词、史料对照、词典与 5 种结局 */
export function buildDetailMessages({ blueprint, assetPool, genreConfig = ANCIENT_CHINA_GENRE }) {
  const constraints = (genreConfig.systemConstraints || []).map((c, i) => `${i + 1}. ${c}`).join('\n');
  const relKeys = (assetPool.relatedPortraits || []).map((x) => `${x.key}(${x.label})`).join(' | ');
  const endLines = ENDING_IDS.map((id) => `${id}: ${(assetPool.endings?.[id] || []).map((x) => x.key).join(', ')}`).join('；');

  const compactBlueprint = {
    title: blueprint.title,
    eraLine: blueprint.eraLine,
    playerRole: blueprint.playerRole,
    mission: blueprint.mission,
    timeSlots: (blueprint.timeSlots || []).map((t, i) => ({ index: i, label: t.label, caption: t.caption })),
    npcs: (blueprint.npcs || []).map((n) => ({
      id: n.id,
      name: n.name,
      title: n.title,
      secretMotive: n.secretMotive,
      secretSlipId: n.secretSlipId,
    })),
    evidences: (blueprint.evidences || []).map((e) => ({ id: e.id, title: e.title, detail: e.detail })),
    facts: (blueprint.facts || []).map((f) => ({
      id: f.id,
      question: f.question,
      versions: f.versions.map((v) => ({ id: v.id, text: v.text, isTruth: v.isTruth, scapegoat: v.scapegoat })),
    })),
    contradictions: (blueprint.contradictions || []).map((r) => ({
      id: r.id,
      pair: r.pair,
      requiresRules: r.requiresRules,
      speakerNpcId: r.speakerNpcId,
      revisedSlipId: r.revisedSlipId,
      action: r.action,
      accuseNpcId: r.accuseNpcId,
      unlockFacts: r.unlockFacts,
      logicBrief: r.logicBrief,
    })),
  };

  const system = `你是古风推理游戏《羅生門》的公案主笔。现在进入【第二阶段：剧本细节、证词与结局精修】。
题材规范（${genreConfig.name}）：
${constraints}

绝对约束：
1. 必须 100% 沿用蓝图中的所有 NPC id（n1/n2/n3）、证词 id（s1_0..s1_3、s2_0..s2_3、s3_0..s3_3）、规则 id（r1..r7）和疑点/版本 id，不得更改或遗漏！
2. 12 张证词卡须覆盖每位 NPC 的 timeIndex 0,1,2,3：
   - 每张卡的 originalText 须用第一人称引号“……”表述，28~58 字，细节与矛盾规则中的物证/他人证词形成清晰可推演的冲突！
   - 若某张卡是 n2 的密档 s2_3，设 locked:true，给出 unlockHint（说明口风压低或被同伙甩锅后才会交出），并在 npcTexts.n2 中填写 secretUnlockSummary / secretUnlockText。
3. 每条规则的 ruleTexts 须包含：
   - newSummary（10~14字改口后短摘要）
   - newText（30~60字带引号的改口后证词原文）
   - coreFacts（第三人称核心事实要点，供实时对质大模型即兴演绎不偏题）
   - fallbackDialogue（45~75字带神态与引号的精彩兜底台词）
   - note（18~28字勘录笔记）
4. 关联人物 relatedFigures 选 2~3 位案中未提审关键人，portraitKey 只能从下列选：${relKeys || '与证人池一致'}。
5. 五种结局 endings（truth / curved / scapegoat / sealed / partial）全部填满，artKey 从对应组选：${endLines}。
6. historicalRecords 2~3 条；factHistories 按 A/B/C/D 提供 2 条不重复书名对照；glossary 5~6 个古代称谓器物词条。

只输出纯 JSON：
{
  "historicalIntro": "80-140字史料背景引言（虚构公案须标明本卷演绎）",
  "historicalRecords": [
    {"id":"rec1","bookTitle":"《书名/卷宗名》","authorEra":"朝代 · 撰者或本卷演绎","stanceLabel":"四字立场","excerpt":"引文","modernNote":"一句白话解读"}
  ],
  "glossary": [
    {"term":"古代词条","meaning":"25字内释义"}
  ],
  "relatedFigures": [
    {"id":"rel1","name":"姓名","title":"身份","relationTag":"四字标签","portraitKey":"合法key","bio":"35-55字小传"}
  ],
  "npcTexts": {
    "n1": {"confessText":"50-85字招供台词","confessFactsSummary":"第三人称招供要点"},
    "n2": {"secretUnlockSummary":"10字密档新摘要","secretUnlockText":"40-70字交出密档台词","confessText":"50-85字招供台词","confessFactsSummary":"第三人称招供要点"},
    "n3": {"confessText":"50-85字招供台词","confessFactsSummary":"第三人称招供要点"}
  },
  "slips": [
    {"id":"s1_0","npcId":"n1","timeIndex":0,"summary":"10字内摘要","location":"地点","present":["在场人"],"originalText":"“第一人称证词”"}
  ],
  "ruleTexts": {
    "r1": {"newSummary":"12字摘要","newText":"“改口后新证词”","coreFacts":"第三人称核心事实","fallbackDialogue":"神态+“台词”","note":"勘录笔记一句话"}
  },
  "factHistories": {
    "A": [{"book":"《史料甲》","versionId":"a_truth","note":"简要注记"},{"book":"《史料乙》","versionId":null,"note":"未载"}]
  },
  "endings": {
    "truth": {"stamp":"直笔\\n存信","grade":"甲等 · 直笔存信","title":"八字标题","body":"60-100字判词","aftermath":"45-80字余波","artKey":"合法key"},
    "curved": {"stamp":"曲笔\\n定本","grade":"乙等 · 罗生门结局","title":"八字标题","body":"...","aftermath":"...","artKey":"合法key"},
    "scapegoat": {"stamp":"孤臣\\n代过","grade":"乙等 · 替罪羊结局","title":"八字标题","body":"...","aftermath":"...","artKey":"合法key"},
    "sealed": {"stamp":"残卷\\n封存","grade":"丙等 · 千古悬案","title":"八字标题","body":"...","aftermath":"...","artKey":"合法key"},
    "partial": {"stamp":"疑云\\n未尽","grade":"乙等 · 半部实录","title":"八字标题","body":"...","aftermath":"...","artKey":"合法key"}
  }
}`;

  const user = `第一阶段锁定蓝图：\n${JSON.stringify(compactBlueprint)}\n请按蓝图补全全部剧本血肉并直接输出 JSON。`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/** 校验未通过时，携带精准诊断清单发起单次定向修补 */
function buildRepairMessages({ caseDef, errors, assetPool, genreConfig }) {
  const system = `你是《羅生門》卷宗逻辑校验修复器（题材：${genreConfig.name}）。
下方卷宗未通过确定性防死局图校验器，必须修复所有报错并输出修复后的完整 JSON（保留所有合法情节与中文文本，只修正逻辑/引用/字段错误）。
可用动态素材池：
${summarizeAssetPoolForPrompt(assetPool)}

必须全部消除的错误清单：
${errors.map((e, i) => `${i + 1}. ${e}`).join('\n')}

只输出修复后的完整 CaseDefinition JSON，不要附带任何解释文字。`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify(caseDef) },
  ];
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function makeUniqueBooks(historyList, fallbackBook) {
  const out = [];
  const seen = new Set();
  for (const h of Array.isArray(historyList) ? historyList : []) {
    if (!h || typeof h.book !== 'string' || !h.book.trim()) continue;
    const book = h.book.trim();
    if (seen.has(book)) continue;
    seen.add(book);
    out.push({
      book,
      versionId: typeof h.versionId === 'string' || h.versionId === null ? h.versionId : null,
      note: String(h.note || '未载').trim(),
    });
  }
  if (out.length === 0) {
    out.push({ book: fallbackBook, versionId: null, note: '卷宗未载，待考' });
  }
  return out;
}

/** 把 Phase 1 蓝图与 Phase 2 细节合并为规范化的 CaseDefinition（不伪造核心推理拓扑） */
export function assembleCaseFromPhases(blueprint, details, assetPool) {
  const nowId = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const rawNpcs = Array.isArray(blueprint.npcs) ? blueprint.npcs : [];
  const npcTexts = details?.npcTexts && typeof details.npcTexts === 'object' ? details.npcTexts : {};

  const npcs = rawNpcs.map((n) => {
    const t = npcTexts[n.id] || {};
    return {
      id: String(n.id || '').trim(),
      name: String(n.name || '').trim(),
      title: String(n.title || '').trim(),
      shortDesc: String(n.shortDesc || '当堂受审证人').trim(),
      historical: Boolean(n.historical),
      portraitKey: String(n.portraitKey || '').trim(),
      initialCrack: clampInt(n.initialCrack, 10, 30, 18),
      initialGuard: clampInt(n.initialGuard, 45, 68, 55),
      secretMotive: String(n.secretMotive || '隐瞒当夜实情以求自保').trim(),
      ...(n.secretSlipId
        ? {
            secretSlipId: String(n.secretSlipId).trim(),
            secretUnlockSummary: String(t.secretUnlockSummary || n.secretUnlockSummary || '交出袖中密证').trim(),
            secretUnlockText: String(
              t.secretUnlockText || n.secretUnlockText || '“事已至此，我便把藏着的东西交出来！”'
            ).trim(),
            secretUnlockFacts: Array.isArray(n.secretUnlockFacts) ? n.secretUnlockFacts : [],
          }
        : {}),
      confessText: String(t.confessText || n.confessText || `“大人明鉴，${n.name || '在下'}招了！”`).trim(),
      confessFactsSummary: String(
        t.confessFactsSummary || n.confessFactsSummary || t.confessText || n.secretMotive || ''
      ).trim(),
      confessFacts: Array.isArray(n.confessFacts) ? n.confessFacts : [],
    };
  });

  const secretSlipSet = new Set(npcs.map((n) => n.secretSlipId).filter(Boolean));
  const rawSlips = Array.isArray(details?.slips) ? details.slips : Array.isArray(blueprint.slips) ? blueprint.slips : [];
  const slips = rawSlips.map((s) => {
    const id = String(s.id || '').trim();
    const isSecret = Boolean(s.locked) || secretSlipSet.has(id);
    return {
      id,
      npcId: String(s.npcId || '').trim(),
      timeIndex: Number(s.timeIndex),
      summary: String(s.summary || '').trim(),
      originalText: String(s.originalText || '').trim(),
      location: String(s.location || '公堂旧址').trim(),
      present: Array.isArray(s.present) && s.present.length > 0 ? s.present.map(String) : ['当事众人'],
      ...(isSecret
        ? {
            locked: true,
            unlockHint: String(
              s.unlockHint || '此人此刻口风正紧，死捂着不肯松口；若让同伙当面指认他，或许会为自保交出来。'
            ).trim(),
          }
        : {}),
    };
  });

  const ruleTexts = details?.ruleTexts && typeof details.ruleTexts === 'object' ? details.ruleTexts : {};
  const rawRules = Array.isArray(blueprint.contradictions) ? blueprint.contradictions : [];
  const contradictions = rawRules.map((r) => {
    const rt = ruleTexts[r.id] || {};
    const action = r.action === 'COUNTER_ACCUSE' ? 'COUNTER_ACCUSE' : 'REVISE_ALIBI';
    const reqs = Array.isArray(r.requiresRules) ? r.requiresRules.filter((x) => typeof x === 'string' && x.trim()) : [];
    return {
      id: String(r.id || '').trim(),
      pair: Array.isArray(r.pair) ? [String(r.pair[0] || '').trim(), String(r.pair[1] || '').trim()] : ['', ''],
      ...(reqs.length > 0 ? { requiresRules: reqs } : {}),
      speakerNpcId: String(r.speakerNpcId || '').trim(),
      revisedSlipId: String(r.revisedSlipId || '').trim(),
      action,
      ...(action === 'COUNTER_ACCUSE' && r.accuseNpcId ? { accuseNpcId: String(r.accuseNpcId).trim() } : {}),
      newSummary: String(rt.newSummary || r.newSummary || r.logicBrief || '改口圆谎').trim().slice(0, 22),
      newText: String(rt.newText || r.newText || rt.fallbackDialogue || '“此事另有隐情……”').trim(),
      coreFacts: String(rt.coreFacts || r.coreFacts || r.logicBrief || rt.newText || '').trim(),
      fallbackDialogue: String(rt.fallbackDialogue || r.fallbackDialogue || rt.newText || '“大人既已查到此处，我只得实说。”').trim(),
      crackDelta: clampInt(r.crackDelta, 12, 42, 26),
      unlockFacts: Array.isArray(r.unlockFacts) ? r.unlockFacts.map(String) : [],
      note: String(rt.note || r.note || r.logicBrief || '当堂改口，露出破绽。').trim(),
    };
  });

  const factHistories = details?.factHistories && typeof details.factHistories === 'object' ? details.factHistories : {};
  const bookTitle = String(blueprint.caseBookTitle || `《${blueprint.title || '旧案'}卷宗》`).trim();
  const facts = (Array.isArray(blueprint.facts) ? blueprint.facts : []).map((f) => ({
    id: String(f.id || '').trim(),
    question: String(f.question || '').trim(),
    initialVersionIds: Array.isArray(f.initialVersionIds) ? f.initialVersionIds.map(String) : [],
    versions: (Array.isArray(f.versions) ? f.versions : []).map((v) => ({
      id: String(v.id || '').trim(),
      text: String(v.text || '').trim(),
      isTruth: Boolean(v.isTruth),
      ...(v.isOfficial ? { isOfficial: true } : {}),
      ...(v.scapegoat ? { scapegoat: true } : {}),
    })),
    history: makeUniqueBooks(factHistories[f.id] || f.history, bookTitle),
  }));

  const defaultEndings = {
    truth: {
      stamp: '直笔\n存信',
      grade: '甲等 · 直笔存信',
      title: `${blueprint.title || '此案'}水落石出`,
      body: '你逐条戳穿三方口供矛盾，将全部真相如实载入卷宗。',
      aftermath: '案卷合拢之时，尘封一夜的隐情终于有了铁笔定论。',
      artKey: '',
    },
    curved: {
      stamp: '曲笔\n定本',
      grade: '乙等 · 罗生门结局',
      title: '体面成卷，真相暗藏',
      body: '你虽已看穿大半隐情，落笔时却顺着各方体面写下官样定本。',
      aftermath: '史书留下的，从来只是有人愿意留下的那一页。',
      artKey: '',
    },
    scapegoat: {
      stamp: '孤臣\n代过',
      grade: '乙等 · 替罪羊结局',
      title: '一人担罪，草草结案',
      body: '你采信了堂上甩锅之词，让替罪之人扛下了整桩公案。',
      aftermath: '堂下冷笑未散，真正藏在幕后的黑手已全身而退。',
      artKey: '',
    },
    sealed: {
      stamp: '残卷\n封存',
      grade: '丙等 · 千古悬案',
      title: '烛尽难明，悬案入库',
      body: '十支烛火燃尽，堂上三张嘴依然众说纷纭，只能记为存疑封存。',
      aftermath: '提示：先拿关键物证去撞最先露出破绽的一条证词，打开连锁突破口。',
      artKey: '',
    },
    partial: {
      stamp: '疑云\n未尽',
      grade: '乙等 · 半部实录',
      title: '真伪参半，勉强成卷',
      body: '你撬开了一半真相，却仍有关键疑点未能彻底坐实。',
      aftermath: '提示：当同伙互相指认时，口风骤松者往往藏着最关键的密证。',
      artKey: '',
    },
  };

  const rawEndings = details?.endings || blueprint.endings || {};
  const endings = {};
  for (const id of ENDING_IDS) {
    const src = rawEndings[id] || {};
    const fb = defaultEndings[id];
    endings[id] = {
      stamp: String(src.stamp || fb.stamp).trim(),
      grade: String(src.grade || fb.grade).trim(),
      title: String(src.title || fb.title).trim(),
      body: String(src.body || fb.body).trim(),
      aftermath: String(src.aftermath || fb.aftermath).trim(),
      artKey: String(src.artKey || '').trim(),
    };
  }

  // 自动校验 starterPair：确保指向一条开局无前置且未锁定的规则
  const firstOpenRule = contradictions.find(
    (r) =>
      (!r.requiresRules || r.requiresRules.length === 0) &&
      !secretSlipSet.has(r.pair[0]) &&
      !secretSlipSet.has(r.pair[1])
  );
  let starterPair = Array.isArray(blueprint.starterPair) && blueprint.starterPair.length === 2
    ? [String(blueprint.starterPair[0]).trim(), String(blueprint.starterPair[1]).trim()]
    : firstOpenRule?.pair;
  if (
    starterPair &&
    !contradictions.some(
      (r) =>
        (!r.requiresRules || r.requiresRules.length === 0) &&
        ((r.pair[0] === starterPair[0] && r.pair[1] === starterPair[1]) ||
          (r.pair[0] === starterPair[1] && r.pair[1] === starterPair[0])) &&
        !secretSlipSet.has(r.pair[0]) &&
        !secretSlipSet.has(r.pair[1])
    )
  ) {
    starterPair = firstOpenRule?.pair;
  }

  const assembled = {
    id: nowId,
    orderLabel: '自拟卷宗',
    title: String(blueprint.title || '无名公案').trim(),
    eraLine: String(blueprint.eraLine || '古代旧案 · 夜审').trim(),
    playerRole: String(blueprint.playerRole || '奉命复勘主官').trim(),
    mission: String(blueprint.mission || '查清当夜四个关键疑点，落笔定案。').trim(),
    briefingSummary: String(blueprint.briefingSummary || blueprint.mission || '').trim(),
    starterPair,
    starterHint: String(blueprint.starterHint || '先选出两张相互矛盾的卡片，再按“对质”。').trim(),
    verdictLead: String(
      blueprint.verdictLead || '这一夜写进卷宗的样子，由你决定。每一条只能写你已经问出来的说法；没问出来的，只能照旧口径写，或记为存疑。'
    ).trim(),
    eraSetting: String(blueprint.eraSetting || blueprint.eraLine || '古代公案').trim(),
    interrogatorRole: String(blueprint.interrogatorRole || blueprint.playerRole || '问案主官').trim(),
    caseBookTitle: bookTitle,
    backdropKey: String(blueprint.backdropKey || '').trim(),
    openingShots: (Array.isArray(blueprint.openingShots) ? blueprint.openingShots : []).slice(0, 3).map((s) => ({
      artKey: String(s?.artKey || '').trim(),
      caption: String(s?.caption || '').trim(),
    })),
    bgmTheme: String(blueprint.bgmTheme || '').trim(),
    weatherTheme: inferWeatherTheme(blueprint),
    historicalIntro: String(details?.historicalIntro || blueprint.briefingSummary || blueprint.mission || '').trim(),
    historicalRecords: (Array.isArray(details?.historicalRecords) ? details.historicalRecords : []).map((r, i) => ({
      id: String(r?.id || `rec-${i + 1}`),
      bookTitle: String(r?.bookTitle || bookTitle).trim(),
      authorEra: String(r?.authorEra || '本卷演绎').trim(),
      stanceLabel: String(r?.stanceLabel || '各方笔录').trim(),
      excerpt: String(r?.excerpt || '卷宗残缺，诸说不一。').trim(),
      modernNote: String(r?.modernNote || '各执一词，须当堂核验。').trim(),
    })),
    glossary: (Array.isArray(details?.glossary) ? details.glossary : [])
      .filter((g) => g && typeof g.term === 'string' && g.term.trim() && typeof g.meaning === 'string' && g.meaning.trim())
      .map((g) => ({ term: g.term.trim(), meaning: g.meaning.trim() })),
    candles: 10,
    timeSlots: (Array.isArray(blueprint.timeSlots) ? blueprint.timeSlots : []).slice(0, 4).map((t, i) => ({
      label: String(t?.label || `时辰${i + 1}`).trim(),
      clock: String(t?.clock || '').trim(),
      caption: String(t?.caption || '').trim(),
      artKey: String(t?.artKey || '').trim(),
    })),
    npcs,
    relatedFigures: (Array.isArray(details?.relatedFigures) ? details.relatedFigures : [])
      .filter((f) => f && f.name)
      .slice(0, 4)
      .map((f, i) => ({
        id: String(f.id || `rel-${i + 1}`),
        name: String(f.name).trim(),
        title: String(f.title || '案中关联人').trim(),
        relationTag: String(f.relationTag || '关联人物').trim(),
        portraitKey: String(f.portraitKey || '').trim(),
        bio: String(f.bio || '').trim(),
      })),
    slips,
    evidences: (Array.isArray(blueprint.evidences) ? blueprint.evidences : []).slice(0, 3).map((e) => ({
      id: String(e?.id || '').trim(),
      title: String(e?.title || '').trim(),
      shortLabel: String(e?.shortLabel || '').trim(),
      artKey: String(e?.artKey || '').trim(),
      detail: String(e?.detail || '').trim(),
    })),
    contradictions,
    facts,
    endings,
  };

  const bound = bindCaseAssets(assembled, assetPool);
  return {
    ...bound,
    weatherTheme: inferWeatherTheme(bound),
  };
}

/**
 * 端到端两阶段自拟公案生成入口（含题材合规校验、动态素材绑定、防死局图校验与单次定向修补）
 */
export async function generateCustomCase(body, env = {}, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const startedAt = Date.now();
  const genreConfig = getGenreConfig(body?.genreId);

  const rawPrompt = String(body?.prompt || '').trim();
  const extraContext = String(body?.extraContext || '').trim().slice(0, 260);
  const existingTitles = Array.isArray(body?.existingTitles) ? body.existingTitles : [];
  const rawTier = Number(body?.difficultyTier);
  const difficultyTier = rawTier >= 1 && rawTier <= 5 ? Math.round(rawTier) : 1;
  const tierDesignHintMap = {
    1: '【难度档位：一阶·初入史馆】轻松入门：明线物证直指矛盾，无假改口（找对即破），1条连环依赖即可，容错宽松、逻辑清朗，切勿堆高数值墙。',
    2: '【难度档位：二阶·试锋问案】引入 2~3 条「强行圆谎」假改口与问错扣 2 烛，保留清晰的破局主线与适中跨人互指。',
    3: '【难度档位：三阶·抽丝剥茧】无卡关提示，强化跨人互指压低口风与锁档撬证，设 1-2 层连环推理与假改口辨析。',
    4: '【难度档位：四阶·暗流涌动】设计双人时间线伪证闭环与 2-3 层因果反转链，须先以物证破局再跨时辰击穿同盟。',
    5: '【难度档位：五阶·铁笔问心】设计三方证词三角互锁与暗藏史实微瑕的复合口供，全凭严密推理拆解。',
  };
  const compliance = checkPromptGenreCompliance(rawPrompt, genreConfig);
  if (!compliance.ok) {
    return { ok: false, status: 400, code: 'GENRE_REJECTED', reason: compliance.reason };
  }
  const dupCheck = checkDuplicateCasePrompt(`${rawPrompt} ${extraContext}`, existingTitles);
  if (!dupCheck.ok) {
    return { ok: false, status: 400, code: 'DUPLICATE_CASE', reason: dupCheck.reason };
  }
  if (extraContext) {
    const extraCheck = checkPromptGenreCompliance(extraContext.length >= 6 ? extraContext : `${rawPrompt} ${extraContext}`, genreConfig);
    if (!extraCheck.ok) {
      return { ok: false, status: 400, code: 'GENRE_REJECTED', reason: extraCheck.reason };
    }
  }
  const tierHint = tierDesignHintMap[difficultyTier] || tierDesignHintMap[1];
  const fullPrompt = extraContext
    ? `${rawPrompt}\n补充背景与伏笔要求：${extraContext}\n${tierHint}`
    : `${rawPrompt}\n${tierHint}`;

  const assetPool = options.assetPool;
  if (!assetPool || !assetPool.portraits?.length || !assetPool.timeSlots?.length || !assetPool.evidences?.length) {
    return { ok: false, status: 500, code: 'EMPTY_ASSET_POOL', reason: '素材池暂未就绪，请稍后重试' };
  }

  const userApiKey = String(body?.userApiKey || '').trim();
  const userProvider = body?.userProvider === 'dashscope' ? 'dashscope' : 'modelscope';
  const userModel = String(body?.userModel || '').trim().slice(0, 80);

  const serverMsKey = String(env.MODELSCOPE_API_KEY || '').trim();
  const geminiApiKey = String(env.GEMINI_API_KEY || '').trim();

  // 优先级：1) 玩家自带个人 Key（魔搭 / 阿里云百炼） -> 2) 魔搭服务端公用额度 -> 3) 本地 Google AI Ultra 测试通道
  let provider = null;
  let apiKey = '';
  let baseUrl = String(env.MODELSCOPE_BASE_URL || DEFAULT_BASE_URL);
  if (userApiKey) {
    provider = userProvider;
    apiKey = userApiKey;
    if (provider === 'dashscope') {
      baseUrl = DASHSCOPE_CHAT_URL;
    }
  } else if (serverMsKey) {
    provider = 'modelscope';
    apiKey = serverMsKey;
  } else if (geminiApiKey) {
    provider = 'gemini';
    apiKey = geminiApiKey;
  }

  if (!provider || !apiKey) {
    return {
      ok: false,
      status: 401,
      code: 'NO_API_KEY',
      reason: '当前未配置公用算力密钥，请展开下方「自定义模型与密钥」填入个人魔搭或阿里云百炼 API Key 后再试。',
    };
  }

  const thinkingLevel = String(env.GEMINI_THINKING_LEVEL || DEFAULT_GEMINI_THINKING).toUpperCase();
  const model =
    provider === 'gemini'
      ? String(env.GEMINI_CASE_MODEL || DEFAULT_GEMINI_MODEL)
      : provider === 'dashscope'
        ? userModel || DEFAULT_DASHSCOPE_MODEL
        : userModel || String(env.MODELSCOPE_CASE_MODEL || env.MODELSCOPE_MODEL || DEFAULT_MODEL);
  const displayModelName = provider === 'gemini' ? `${model} (${thinkingLevel})` : model;
  const eraOpt = (genreConfig.eraOptions || []).find((e) => e.id === body?.eraId);
  const eraLabel = eraOpt ? `${eraOpt.label}（${eraOpt.hint}）` : '不限朝代';

  // 阶段一：公案骨架与推理图
  const p1 = await callModelJson({
    provider,
    apiKey,
    baseUrl,
    model,
    thinkingLevel,
    messages: buildBlueprintMessages({ prompt: fullPrompt, eraLabel, assetPool, genreConfig }),
    maxTokens: 2400,
    temperature: 0.72,
    timeoutMs: provider === 'gemini' ? 90_000 : 32_000,
    fetchImpl,
  });
  if (!p1.ok) {
    return { ok: false, status: 502, code: 'PHASE1_FAILED', reason: `第一阶段拟定蓝图失败：${p1.reason}` };
  }

  // 阶段二：剧本血肉与证词结局
  const p2 = await callModelJson({
    provider,
    apiKey,
    baseUrl,
    model,
    thinkingLevel,
    messages: buildDetailMessages({ blueprint: p1.data, assetPool, genreConfig }),
    maxTokens: 3800,
    temperature: 0.78,
    timeoutMs: provider === 'gemini' ? 95_000 : 42_000,
    fetchImpl,
  });
  if (!p2.ok) {
    return { ok: false, status: 502, code: 'PHASE2_FAILED', reason: `第二阶段展开证词失败：${p2.reason}` };
  }

  let candidate = assembleCaseFromPhases(p1.data, p2.data, assetPool);
  let validation = validateCaseGraph(candidate, { assetPool });
  let repaired = false;

  // 若首次未过防死局校验，发起 1 次精准定向修补
  if (!validation.valid) {
    const repair = await callModelJson({
      provider,
      apiKey,
      baseUrl,
      model,
      thinkingLevel,
      messages: buildRepairMessages({ caseDef: candidate, errors: validation.errors, assetPool, genreConfig }),
      maxTokens: 4200,
      temperature: 0.35,
      timeoutMs: provider === 'gemini' ? 90_000 : 36_000,
      fetchImpl,
    });
    if (repair.ok && repair.data) {
      repaired = true;
      const merged = {
        ...candidate,
        ...repair.data,
        id: candidate.id,
        orderLabel: '自拟卷宗',
        candles: 10,
      };
      candidate = bindCaseAssets(merged, assetPool);
      validation = validateCaseGraph(candidate, { assetPool });
    }
  }

  if (!validation.valid) {
    return {
      ok: false,
      status: 422,
      code: 'VALIDATION_FAILED',
      reason: '生成的公案未通过防死局逻辑验卷，已自动拦截，请微调创意或重试一次。',
      validationErrors: validation.errors,
    };
  }

  candidate = { ...candidate, difficultyTier };

  return {
    ok: true,
    status: 200,
    caseDef: candidate,
    validation,
    meta: {
      modelName: displayModelName,
      genreId: genreConfig.id,
      repaired,
      usedUserApiKey: Boolean(userApiKey),
      elapsedMs: Date.now() - startedAt,
      assetPoolCases: assetPool.sourceCaseIds,
    },
  };
}
