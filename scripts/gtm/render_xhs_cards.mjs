#!/usr/bin/env node
/**
 * 《罗生门》v2.0 小红书 3:4（1080×1440）A/B 双封面 + 推演卡 + 无码纯净印章尾卡 + 合规文案生成器
 *
 * 用法：
 *   node scripts/gtm/render_xhs_cards.mjs --case zhuying-fusheng [--out <dir>]
 *
 * 产出（共 7 张 PNG + caption.md）：
 *   - 01_cover_a_painting.png      A 版：写实古画主封面
 *   - 01_cover_b_ink_chronicle.png B 版：浓墨涂黑真凶名毛笔卷宗封面
 *   - 02_witness_1.png             证人一证言与物证初现矛盾
 *   - 03_witness_2.png             证人二证言与当堂反咬
 *   - 04_witness_3.png             证人三证言与关键铁证
 *   - 05_dilemma.png               四大疑点抉择拷问
 *   - 06_ending_hook.png           无码纯净印章版尾卡（零二维码、零外链，100% 过小红书合规门禁）
 *   - caption.md                   合规小红书笔记文案（自动跑 compliance_check.mjs --platform xhs 过检）
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadCaseDefinition,
  loadChronicleProfile,
  normalizeCaseKey,
  resolveArtFile,
  resolvePortraitFile,
  resolvePythonWithPil,
} from './case_loader.mjs';
import { checkCompliance } from './compliance_check.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PIL_RENDERER = path.join(__dirname, '_pil_renderer.py');

function parseArgs(argv) {
  const args = { caseId: 'zhuying-fusheng', outDir: '' };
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

/** 净化可能误触《广告法》的史料原句用字（仅用于营销笔记文案，不改游戏源码） */
function sanitizeCopySentence(str) {
  return cleanQuote(str)
    .replace(/最(?![后终初近少多])/g, '颇')
    .replace(/第一(?![次回卷步眼个夜条关视角人称时间组句张幕批份])/g, '首')
    .replace(/绝对/g, '断然')
    .replace(/100%/g, '全数');
}

/**
 * 黄金 5 卷 Cover B 专属零剧透悬念卷宗（仅保留开案疑云与三方矛盾，核心真凶/手法/反转整段浓墨涂黑）
 * 严禁在明文中出现真凶姓名、作案手法或结局定论词！
 */
export const COVER_B_SUSPENSE_CLAUSES = {
  'zhuying-fusheng': [
    { clause: '开宝九年癸丑雪夜，万岁殿烛影摇曳，终致内殿惊变实因秘语起隙。', redact: '内殿惊变实因秘语起隙' },
    { clause: '殿前玉斧忽现裂痕，三方所言时辰抵牾，皆因有人擅移旧证。', redact: '有人擅移旧证' },
    { clause: '东华门夜禁簿与近侍口供相悖，当夜悄然出入者竟乃此人。', redact: '悄然出入者竟乃此人' },
    { clause: '金匮遗诏众说纷纭，案卷最末竟录惊世隐情，真伪待勘。', redact: '惊世隐情' },
  ],
  yangnaiwu: [
    { clause: '同治十二年冬余杭葛氏暴毙，初验与覆检大相径庭，实系另有隐情。', redact: '另有隐情' },
    { clause: '药铺购砒旧簿字迹存疑，当堂对质方知背后牵涉官衙密议。', redact: '官衙密议' },
    { clause: '严刑画押供状漏洞百出，原告与县衙急欲遮掩堂上破绽。', redact: '堂上破绽' },
    { clause: '京控开棺重验将揭全案，真正致死缘由与主使者乃此中关键。', redact: '此中关键' },
  ],
  gaopingling: [
    { clause: '正始十年正月高平陵祭扫之际，洛阳城门忽闭，变起仓促实因早有暗算。', redact: '早有暗算' },
    { clause: '武库兵符与司马府密信彼此矛盾，城中早已有人暗调甲兵。', redact: '暗调甲兵' },
    { clause: '洛水指河为誓究竟可信几分？使者回营却刻意隐去关键密约。', redact: '关键密约' },
    { clause: '大司农急驰出城劝谏未果，幕后递出致命把柄者竟是帐中之人。', redact: '帐中之人' },
  ],
  cima: [
    { clause: '同治九年秋江宁总督校场遇刺，凶手就擒却只招半语，实情暗藏内幕。', redact: '暗藏内幕' },
    { clause: '厘金局旧账与三千两汇票去向成谜，账下究竟掩盖何人交易？', redact: '何人交易' },
    { clause: '亲兵护卫与幕僚供词处处相悖，案发午时前曾有人私下撤防。', redact: '私下撤防' },
    { clause: '朝野盛传江湖义愤，翻开密档方见真正幕后主使竟乃高位之人。', redact: '高位之人' },
  ],
  'ganlu-zhibian': [
    { clause: '大和九年冬左金吾卫忽报天降甘露，殿外石榴树下竟藏惊天设局。', redact: '惊天设局' },
    { clause: '宣政殿帘幕后一声惊变，三方将相与中官互指对方先动杀机。', redact: '先动杀机' },
    { clause: '早朝唱和之时暗号已乱，究竟何人临阵倒戈，致满朝喋血？', redact: '临阵倒戈' },
    { clause: '政事堂旧档墨迹未干，案末被浓墨抹去之名正是此案枢纽。', redact: '此案枢纽' },
  ],
};

