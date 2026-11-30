/**
 * 腾讯云 EdgeOne Pages 边缘函数：POST /api/tts
 */
import { synthesizeSpeech } from '../../server/audioCore.mjs';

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
    const resData = await synthesizeSpeech(body, env);
    if (resData.ok) {
      return new Response(resData.audioBuffer, {
        status: 200,
        headers: {
          'Content-Type': resData.contentType,
          'Cache-Control': 'no-store',
          'X-TTS-Model': resData.modelName,
          ...CORS,
        },
      });
    }
    return reply(resData, 200);
  } catch {
    return reply({ ok: false, fallback: 'browser-tts', reason: '无效配音请求' }, 400);
  }
}
