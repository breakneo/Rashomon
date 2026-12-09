export interface ClashNpcRef {
  id: string;
  name: string;
  title?: string;
}

export interface UnauthorizedNpcMentionContext {
  speakerNpcId?: string;
  speaker?: { id?: string; name?: string; title?: string };
  selectedNpcIds?: string[];
  accuseNpcId?: string;
  accuseName?: string;
  caseNpcs?: ClashNpcRef[];
  coreFacts?: string;
  mustSay?: string;
  newText?: string;
  fallbackDialogue?: string;
  cardA?: { label?: string; text?: string; npcId?: string };
  cardB?: { label?: string; text?: string; npcId?: string };
  allowedTexts?: string[];
}

export interface UnauthorizedNpcMentionHit {
  npcId: string;
  npcName: string;
  token: string;
}

export function extractNpcMentionTokens(npc: ClashNpcRef, caseNpcs?: ClashNpcRef[]): string[];
export function findUnauthorizedNpcMention(
  dialogue: string,
  context?: UnauthorizedNpcMentionContext
): UnauthorizedNpcMentionHit | null;
export function hasUnauthorizedNpcMention(
  dialogue: string,
  context?: UnauthorizedNpcMentionContext
): boolean;
export function buildMessages(body: Record<string, unknown>): { role: string; content: string }[];
export function generateClash(
  body: Record<string, unknown>,
  env: Record<string, unknown>,
  fetchImpl?: typeof fetch
): Promise<{
  ok: boolean;
  reason?: string;
  modelName?: string;
  dialogue?: string;
  proposedAction?: string;
  fallbackUsed?: boolean;
  fallbackReason?: string;
}>;
