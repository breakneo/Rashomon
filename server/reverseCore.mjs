/**
 * 《罗生门》逆向玩法「执词乱史」服务端裁判（魔搭 / 阿里云百炼 / Gemini 本地测试）
 * 玩家扮演任意一位案中嫌疑人，面对 AI 主审官呈上的真实矛盾物证自由辩解或祸水东引；
 * 模型仅产出裁判话术与逻辑评分建议，数值增减由确定性边界强约束，无密钥时无缝降级本地规则引擎。
 */

import { DEFAULT_BASE_URL, DEFAULT_MODEL } from './clashCore.mjs';

const DASHSCOPE_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DASHSCOPE_DEFAULT_MODEL = 'qwen-plus';
const VALID_TAGS = new Set(['密不透风', '勉强过关', '露出马脚', '自相矛盾']);

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function extractJson(text) {
  const s = String(text || '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function judgeReverseTurn(body, env = {}) {
  const userProvider = body.userProvider === 'dashscope' ? 'dashscope' : 'modelscope';
  const userKey = typeof body.userApiKey === 'string' ? body.userApiKey.trim() : '';
  const userModel = typeof body.userModel === 'string' ? body.userModel.trim() : '';

  const hasUserKey = userKey.length >= 8;
  const serverMsKey = String(env.MODELSCOPE_API_KEY || '').trim();
  const serverGeminiKey = !serverMsKey ? String(env.GEMINI_API_KEY || '').trim() : '';

  if (!hasUserKey && !serverMsKey && !serverGeminiKey) {
    return { ok: false, reason: 'no-api-key' };
  }

  const systemPrompt = [
    `你是古代公案推理游戏《羅生門》中的当堂主审官（${body.interrogatorRole || '执笔史官'}），正在审理${body.eraSetting || '古代'}旧案《${body.caseTitle || '公案'}》。`,
    '此刻涉案嫌疑人当堂自辩、试图金蝉脱壳，你需要根据呈堂证物、对方原话以及公堂三方攻守同盟/互相甩锅的博弈局势，严格评判这番辩词能否自圆其说、能否避重就轻或成功祸水东引。',
    '严禁出现“AI”“模型”“玩家”“系统”等任何现代出戏字眼，严禁输出 Markdown 代码块以外的多余说明，必须返回合法 JSON：',
    '{"verdictTag":"密不透风|勉强过关|露出马脚|自相矛盾","coherence":0到100整数,"suspicionDelta":-12到32整数,"poiseDelta":-18到12整数,"interrogatorReply":"50到95字古风公堂判词与尖锐追问，有压迫感","accompliceNote":"8到14字旁听同伙反应，不带引号"}',
    '评分尺规：',
    '- 若辩词紧扣时间/地点/证物漏洞、能合理圆场或借同僚疑点转移视线：coherence 72-95，suspicionDelta -10~+6，verdictTag 选 密不透风 或 勉强过关；',
    '- 若辩词敷衍、胡言乱语、字数极短或当堂露怯自曝：coherence 10-45，suspicionDelta +18~+32，verdictTag 选 露出马脚 或 自相矛盾。',
  ].join('\n');

  const userPrompt = [
    `【当前回合】第 ${body.round || 1} / ${body.maxRounds || 4} 轮（主审怀疑度 ${body.suspicion ?? 20}/100，嫌疑人镇定度 ${body.poise ?? 75}/100）`,
    `【当堂受审人】${body.playerNpcName}（${body.playerNpcTitle}）`,
    `【其暗中试图遮掩的过失】${body.playerNpcSecret || '隐瞒当夜实情'}`,
    `【同堂其余证人与同盟态势】${body.allyStatusSummary || (body.otherNpcNames || []).join('、')}`,
    `【本轮呈堂铁证/矛盾】${body.challengePairSummary || ''}`,
    `【主审官本轮发难】${body.challengePrompt || ''}`,
    `【受审人采取策略】${body.tacticLabel || '借辞圆谎'}${body.targetNpcName ? `（矛头直指：${body.targetNpcName}）` : ''}`,
    `【受审人当堂自辩】${String(body.playerDefense || '').slice(0, 320)}`,
    body.historySummary ? `【前几轮交锋摘要】${String(body.historySummary).slice(0, 260)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    let rawText = '';
    let modelName = DEFAULT_MODEL;

    if (hasUserKey || serverMsKey) {
      const apiKey = hasUserKey ? userKey : serverMsKey;
      const baseUrl = hasUserKey && userProvider === 'dashscope' ? DASHSCOPE_BASE_URL : env.MODELSCOPE_BASE_URL || DEFAULT_BASE_URL;
      modelName =
        userModel ||
        (hasUserKey && userProvider === 'dashscope' ? DASHSCOPE_DEFAULT_MODEL : env.MODELSCOPE_MODEL || DEFAULT_MODEL);

      const resp = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelName,
          temperature: 0.65,
          max_tokens: 520,
          ...(hasUserKey && userProvider === 'dashscope' ? {} : { enable_thinking: false }),
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(18_000),
      });
      if (!resp.ok) return { ok: false, reason: `http-${resp.status}` };
      const json = await resp.json();
      rawText = json?.choices?.[0]?.message?.content || '';
    } else if (serverGeminiKey) {
      modelName = env.GEMINI_CASE_MODEL || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${serverGeminiKey}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.65,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: 'LOW' },
          },
        }),
        signal: AbortSignal.timeout(24_000),
      });
      if (!resp.ok) return { ok: false, reason: `gemini-${resp.status}` };
      const json = await resp.json();
      rawText = (json?.candidates?.[0]?.content?.parts || [])
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('');
    }

    const parsed = extractJson(rawText);
    if (!parsed || typeof parsed.interrogatorReply !== 'string' || !parsed.interrogatorReply.trim()) {
      return { ok: false, reason: 'invalid-json' };
    }

    const coherence = clamp(Number(parsed.coherence ?? 58), 5, 100);
    const suspicionDelta = clamp(Number(parsed.suspicionDelta ?? (coherence >= 70 ? 6 : 20)), -12, 34);
    const poiseDelta = clamp(Number(parsed.poiseDelta ?? (coherence >= 65 ? 4 : -10)), -18, 12);
    const verdictTag = VALID_TAGS.has(parsed.verdictTag)
      ? parsed.verdictTag
      : coherence >= 80
        ? '密不透风'
        : coherence >= 58
          ? '勉强过关'
          : coherence >= 36
            ? '露出马脚'
            : '自相矛盾';

    return {
      ok: true,
      modelName,
      engineSource: 'modelscope-api',
      coherence,
      suspicionDelta,
      poiseDelta,
      verdictTag,
      interrogatorReply: parsed.interrogatorReply.trim().slice(0, 140),
      accompliceNote: typeof parsed.accompliceNote === 'string' ? parsed.accompliceNote.trim().slice(0, 18) : '',
    };
  } catch {
    return { ok: false, reason: 'network-timeout' };
  }
}
