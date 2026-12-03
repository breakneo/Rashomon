export interface GenreEraOption {
  id: string;
  label: string;
  hint: string;
}

export interface GenrePresetIdea {
  id: string;
  label: string;
  eraId: string;
  prompt: string;
}

export interface GenreConfig {
  id: string;
  name: string;
  badge: string;
  tagline: string;
  placeholder: string;
  eraOptions: GenreEraOption[];
  presetIdeas: GenrePresetIdea[];
  systemConstraints: string[];
  rejectMessage: string;
  blockedPatterns: RegExp[];
}

export const DEFAULT_GENRE_ID: string;
export const ANCIENT_CHINA_GENRE: GenreConfig;
export const GENRE_REGISTRY: Record<string, GenreConfig>;

export function getGenreConfig(genreId?: string): GenreConfig;
export function checkPromptGenreCompliance(
  prompt: string,
  genreConfig?: GenreConfig
): { ok: boolean; reason?: string };
export function checkDuplicateCasePrompt(
  prompt: string,
  existingCustomTitles?: string[]
): { ok: boolean; duplicateTitle?: string; reason?: string };
