export interface AppServerLike {
  listen(port: number, host: string, cb: () => void): void;
  address(): { port: number; address: string; family: string } | string | null;
  close(cb: () => void): void;
}

export function resolveMetricsCorsOrigin(originHeader?: string | string[]): string | null;

export function createAppServer(options?: {
  distDir?: string;
  env?: Record<string, string | undefined>;
  metricsStore?: unknown;
}): AppServerLike;
