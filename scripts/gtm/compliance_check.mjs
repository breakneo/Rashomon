#!/usr/bin/env node
/**
 * 《罗生门》零预算宣发发布前 4 项合规与防封自动门禁脚本
 *
 * 用法：
 *   node scripts/gtm/compliance_check.mjs --file caption.md --platform xhs
 *   node scripts/gtm/compliance_check.mjs --text "..." --platform bili --json
 *
 * 四项强制门禁：
 *   1) 《广告法》绝对化禁用词检查（“最”、“第一”、“全网唯一”等）
 *   2) 小红书严禁导流词 / 外链 / 二维码 / 微信号谐音变体（--platform xhs 严检）
 *   3) 显式 AI 辅助生成合规标识（《人工智能生成合成内容标识办法》）
 *   4) 扫读密度与基础格式检查（段落节奏、字数区间、防乱码/占位符）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AD_LAW_PHRASE_PATTERNS = [
  /全网唯一/g,
  /独一无二/g,
  /史无前例/g,
  /绝无仅有/g,
  /国家级/g,
  /世界级/g,
  /世界第一/g,
  /全国第一/g,
  /全网第一/g,
  /行业第一/g,
  /第一名/g,
  /第一款/g,
  /史上最/g,
  /全网最/g,
  /最好玩/g,
  /最好/g,
  /最佳/g,
  /最强/g,
  /最火/g,
  /最全/g,
  /最牛/g,
  /最绝/g,
  /顶级/g,
  /极致/g,
  /100%/g,
  /百分之百/g,
  /绝对/g,
  /零差评/g,
  /天花板/g,
  /必爆/g,
  /稳赢/g,
];

// 捕获未落入中性叙事搭配的裸「最」与广告向「第一」
const AD_LAW_BARE_ZUI_RE = /最(?!后|终|初|近|少|多)/g;
const AD_LAW_BARE_FIRST_RE = /第一(?!次|回|卷|步|眼|个|夜|条|关|视角|人称|时间|组|句|张|幕|批|份)/g;

const XHS_URL_OR_DOMAIN_PATTERNS = [
  /https?:\/\/\S+/gi,
  /www\.[a-z0-9-]+(?:\.[a-z]{2,})+/gi,
  /(?:[a-z0-9-]+\.)+(?:com|cn|net|org|io|show|me|top|xyz|app|gg|tv)\b/gi,
];

const XHS_REDIRECT_PATTERNS = [
  /二维码/g,
  /扫码/g,
  /扫一扫/g,
  /戳链接/g,
  /点链接/g,
  /点击链接/g,
  /主页链接/g,
  /简介链接/g,
  /置顶链接/g,
  /外链/g,
  /下载链接/g,
  /链接在评论区/g,
  /评论区自取/g,
  /私信发你/g,
  /私信领/g,
  /私信我/g,
  /扣\s*1\s*(?:发|领|拿)/g,
  /滴滴我/g,
  /进群/g,
  /拉群/g,
  /粉丝群/g,
];

const XHS_CONTACT_HOMOPHONE_PATTERNS = [
  /微信/g,
  /加微/g,
  /威信/g,
  /微芯/g,
  /绿泡泡/g,
  /小绿/g,
  /企鹅号/g,
  /扣扣/g,
  /公众号/g,
  /小程序/g,
  /(?:加|\+)\s*[vV](?:[xX])?\b/g,
  /\b(?:vx|wx|wechat|qq)\b/gi,
  /加\s*[qQ]/g,
];

const AI_DISCLOSURE_PATTERNS = [
  /AI\s*辅助/i,
  /AI\s*生成/i,
  /AI\s*制作/i,
  /AI\s*参与/i,
  /AI\s*配音/i,
  /含\s*AI/i,
  /人工智能生成/,
  /人工智能合成/,
  /合成内容/,
];

const BROKEN_FORMAT_PATTERNS = [
  /\uFFFD/g,
  /\{\{[^}]+\}\}/g,
  /\b(?:TODO|FIXME)\b/g,
];

function collectMatches(text, patterns) {
  const found = new Set();
  for (const re of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      found.add(m[0]);
      if (!re.global) break;
    }
  }
  return [...found];
}

/**
 * 支持纯文本/Markdown 或 JSON 文件（递归提取所有字符串字段）
 */
