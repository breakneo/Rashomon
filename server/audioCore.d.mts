export function extractSpokenText(raw: string): string;
export function transcribeAudio(
  input: { audioBuffer: Uint8Array; mimeType?: string; context?: string; userDashScopeKey?: string },
  env: Record<string, unknown>,
  fetchImpl?: typeof fetch
): Promise<{ ok: boolean; text?: string; reason?: string; engineSource?: string; modelName?: string }>;
export function synthesizeSpeech(
  input: { text: string; npcId?: string; userDashScopeKey?: string },
  env: Record<string, unknown>,
  fetchImpl?: typeof fetch
): Promise<
  | { ok: true; audioBuffer: Uint8Array; contentType: string; modelName: string }
  | { ok: false; fallback: string; reason: string }
>;
