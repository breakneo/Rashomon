import type { DynamicAssetPool } from './assetPoolCore.mjs';

export function loadServerAssetPool(casesDir?: string): DynamicAssetPool;
export function parseCaseAssetsFromSource(source: string, fallbackId?: string): Record<string, unknown>;
export function getPublicAssetSize(relPath: string): number;