export function extractTextFromInput(raw, filePath = '') {
  const isJson = filePath.toLowerCase().endsWith('.json') || /^\s*[\[{]/.test(raw);
  if (isJson) {
    try {
      const parsed = JSON.parse(raw);
      const chunks = [];
      const walk = (node) => {
        if (typeof node === 'string') {
          if (node.trim()) chunks.push(node.trim());
        } else if (Array.isArray(node)) {
          for (const item of node) walk(item);
        } else if (node && typeof node === 'object') {
          for (const val of Object.values(node)) walk(val);
        }
      };
      walk(parsed);
      if (chunks.length > 0) return chunks.join('\n\n');
    } catch {
      // 非合法 JSON 时按纯文本处理
    }
  }
  return String(raw || '');
}

/**
 * 执行 4 项发布前合规门禁检查
 */
export function checkCompliance(rawText, options = {}) {
  const platform = String(options.platform || 'general').trim().toLowerCase();
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const errors = [];
  const warnings = [];

  if (!text) {
    return {
      ok: false,
      platform,
      errors: [{ rule: 'format_empty', message: '待检文案为空', matches: [] }],
      warnings,
      stats: { charCount: 0, paragraphCount: 0, maxParagraphLen: 0 },
    };
  }

  // 1) 《广告法》绝对化禁用词
  const adMatches = new Set([
    ...collectMatches(text, AD_LAW_PHRASE_PATTERNS),
    ...collectMatches(text, [AD_LAW_BARE_ZUI_RE, AD_LAW_BARE_FIRST_RE]),
  ]);
  if (adMatches.size > 0) {
    errors.push({
      rule: 'ad_law_absolute_words',
      message: `命中《广告法》绝对化禁用词：${[...adMatches].join('、')}`,
      matches: [...adMatches],
    });
  }

  // 2) 小红书严禁导流词 / 外链 / 二维码 / 微信号谐音变体
  if (platform === 'xhs') {
    const urlMatches = collectMatches(text, XHS_URL_OR_DOMAIN_PATTERNS);
    const redirectMatches = collectMatches(text, XHS_REDIRECT_PATTERNS);
    const contactMatches = collectMatches(text, XHS_CONTACT_HOMOPHONE_PATTERNS);
    const allXhs = [...new Set([...urlMatches, ...redirectMatches, ...contactMatches])];
    if (allXhs.length > 0) {
      errors.push({
        rule: 'xhs_anti_redirect',
        message: `小红书严禁导流/外链/二维码/社交账号变体：${allXhs.join('、')}`,
        matches: allXhs,
      });
    }
  }

  // 3) 显式 AI 辅助生成合规标识（《人工智能生成合成内容标识办法》）
  const hasAiDisclosure = AI_DISCLOSURE_PATTERNS.some((re) => re.test(text));
  if (!hasAiDisclosure) {
    errors.push({
      rule: 'ai_disclosure_required',
      message: '缺少显式 AI 辅助生成合规提示（需包含“AI 辅助”/“AI 生成”/“人工智能生成”等明确标识）',
      matches: [],
    });
  }

  // 4) 扫读密度与基础格式检查
  const brokenMatches = collectMatches(text, BROKEN_FORMAT_PATTERNS);
  if (brokenMatches.length > 0) {
    errors.push({
      rule: 'format_broken_tokens',
      message: `存在乱码或未替换占位符：${brokenMatches.join('、')}`,
      matches: brokenMatches,
    });
  }

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^---+$/.test(l));
  const charCount = text.replace(/\s+/g, '').length;
  const maxParagraphLen = lines.reduce((max, l) => Math.max(max, l.length), 0);
  const maxAllowedChars = platform === 'xhs' ? 1200 : 3000;
  const maxLineLen = platform === 'xhs' ? 120 : 180;

  if (charCount < 30) {
    errors.push({
      rule: 'format_too_short',
      message: `正文有效字数过短（${charCount} 字，至少 30 字）`,
      matches: [String(charCount)],
    });
  }
  if (charCount > maxAllowedChars) {
    errors.push({
      rule: 'format_too_long',
      message: `正文有效字数超出 ${platform} 平台上限（${charCount} > ${maxAllowedChars} 字）`,
      matches: [String(charCount)],
    });
  }
  if (lines.length < 3) {
    errors.push({
      rule: 'format_scan_density',
      message: `分段过少（仅 ${lines.length} 段，移动端扫读至少需要 3 段换行留白）`,
      matches: [String(lines.length)],
    });
  }
  if (maxParagraphLen > maxLineLen) {
    errors.push({
      rule: 'format_paragraph_wall',
      message: `存在超长单段（${maxParagraphLen} 字 > ${maxLineLen} 字上限），请拆分为短句便于扫读`,
      matches: [String(maxParagraphLen)],
    });
  }

  return {
    ok: errors.length === 0,
    platform,
    errors,
    warnings,
    stats: {
      charCount,
      paragraphCount: lines.length,
      maxParagraphLen,
    },
  };
}

function parseCliArgs(argv) {
  const args = { file: '', text: '', platform: 'general', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === '--file' || tok === '-f') args.file = argv[++i] || '';
    else if (tok === '--text' || tok === '-t') args.text = argv[++i] || '';
    else if (tok === '--platform' || tok === '-p') args.platform = argv[++i] || 'general';
    else if (tok === '--json') args.json = true;
    else if (!tok.startsWith('-') && !args.file) args.file = tok;
  }
  return args;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseCliArgs(process.argv.slice(2));
  let inputText = args.text;
  if (args.file) {
    if (!fs.existsSync(args.file)) {
      console.error(`[compliance_check] 文件不存在: ${args.file}`);
      process.exit(1);
    }
    const raw = fs.readFileSync(args.file, 'utf8');
    inputText = extractTextFromInput(raw, args.file);
  }
  if (!inputText) {
    console.error('用法: node scripts/gtm/compliance_check.mjs --file <path> --platform xhs|bili|general [--json]');
    process.exit(1);
  }

  const report = checkCompliance(inputText, { platform: args.platform });
  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.ok) {
    console.log(
      `[compliance_check] PASS (${report.platform}) · ${report.stats.charCount} 字 / ${report.stats.paragraphCount} 段 / 最长段 ${report.stats.maxParagraphLen} 字`
    );
  } else {
    console.error(`[compliance_check] FAIL (${report.platform}) · 共命中 ${report.errors.length} 项红线：`);
    for (const err of report.errors) {
      console.error(`  - [${err.rule}] ${err.message}`);
    }
  }
  process.exit(report.ok ? 0 : 1);
}
