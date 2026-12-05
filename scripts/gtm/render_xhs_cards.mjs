#!/usr/bin/env node
/**
 * 《罗生门》小红书 3:4（1080×1440）6 图悬疑推演卡 + 合规笔记文案生成器
 *
 * 用法：
 *   node scripts/gtm/render_xhs_cards.mjs --case zhuying_fusheng [--out <dir>]
 *
 * 产出：
 *   - 01_cover.png           强钩子封面
 *   - 02_witness_1.png       证人一证言与物证初现矛盾
 *   - 03_witness_2.png       证人二证言与当堂反咬
 *   - 04_witness_3.png       证人三证言与关键铁证
 *   - 05_dilemma.png         四大疑点抉择拷问
 *   - 06_ending_hook.png     史料留白悬念 + 站内搜名引导（零外链/零二维码）
 *   - caption.md             合规小红书笔记文案（自动跑 compliance_check.mjs --platform xhs 过检）
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadCaseDefinition,
  normalizeCaseKey,
  resolveArtFile,
  resolvePortraitFile,
} from './case_loader.mjs';
import { checkCompliance } from './compliance_check.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PIL_RENDERER = path.join(__dirname, '_pil_renderer.py');

function parseArgs(argv) {
  const args = { caseId: 'zhuying_fusheng', outDir: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === '--case' || tok === '-c') args.caseId = argv[++i] || '';
    else if (tok === '--out' || tok === '-o') args.outDir = argv[++i] || '';
  }
  return args;
}

function cleanQuote(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function buildCardsSpec(caseDef, outDir) {
  const npcs = caseDef.npcs || [];
  const slips = caseDef.slips || [];
  const evidences = caseDef.evidences || [];
  const contradictions = caseDef.contradictions || [];
  const shots = caseDef.openingShots || [];

  const coverArt =
    resolveArtFile(shots[0]?.artKey) ||
    resolveArtFile('cover_mobile') ||
    resolveArtFile(caseDef.backdropKey);
  const scene2Art = resolveArtFile(shots[1]?.artKey) || coverArt;
  const scene3Art = resolveArtFile(shots[2]?.artKey) || scene2Art;
  const endArt = resolveArtFile(caseDef.endings?.sealed?.artKey) || scene3Art;

  const findRuleForNpc = (npcId, preferredIndex = 0) => {
    const list = contradictions.filter((c) => c.speakerNpcId === npcId);
    return list[preferredIndex] || list[0] || contradictions[0];
  };

  const findSlipById = (id) => slips.find((s) => s.id === id);
  const findEvById = (id) => evidences.find((e) => e.id === id);

  const witnessCards = npcs.slice(0, 3).map((npc, idx) => {
    const rule = findRuleForNpc(npc.id, 0);
    const slip =
      (rule && findSlipById(rule.revisedSlipId)) ||
      slips.find((s) => s.npcId === npc.id && !s.locked) ||
      slips[0];
    const slot = caseDef.timeSlots?.[slip?.timeIndex ?? 0];
    const otherPairId = rule?.pair?.find((p) => p !== slip?.id) || '';
    const pairedEv = findEvById(otherPairId) || evidences[idx] || evidences[0];
    const pairedSlip = findSlipById(otherPairId);

    const clashTitle = pairedEv
      ? `物证对照 · ${pairedEv.title}`
      : pairedSlip
        ? `证言冲突 · ${pairedSlip.summary}`
        : '供词自相矛盾';
    const clashBody = pairedEv
      ? `${pairedEv.detail}\n—— ${rule?.note || '拍案对质后，对方被迫当场改口。'}`
      : `${rule?.newText || pairedSlip?.originalText || ''}`;

    const mood = idx === 0 ? 'sweating' : idx === 1 ? 'broken' : 'guarded';
    return {
      kind: 'witness',
      pageLabel: `0${idx + 2} / 06`,
      bgArt: resolveArtFile(slot?.artKey) || scene2Art,
      portraitArt: resolvePortraitFile(npc.portraitKey, mood),
      slotTag: `${slot?.label || '当夜证言'} · 证人${['一', '二', '三'][idx]}`,
      seal: idx === 0 ? '初现\n破绽' : idx === 1 ? '当堂\n反咬' : '铁证\n对质',
      speakerName: npc.name,
      speakerTitle: npc.title,
      speakerDesc: npc.shortDesc,
      quoteLabel: `原话证词 · ${slip?.summary || ''}`,
      quoteText: cleanQuote(slip?.originalText || ''),
      clashTag: idx === 1 ? '同伙甩锅 · 供词对撞' : '物证拍案 · 矛盾戳穿',
      evidenceArt: pairedEv ? resolveArtFile(pairedEv.artKey) : '',
      clashTitle,
      clashBody: cleanQuote(clashBody),
      outPath: path.join(outDir, `0${idx + 2}_witness_${idx + 1}.png`),
    };
  });

  const factItems = (caseDef.facts || []).slice(0, 4).map((f) => {
    const histNote = f.history?.find((h) => h.note && h.note !== '未载');
    return {
      question: f.question,
      note: histNote ? `${histNote.book}：${histNote.note}` : '正史与诸家笔记各执一词，待你当堂勘破。',
    };
  });

  const primaryHistory = caseDef.historicalRecords?.[0];
  const cards = [
    {
      kind: 'cover',
      pageLabel: '01 / 06',
      bgArt: coverArt,
      badge: caseDef.eraLine || caseDef.eraSetting || '真实史料改编',
      seal: '秘档\n悬案',
      hookTag: `古风历史公案推理 · ${caseDef.playerRole}`,
      title: `《${caseDef.title}》`,
      headline: shots[1]?.caption || caseDef.mission,
      subline: '三名亲历者各执一词，十支烛火内挑出供词漏洞——纸上未必是真相，落笔方成史载。',
      outPath: path.join(outDir, '01_cover.png'),
    },
    ...witnessCards,
    {
      kind: 'dilemma',
      pageLabel: '05 / 06',
      bgArt: scene2Art,
      badge: '四大疑点 · 当堂拷问',
      seal: '十烛\n定案',
      headline: `今夜只有 ${caseDef.candles || 10} 支烛火`,
      subline: `你化身${caseDef.playerRole}，面对三方证词与三件沉默物证，你会先拍案戳穿哪一句？`,
      questions: factItems,
      footerHook: '评论区先盲猜：三个人里，谁在替幕后之人兜底？',
      outPath: path.join(outDir, '05_dilemma.png'),
    },
    {
      kind: 'ending',
      pageLabel: '06 / 06',
      bgArt: endArt,
      badge: `${caseDef.caseBookTitle || '史册定稿'} · 罗生门结局`,
      seal: '落笔\n成史',
      historyNote: primaryHistory
        ? `${primaryHistory.bookTitle}：${primaryHistory.excerpt}`
        : '正史只留寥寥数语，诸家笔记却彼此抵牾。',
      headline: '即便查清真相，你真敢照实写进正史吗？',
      body: '直笔存信、曲笔定本、孤臣代过、残卷封存……不同落笔触发截然不同的史册结局，还可生成朝代古籍定稿长图。',
      ctaHeadline: '如果换你执笔，这一夜怎么写？',
      ctaSubline: '欢迎在评论区聊聊你的推断，想亲自勘案的朋友可站内搜索「羅生門 历史公案推理」翻阅全卷。',
      outPath: path.join(outDir, '06_ending_hook.png'),
    },
  ];

  return {
    meta: {
      seriesLabel: `羅生門 · 《${caseDef.title}》推演档案`,
      watermark: '画面/配音含 AI 辅助',
    },
    cards,
  };
}

function buildXhsCaption(caseDef) {
  const npcs = (caseDef.npcs || []).slice(0, 3);
  const firstEv = caseDef.evidences?.[0];
  const secondEv = caseDef.evidences?.[1];
  const facts = (caseDef.facts || []).slice(0, 4);

  return [
    `# ${caseDef.eraSetting}雪夜悬案｜《${caseDef.title}》三方口供全对不上，你先戳穿谁？`,
    '',
    `正史只留寥寥一笔，三名当夜亲历者却各有说辞。`,
    '',
    `今晚你化身「${caseDef.playerRole}」，案头只有十支烛火，烛尽之前要替${caseDef.caseBookTitle || '史册'}亲手落笔定稿：`,
    '',
    `📌 三方证人各执一词`,
    ...npcs.map((n) => `· ${n.name}（${n.title}）：${n.shortDesc}`),
    '',
    `🔎 沉默物证暗藏破绽`,
    ...(firstEv ? [`· ${firstEv.title}：${firstEv.shortLabel}`] : []),
    ...(secondEv ? [`· ${secondEv.title}：${secondEv.shortLabel}`] : []),
    '',
    `🕯️ 留给史官的四个拷问`,
    ...facts.map((f, i) => `${i + 1}. ${f.question}`),
    '',
    `就算把真相问了个水落石出，面对朝堂利害，你会直笔存真，还是曲笔留白？`,
    '',
    `评论区说说你怀疑谁在撒谎👇 喜欢历史公案推理的朋友，站内搜「羅生門 历史公案推理」就能看到更多卷宗档案。`,
    '',
    `#历史推理 #古风悬疑 #${caseDef.title} #罗生门 #文字推理游戏 #独立游戏`,
    '',
    `合规说明：本图文插画、分角色配音与排版素材含 AI 辅助生成，案情推演基于传世史料改编，不代表史学定论。`,
  ].join('\n');
}

export function renderXhsCards({ caseId, outDir }) {
  const caseDef = loadCaseDefinition(caseId);
  const dirKey = normalizeCaseKey(caseId).replace(/-/g, '_');
  const targetDir = outDir || path.join(__dirname, 'samples', dirKey, 'xhs');
  fs.mkdirSync(targetDir, { recursive: true });

  const spec = buildCardsSpec(caseDef, targetDir);
  const tmpSpecPath = path.join(os.tmpdir(), `rashomon_xhs_spec_${Date.now()}.json`);
  fs.writeFileSync(tmpSpecPath, JSON.stringify(spec, null, 2), 'utf8');

  try {
    execFileSync('python3', [PIL_RENDERER, 'xhs-cards', tmpSpecPath], { stdio: 'inherit' });
  } finally {
    if (fs.existsSync(tmpSpecPath)) fs.unlinkSync(tmpSpecPath);
  }

  const caption = buildXhsCaption(caseDef);
  const captionPath = path.join(targetDir, 'caption.md');
  fs.writeFileSync(captionPath, `${caption}\n`, 'utf8');

  const compliance = checkCompliance(caption, { platform: 'xhs' });
  if (!compliance.ok) {
    throw new Error(
      `生成的小红书文案未通过合规门禁：\n${compliance.errors.map((e) => `- [${e.rule}] ${e.message}`).join('\n')}`
    );
  }

  return {
    caseId: caseDef.id,
    outDir: targetDir,
    cards: spec.cards.map((c) => c.outPath),
    captionPath,
    compliance,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  const res = renderXhsCards(args);
  console.log(`[render_xhs_cards] 生成完成：${res.cards.length} 张 1080×1440 PNG + caption.md`);
  console.log(`[render_xhs_cards] 合规自检 PASS (xhs) · ${res.compliance.stats.charCount} 字`);
  for (const p of res.cards) console.log(`  - ${p}`);
  console.log(`  - ${res.captionPath}`);
}
