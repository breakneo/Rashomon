/**
 * 《罗生门》对质台词生成（魔搭 API-Inference，OpenAI 兼容接口）
 * Node 服务端与 EdgeOne 边缘函数共用；模型只生成台词与动作提议，数值由前端规则层结算。
 */

export const DEFAULT_BASE_URL = 'https://api-inference.modelscope.cn/v1/chat/completions';
export const DEFAULT_MODEL = 'Qwen/Qwen3.8-Flash-Next';

const ACTIONS = new Set(['REVISE_ALIBI', 'COUNTER_ACCUSE', 'LOCK_EVIDENCE', 'CRACK_CONFESS', 'EVADE_SOFT']);

function extractJson(text) {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s === -1 || e <= s) return null;
  try {
    return JSON.parse(text.slice(s, e + 1));
  } catch {
    return null;
  }
}

export function buildMessages(body) {
  const sp = body.speaker || {};
  const situation = {
    hit: body.willConfess
      ? `证据已彻底击穿你的防线，你必须吐露实情，意思要与这段话一致（可换说法）：${body.mustSay}`
      : `证据戳中了你口供的漏洞，你必须当场改口，改口后的说法意思要与这句一致：${body.mustSay}${body.accuseName ? `；并顺势把责任推给${body.accuseName}` : ''}`,
    repeat: '这件事你方才已经回应过，不耐烦地重申之前的说法，不透露任何新信息。',
    locked: '你此刻底气十足，料定史官拿你没办法，干脆闭口不答，只用简短动作或一句话打发过去。',
    miss: '这两条信息并不构成真正的矛盾，你从容地搪塞过去，不改口、不透露新信息。',
  }[body.outcome] || '从容搪塞。';

  const system = `你在扮演古风推理游戏《罗生门》卷宗《${body.caseTitle || '烛影斧声'}》中的人物：${sp.name}（${sp.title}），北宋开宝九年。
隐秘动机：${sp.secretMotive || '保身避祸'}。
当前心理：口供破绽 ${sp.crack ?? 20}/100，底气 ${sp.guard ?? 50}/100。
此前经历：${(sp.memory || []).join('；') || '首次接受史官询问'}。
对话对象是奉命修撰《太祖实录》的史官。
本次情形：${situation}
要求：用宋代人物口吻、通俗易懂的白话夹少量文言，40-80 字，可带一处简短神态描写；不得编造与情形相悖的新事实。
只输出 JSON：{"proposedAction":"REVISE_ALIBI|COUNTER_ACCUSE|LOCK_EVIDENCE|CRACK_CONFESS|EVADE_SOFT","dialogue":"..."}`;

  const user = `史官拿出【${body.cardA?.label}】：${body.cardA?.text}\n又拿出【${body.cardB?.label}】：${body.cardB?.text}${
    body.question ? `\n史官追问：“${body.question}”` : ''
  }\n请直接输出 JSON。`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/** 调用模型；失败返回 { ok:false, reason } 让前端用本地台词 */
export async function generateClash(body, env, fetchImpl = fetch) {
  const apiKey = body.userApiKey || env.MODELSCOPE_API_KEY || '';
  const model = env.MODELSCOPE_MODEL || DEFAULT_MODEL;
  if (!apiKey) return { ok: false, reason: '未配置推理密钥' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const resp = await fetchImpl(env.MODELSCOPE_BASE_URL || DEFAULT_BASE_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.75,
        max_tokens: 260,
        enable_thinking: false,
        messages: buildMessages(body),
      }),
    });
    if (!resp.ok) return { ok: false, reason: `上游 ${resp.status}` };
    const json = await resp.json();
    const parsed = extractJson(json?.choices?.[0]?.message?.content || '');
    if (!parsed || typeof parsed.dialogue !== 'string' || !parsed.dialogue.trim()) {
      return { ok: false, reason: '模型输出无法解析' };
    }
    return {
      ok: true,
      modelName: model,
      dialogue: parsed.dialogue.trim().slice(0, 160),
      proposedAction: ACTIONS.has(parsed.proposedAction) ? parsed.proposedAction : 'EVADE_SOFT',
    };
  } catch {
    return { ok: false, reason: '推理超时' };
  } finally {
    clearTimeout(timer);
  }
}
