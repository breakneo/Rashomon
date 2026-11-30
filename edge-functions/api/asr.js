/**
 * 腾讯云 EdgeOne Pages 边缘函数：POST /api/asr
 */
import { transcribeAudio, base64ToUint8 } from '../../server/audioCore.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-DashScope-Key, X-ASR-Context',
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
    const ct = request.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const body = await request.json();
      const audioBuffer = base64ToUint8(body?.audioBase64);
      return reply(
        await transcribeAudio(
          {
            audioBuffer,
            mimeType: body?.mimeType || 'audio/wav',
            context: body?.context,
            userDashScopeKey: body?.userDashScopeKey,
          },
          env
        )
      );
    }
    const arr = await request.arrayBuffer();
    const rawCtx = request.headers.get('x-asr-context');
    const asrContext = rawCtx ? decodeURIComponent(rawCtx) : undefined;
    const userDashScopeKey = request.headers.get('x-dashscope-key') || undefined;
    return reply(
      await transcribeAudio(
        {
          audioBuffer: new Uint8Array(arr),
          mimeType: ct || 'audio/wav',
          context: asrContext,
          userDashScopeKey,
        },
        env
      )
    );
  } catch {
    return reply({ ok: false, reason: '无效语音请求' }, 400);
  }
}
