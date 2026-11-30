export function buildMessages(body: Record<string, unknown>): { role: string; content: string }[];
export function generateClash(
  body: Record<string, unknown>,
  env: Record<string, unknown>,
  fetchImpl?: typeof fetch
): Promise<{ ok: boolean; reason?: string; modelName?: string; dialogue?: string; proposedAction?: string }>;
