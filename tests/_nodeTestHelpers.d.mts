export function makeTempDir(prefix?: string): string;
export function removeDir(dir: string | undefined): void;
export function writeFileUtf8(filePath: string, content: string): void;
export function writeBinaryBytes(filePath: string, bytes: number[]): void;
export function readRepoFile(relPath: string): string;
export function joinPath(...parts: string[]): string;
export function runNodeScript(
  relScriptPath: string,
  args?: string[]
): { status: number; stdout: string; stderr: string };
export function httpRequest(
  port: number,
  method: string,
  reqPath: string,
  opts?: { headers?: Record<string, string>; body?: string }
): Promise<{
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}>;
