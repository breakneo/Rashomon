/**
 * 腾讯云 EdgeOne Pages 边缘函数：POST /api/clash
 * 安全转发魔搭 API Inference；未配置密钥或上游超时时，透明返回本地确定性推演信号。
 */

const DEFAULT_BASE_URL = "https://api-inference.modelscope.cn/v1/chat/completions";
const DEFAULT_MODEL = "Qwen/Qwen3.8-Flash-Next";
const UPSTREAM_TIMEOUT_MS = 8500;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

function extractJsonObject(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context) {
  const { request, env = {} } = context || {};
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResp({ ok: false, error: "无效请求体" }, 400);
  }

  const apiKey = body?.userApiKey || env.MODELSCOPE_API_KEY || "";
  const baseUrl = env.MODELSCOPE_BASE_URL || DEFAULT_BASE_URL;
  const modelName = env.MODELSCOPE_MODEL || DEFAULT_MODEL;

  if (!apiKey) {
    return jsonResp({
      ok: false,
      engineSource: "local-rule-engine",
      reason: "未配置魔搭 API Token，透明使用本地确定性推演引擎",
    });
  }

  const target = body.targetNpc || {};
  const othersText = (body.otherNpcs || [])
    .map((o) => `${o.id}(${o.name}·${o.title}，当前防备${o.guard})`)
    .join("、");

  const systemPrompt = `你是古风公案推理游戏《罗生门》的 AI 角色扮演引擎。
请严格扮演北宋卷宗《${body.caseTitle || "烛影斧声"}》中的当事人：${target.name}（${target.title}）。
【隐秘动机】${target.secretMotive || "保身避祸"}
【当前状态】破绽=${target.crack ?? 25}/100，防备=${target.guard ?? 50}/100
【历史记忆】${(target.memory || []).join("；") || "首次接受实录院史官对质"}
【其他在场人物】${othersText}

玩家以「${body.cardALabel}」与「${body.cardBLabel}」向你当面对质${
    body.question ? `，并追问：“${body.question}”` : ""
  }。
${
  body.hitCoreContradiction
    ? "【重要】本次对质已命中你口供的核心漏洞，请给出极具宋代口吻、带微表情描写的紧张回应，并从 REVISE_ALIBI / COUNTER_ACCUSE / LOCK_EVIDENCE / CRACK_CONFESS 中提出一项战术动作。"
    : "本次对质未击中核心要害，可选择 EVADE_SOFT 或 LOCK_EVIDENCE 含糊搪塞。"
}

你必须只输出严格 JSON（不要加 markdown 代码块），字段如下：
{
  "proposedAction": "REVISE_ALIBI | COUNTER_ACCUSE | LOCK_EVIDENCE | CRACK_CONFESS | EVADE_SOFT",
  "dialogue": "40-90字宋代口吻回应（可含简短神态描写，如拂袖/额角渗汗）",
  "revisedSummary": "若改口，给出6-12字极简新主张（否则留空）",
  "revisedText": "若改口，给出30-55字新口供全文（否则留空）",
  "accuseTargetNpcId": "若为 COUNTER_ACCUSE，填另一位人物id（否则留空）",
  "crackDelta": 15,
  "guardDelta": 12
}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const resp = await fetch(baseUrl, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        temperature: 0.72,
        max_tokens: 320,
        enable_thinking: false,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `对质甲：${body.cardAText}\n对质乙：${body.cardBText}\n请直接输出 JSON。`,
          },
        ],
      }),
    });

    if (!resp.ok) {
      return jsonResp({
        ok: false,
        engineSource: "local-rule-engine",
        reason: `上游返回 ${resp.status}，已安全切换本地引擎`,
      });
    }

    const json = await resp.json();
    const content = json?.choices?.[0]?.message?.content || "";
    const parsed = extractJsonObject(content);
    if (!parsed || typeof parsed.dialogue !== "string") {
      return jsonResp({
        ok: false,
        engineSource: "local-rule-engine",
        reason: "模型输出解析失败，已安全切换本地引擎",
      });
    }

    const validActions = new Set([
      "REVISE_ALIBI",
      "COUNTER_ACCUSE",
      "LOCK_EVIDENCE",
      "CRACK_CONFESS",
      "EVADE_SOFT",
    ]);
    const proposedAction = validActions.has(parsed.proposedAction)
      ? parsed.proposedAction
      : body.hitCoreContradiction
        ? "REVISE_ALIBI"
        : "EVADE_SOFT";

    return jsonResp({
      ok: true,
      engineSource: "modelscope-api",
      modelName,
      proposal: {
        targetNpcId: target.id,
        proposedAction,
        dialogue: parsed.dialogue.slice(0, 160),
        revisedSummary:
          typeof parsed.revisedSummary === "string" && parsed.revisedSummary.trim()
            ? parsed.revisedSummary.trim().slice(0, 18)
            : undefined,
        revisedText:
          typeof parsed.revisedText === "string" && parsed.revisedText.trim()
            ? parsed.revisedText.trim().slice(0, 120)
            : undefined,
        revisedSlipId: body.suggestedSlipId,
        accuseTargetNpcId:
          typeof parsed.accuseTargetNpcId === "string" && parsed.accuseTargetNpcId.trim()
            ? parsed.accuseTargetNpcId.trim()
            : body.suggestedAccuseId,
        crackDelta: Number.isFinite(Number(parsed.crackDelta)) ? Number(parsed.crackDelta) : 20,
        guardDelta: Number.isFinite(Number(parsed.guardDelta)) ? Number(parsed.guardDelta) : 10,
      },
    });
  } catch {
    return jsonResp({
      ok: false,
      engineSource: "local-rule-engine",
      reason: "推理超时或网络异常，已安全切换本地引擎",
    });
  } finally {
    clearTimeout(timer);
  }
}
