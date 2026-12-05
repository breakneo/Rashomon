export interface ComplianceError {
  rule: string;
  message: string;
  matches: string[];
}

export interface ComplianceReport {
  ok: boolean;
  platform: string;
  errors: ComplianceError[];
  warnings: string[];
  stats: {
    charCount: number;
    paragraphCount: number;
    maxParagraphLen: number;
  };
}

export function extractTextFromInput(raw: string, filePath?: string): string;

export function checkCompliance(
  rawText: string,
  options?: { platform?: string }
): ComplianceReport;
