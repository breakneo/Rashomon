/**
 * Node 服务端动态素材池自动发现器（零硬编码死列表）
 * 当 POST /api/generate-case 未收到前端传来的 assetPool 时，实时扫描 src/cases/*.ts 自动提取全部卷宗素材；
 * 只要后续在 src/cases/ 中新增卷宗文件，服务端即可自动发现其人物四表情立绘、时辰、物证、结局与配乐。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAssetPoolFromCases } from './assetPoolCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CASES_DIR = path.resolve(__dirname, '../src/cases');

function extractBlock(text, anchorRe) {
  const m = anchorRe.exec(text);
  if (!m) return '';
  const start = m.index + m[0].length - 1;
  const openChar = text[start];
  const closeChar = openChar === '[' ? ']' : '}';
  let depth = 0;
  let inStr = null;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = ch;
    } else if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return '';
}

function matchStr(text, field) {
  const m = new RegExp(`\\b${field}\\s*:\\s*['"\`]([^'"\`\\n]+)['"\`]`).exec(text);
  return m ? m[1] : '';
}

function parseObjectItems(block) {
  const items = [];
  if (!block) return items;
  let depth = 0;
  let start = -1;
  let inStr = null;
  let escaped = false;
  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = ch;
    } else if (ch === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        items.push(block.slice(start, i + 1));
        start = -1;
      }
    }
  }
  return items;
}

/** 从单个卷宗 TS 源文件轻量解析出 buildAssetPoolFromCases 所需的字段 */
export function parseCaseAssetsFromSource(source, fallbackId = 'unknown') {
  const id = matchStr(source, 'id') || fallbackId;
  const title = matchStr(source, 'title') || id;
  const eraLine = matchStr(source, 'eraLine');
  const backdropKey = matchStr(source, 'backdropKey');
  const bgmTheme = matchStr(source, 'bgmTheme');

  const npcsBlock = extractBlock(source, /\bnpcs\s*:\s*\[/);
  const npcs = parseObjectItems(npcsBlock)
    .map((obj) => ({
      name: matchStr(obj, 'name'),
      title: matchStr(obj, 'title'),
      shortDesc: matchStr(obj, 'shortDesc'),
      portraitKey: matchStr(obj, 'portraitKey'),
    }))
    .filter((x) => x.portraitKey);

  const relBlock = extractBlock(source, /\brelatedFigures\s*:\s*\[/);
  const relatedFigures = parseObjectItems(relBlock)
    .map((obj) => ({
      name: matchStr(obj, 'name'),
      title: matchStr(obj, 'title'),
      relationTag: matchStr(obj, 'relationTag'),
      portraitKey: matchStr(obj, 'portraitKey'),
    }))
    .filter((x) => x.portraitKey);

  const slotsBlock = extractBlock(source, /\btimeSlots\s*:\s*\[/);
  const timeSlots = parseObjectItems(slotsBlock)
    .map((obj) => ({
      label: matchStr(obj, 'label'),
      caption: matchStr(obj, 'caption'),
      artKey: matchStr(obj, 'artKey'),
    }))
    .filter((x) => x.artKey);

  const openBlock = extractBlock(source, /\bopeningShots\s*:\s*\[/);
  const openingShots = parseObjectItems(openBlock)
    .map((obj) => ({
      artKey: matchStr(obj, 'artKey'),
      caption: matchStr(obj, 'caption'),
    }))
    .filter((x) => x.artKey);

  const evBlock = extractBlock(source, /\bevidences\s*:\s*\[/);
  const evidences = parseObjectItems(evBlock)
    .map((obj) => ({
      title: matchStr(obj, 'title'),
      shortLabel: matchStr(obj, 'shortLabel'),
      artKey: matchStr(obj, 'artKey'),
    }))
    .filter((x) => x.artKey);

  const endBlock = extractBlock(source, /\bendings\s*:\s*\{/);
  const endings = {};
  for (const key of ['truth', 'curved', 'scapegoat', 'sealed', 'partial']) {
    const sub = extractBlock(endBlock, new RegExp(`\\b${key}\\s*:\\s*\\{`));
    if (sub) {
      const artKey = matchStr(sub, 'artKey');
      if (artKey) {
        endings[key] = {
          artKey,
          grade: matchStr(sub, 'grade'),
          title: matchStr(sub, 'title'),
        };
      }
    }
  }

  return {
    id,
    title,
    eraLine,
    backdropKey,
    bgmTheme,
    npcs,
    relatedFigures,
    timeSlots,
    openingShots,
    evidences,
    endings,
  };
}

/** 扫描指定目录（默认 src/cases）全部卷宗文件，实时构建动态素材池 */
export function loadServerAssetPool(casesDir = DEFAULT_CASES_DIR) {
  if (!fs.existsSync(casesDir)) {
    return buildAssetPoolFromCases([]);
  }
  const files = fs
    .readdirSync(casesDir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.ts') && d.name !== 'index.ts')
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const parsedCases = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(casesDir, f.name), 'utf8');
    if (!/\bCaseDefinition\b/.test(src)) continue;
    parsedCases.push(parseCaseAssetsFromSource(src, f.name.replace(/\.ts$/, '')));
  }
  return buildAssetPoolFromCases(parsedCases);
}

/** 读取 public 目录下静态媒体文件字节大小（不存在返回 -1，供单测核验美术/音频落盘） */
export function getPublicAssetSize(relPath) {
  const pubRoot = path.resolve(__dirname, '../public');
  const full = path.resolve(pubRoot, relPath);
  if (!full.startsWith(pubRoot) || !fs.existsSync(full)) return -1;
  return fs.statSync(full).size;
}
