export const KOKORO_SPEAKERS: Record<string, { sid: number; voice: string; speed: number }>;
export function formatClassicalForTts(raw: string): string;
export function isLocalTtsAvailable(): boolean;
export function warmupLocalTts(): Promise<void>;
export function synthesizeLocalSpeech(input: {
  text: string;
  npcId?: string;
  mood?: string;
}): Promise<{ ok: true; audioBuffer: Buffer; contentType: string; modelName: string } | { ok: false; reason: string }>;
