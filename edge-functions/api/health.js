export async function onRequestGet(context) {
  const env = context?.env || {};
  const modelName = env.MODELSCOPE_MODEL || "Qwen/Qwen2.5-72B-Instruct";
  return new Response(
    JSON.stringify({
      ok: true,
      hasServerApiKey: Boolean(env.MODELSCOPE_API_KEY),
      modelName,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
}
