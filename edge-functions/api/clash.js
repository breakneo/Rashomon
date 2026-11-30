/**
 * 腾讯云 EdgeOne Pages 边缘函数：POST /api/clash（与 Node 服务共用同一套提示词与解析逻辑）
 */
import { generateClash } from '../../server/clashCore.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const reply = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  });

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestPost(context) {
  const { request, env = {} } = context || {};
  try {
    const body = await request.json();
    return reply(await generateClash(body, env));
  } catch {
    return reply({ ok: false, reason: '无效请求' }, 400);
  }
}