function buildRedactedClausesForCoverB(caseDef) {
  const key = normalizeCaseKey(caseDef.id);
  if (COVER_B_SUSPENSE_CLAUSES[key]) {
    return COVER_B_SUSPENSE_CLAUSES[key];
  }
  // 通用零剧透兜底：仅以疑点提问构造悬念句，不暴露 truthVer 真相结论
  const items = [];
  for (const f of (caseDef.facts || []).slice(0, 4)) {
    const q = cleanQuote(f.question || '').replace(/[？?]+$/, '');
    const clause = `${q}，三方供词抵牾，秘档所载实情乃此中隐秘。`;
    items.push({ clause, redact: '此中隐秘' });
  }
  return items;
}

function buildCardsSpec(caseDef, outDir) {
  const npcs = caseDef.npcs || [];
  const slips = caseDef.slips || [];
  const evidences = caseDef.evidences || [];
  const contradictions = caseDef.contradictions || [];
  const shots = caseDef.openingShots || [];
  const chronicleProfile = loadChronicleProfile(caseDef.id);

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
      clashTag: idx === 1 ? '戳穿·当堂改口' : '物证拍案 · 矛盾戳穿',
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
  const redactedClauses = buildRedactedClausesForCoverB(caseDef);

  const cards = [
    {
      kind: 'cover',
      pageLabel: '01A / 06',
      bgArt: coverArt,
      badge: caseDef.eraLine || caseDef.eraSetting || '真实史料改编',
      seal: '秘档\n悬案',
      hookTag: `32卷全满贯 · 1,719条满编配音`,
      title: `《${caseDef.title}》`,
      headline: shots[1]?.caption || caseDef.mission,
      subline: '三名亲历者各执一词，十支烛火内挑出供词漏洞——纸上未必是真相，落笔方成史载。',
      outPath: path.join(outDir, '01_cover_a_painting.png'),
    },
    {
      kind: 'cover_b_ink',
      pageLabel: '01B / 06',
      docHeader: `${chronicleProfile?.docHeader || '秘阁实录'} · 墨涂秘档`,
      seal: '墨涂\n秘档',
      title: `《${caseDef.title}》`,
      eraCode: chronicleProfile?.eraCode || caseDef.eraLine || caseDef.eraSetting || '',
      redactedClauses,
      hookTag: '浓墨涂黑关键定论 · 你能当堂问出真相吗？',
      headline: `三方口供全对不上，被涂黑的真相究竟是什么？`,
      subline: '32卷全门类满贯 · 1,719条满编配音 · 结案可导出朝代楷书定稿长图',
      outPath: path.join(outDir, '01_cover_b_ink_chronicle.png'),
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
      body: '32卷全门类满贯、1,719条满编分角色配音。直笔存真还是曲笔留白，落笔即可导出楷书墨涂防剧透古籍定稿长图。',
      ctaHeadline: '如果换你执笔，这一夜怎么写？',
      ctaSubline: '评论区聊聊你的推断，想亲自开勘的朋友可站内搜索「羅生門 历史公案推理」翻阅全 32 卷。',
      pureSealText: '实录院勘印',
      pureSealFooter: '羅生門 · 实录院勘印',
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
    `# ${sanitizeCopySentence(caseDef.eraSetting || caseDef.eraLine || '历史')}奇案｜《${caseDef.title}》三方口供全对不上，你先戳穿谁？`,
    '',
    `正史只留寥寥一笔，三名当夜亲历者却各有说辞。`,
    '',
    `今晚你化身「${sanitizeCopySentence(caseDef.playerRole)}」，案头只有十支烛火，烛尽之前要替${sanitizeCopySentence(caseDef.caseBookTitle || '史册')}亲手落笔定稿：`,
    '',
    `📌 三方证人各执一词`,
    ...npcs.map((n) => `· ${n.name}（${sanitizeCopySentence(n.title)}）：${sanitizeCopySentence(n.shortDesc)}`),
    '',
    `🔎 沉默物证暗藏破绽`,
    ...(firstEv ? [`· ${firstEv.title}：${sanitizeCopySentence(firstEv.shortLabel)}`] : []),
    ...(secondEv ? [`· ${secondEv.title}：${sanitizeCopySentence(secondEv.shortLabel)}`] : []),
    '',
    `🕯️ 留给史官的四个拷问`,
    ...facts.map((f, i) => `${i + 1}. ${sanitizeCopySentence(f.question)}`),
    '',
    `全作现已更新至 32 卷全满贯、1,719 条满编分角色配音，结案可生成楷书墨涂防剧透古籍长图。`,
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
  const dirKey = normalizeCaseKey(caseId);
  const targetDir = outDir || path.join(__dirname, 'samples', dirKey, 'xhs');
  fs.mkdirSync(targetDir, { recursive: true });

  const spec = buildCardsSpec(caseDef, targetDir);
  const tmpSpecPath = path.join(os.tmpdir(), `rashomon_xhs_spec_${Date.now()}.json`);
  fs.writeFileSync(tmpSpecPath, JSON.stringify(spec, null, 2), 'utf8');

  try {
    const pyBin = resolvePythonWithPil();
    execFileSync(pyBin, [PIL_RENDERER, 'xhs-cards', tmpSpecPath], { stdio: 'inherit' });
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
  console.log(`[render_xhs_cards] 生成完成：${res.cards.length} 张 1080×1440 PNG（含 A/B 双封面 + 无码纯净印章尾卡）+ caption.md`);
  console.log(`[render_xhs_cards] 合规自检 PASS (xhs) · ${res.compliance.stats.charCount} 字`);
  for (const p of res.cards) console.log(`  - ${p}`);
  console.log(`  - ${res.captionPath}`);
}
