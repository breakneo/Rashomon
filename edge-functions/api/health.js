export async function onRequestGet(context) {
  const env = context?.env || {};
  const modelName = env.MODELSCOPE_MODEL || 'Qwen/Qwen3.8-Flash-Next';
  const hasDash = Boolean(env.DASHSCOPE_API_KEY);
  return new Response(
    JSON.stringify({
      ok: true,
      hasServerApiKey: Boolean(env.MODELSCOPE_API_KEY),
      modelName,
      hasDashScopeKey: hasDash,
      hasLocalTts: false,
      asrProvider: hasDash ? 'dashscope-qwen3-asr' : 'modelscope-qwen3-asr',
      ttsProvider: hasDash ? 'dashscope-qwen3-tts' : 'browser-speech',
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
}
