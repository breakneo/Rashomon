#!/usr/bin/env node
/**
 * 《罗生门》v2.0 9:16（1080×1920）35–55s 有声反转动态漫短视频合成器
 *
 * v2.0 核心升级：
 *   1) 0 秒惊堂木/拍案音效 + 证人暴击原声直接开场（彻底取消慢片头）
 *   2) 中段突出「戳穿·当堂改口」醒目朱红印章与补录破防原声
 *   3) 结尾定格在「最后 2 支烛火」，抛出“直笔存真还是曲笔留白”终极拷问
 *   4) 文案与片尾口径全面更新为「32 卷全满贯 · 1,719 条满编配音」
 *
 * 用法：
 *   node scripts/gtm/render_short_video.mjs --case zhuying-fusheng [--out <dir>]
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  findVoiceAudioForLine,
  loadCaseDefinition,
  loadStaticVoiceMap,
  normalizeCaseKey,
  resolveArtFile,
  resolveCaseBgmFile,
  resolvePortraitFile,
  resolvePythonWithPil,
} from './case_loader.mjs';
import { checkCompliance } from './compliance_check.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PIL_RENDERER = path.join(__dirname, '_pil_renderer.py');
const FFMPEG_BIN = fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
const FFPROBE_BIN = fs.existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe';

function parseArgs(argv) {
  const args = { caseId: 'zhuying-fusheng', outDir: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === '--case' || tok === '-c') args.caseId = argv[++i] || '';
    else if (tok === '--out' || tok === '-o') args.outDir = argv[++i] || '';
  }
  return args;
}

function probeDurationSec(filePath) {
  const out = execFileSync(
    FFPROBE_BIN,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', filePath],
    { encoding: 'utf8' }
  ).trim();
  const sec = Number(out);
  return Number.isFinite(sec) && sec > 0 ? sec : 0;
}

function cleanDialogue(str) {
  return String(str || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeMetaSentence(str) {
  return cleanDialogue(str)
    .replace(/最(?![后终初近少多])/g, '颇')
    .replace(/第一(?![次回卷步眼个夜条关视角人称时间组句张幕批份])/g, '首')
    .replace(/绝对/g, '断然')
    .replace(/100%/g, '全数');
}

/**
 * 使用 ffmpeg 程序化合成清脆厚重的「惊堂木拍案」音效（48kHz stereo WAV，零外部素材依赖）
 */
function synthesizeGavelSfx(outWavPath, strength = 1.0) {
  const gain = Number(Math.max(0.4, Math.min(1.3, strength)).toFixed(2));
  const expr = `${gain}*(0.75*exp(-38*t)*sin(2*PI*165*t)+0.55*exp(-62*t)*sin(2*PI*520*t)+0.42*exp(-95*t)*sin(2*PI*1180*t)+0.35*exp(-120*t)*(random(0)*2-1))`;
  execFileSync(
    FFMPEG_BIN,
    [
      '-y',
      '-v', 'error',
      '-f', 'lavfi',
      '-i', `aevalsrc='${expr}':s=48000:d=0.42`,
      '-af', 'aformat=channel_layouts=stereo,highpass=f=70,lowpass=f=4800,alimiter=limit=0.92',
      '-c:a', 'pcm_s16le',
      outWavPath,
    ],
    { stdio: 'inherit' }
  );
}

function resolveRuleVoice(voiceMaps, caseDefId, rule) {
  if (!rule) return null;
  return (
    findVoiceAudioForLine(voiceMaps, {
      npcId: rule.speakerNpcId,
      text: rule.fallbackDialogue,
      cutsceneKey: `${caseDefId}:rule:${rule.id}`,
    }) ||
    findVoiceAudioForLine(voiceMaps, {
      npcId: rule.speakerNpcId,
      text: rule.newText,
    })
  );
}

export const GAVEL_VOICE_DELAY_SEC = 0.16;
export const VOICE_TAIL_PAD_SEC = 0.5;
export const MIN_VOICE_GUARD_PAD_SEC = 0.35;
const MAX_VIDEO_DURATION_SEC = 75;

/**
 * 硬断言：严禁任何一幕视频时长短于原声时长 + 拍案延迟 + 0.35s 留白，彻底杜绝字中截断
 */
export function assertBeatDurationsSafe(beats) {
  for (const beat of beats || []) {
    const voiceDur = Number(beat?.voiceDuration || 0);
    if (voiceDur <= 0) continue;
    const delaySec = Number(beat?.gavelSfx || 0) > 0 ? GAVEL_VOICE_DELAY_SEC : 0;
    const minRequired = Number((voiceDur + delaySec + MIN_VOICE_GUARD_PAD_SEC).toFixed(2));
    if (!Number.isFinite(beat.duration) || beat.duration < voiceDur + MIN_VOICE_GUARD_PAD_SEC || beat.duration < minRequired) {
      throw new Error(
        `[render_short_video] 严禁截断配音：幕 ${beat.id || '(unknown)'} 时长 ${beat.duration}s 小于所需最小时长 ${minRequired}s（原声 ${voiceDur.toFixed(2)}s + 延迟 ${delaySec.toFixed(2)}s + 0.35s 留白）`
      );
    }
  }
}

export function computeSafeBeatDuration(rawVoiceDur, gavelSfx = 0, fallbackDuration = 6.5) {
  if (rawVoiceDur > 0) {
    const delaySec = Number(gavelSfx || 0) > 0 ? GAVEL_VOICE_DELAY_SEC : 0;
    return Math.max(5.5, Number((rawVoiceDur + delaySec + VOICE_TAIL_PAD_SEC).toFixed(2)));
  }
  return fallbackDuration;
}

function selectDramaticBeats(caseDef, voiceMaps, workDir) {
  const npcsById = Object.fromEntries((caseDef.npcs || []).map((n) => [n.id, n]));
  const slipsById = Object.fromEntries((caseDef.slips || []).map((s) => [s.id, s]));
  const rules = caseDef.contradictions || [];
  const shots = caseDef.openingShots || [];

  const fallbackBg =
    resolveArtFile(shots[0]?.artKey) ||
    resolveArtFile('cover_mobile') ||
    resolveArtFile(caseDef.backdropKey);

  // 为全部规则与未锁定证词探测真实配音时长，优先挑选高冲突且节奏精炼的整句（绝不截断任何一句语音）
  const probedRules = rules.map((rule, idx) => {
    const voiceFile = resolveRuleVoice(voiceMaps, caseDef.id, rule);
    const voiceDur = voiceFile ? probeDurationSec(voiceFile) : 0;
    return {
      rule,
      idx,
      npc: npcsById[rule.speakerNpcId] || caseDef.npcs[0],
      voiceFile,
      voiceDur,
      isCounter: rule.action === 'COUNTER_ACCUSE',
    };
  });

  const probedSlips = (caseDef.slips || [])
    .filter((s) => !s.locked)
    .map((slip, idx) => {
      const voiceFile = findVoiceAudioForLine(voiceMaps, {
        npcId: slip.npcId,
        text: slip.originalText,
      });
      const voiceDur = voiceFile ? probeDurationSec(voiceFile) : 0;
      return {
        slip,
        idx,
        npc: npcsById[slip.npcId] || caseDef.npcs[0],
        voiceFile,
        voiceDur,
      };
    });

  const starterSlipId = caseDef.starterPair?.[0] || rules[0]?.revisedSlipId;
  const starterSlipEntry =
    probedSlips.find((s) => s.slip.id === starterSlipId) ||
    probedSlips[0] ||
    {
      slip: slipsById[starterSlipId] || caseDef.slips[0],
      npc: npcsById[caseDef.slips[0]?.npcId] || caseDef.npcs[0],
      voiceFile: null,
      voiceDur: 0,
    };

  // 默认按原有戏剧顺序挑选 3 条跨角色高冲突规则
  const defaultR1 =
    probedRules.find((r) => r.rule.revisedSlipId === starterSlipEntry.slip?.id && r.isCounter) ||
    probedRules.find((r) => r.isCounter) ||
    probedRules[0];
  const defaultR2 =
    probedRules.find((r) => Array.isArray(r.rule.requiresRules) && r.rule.requiresRules.includes(defaultR1?.rule.id)) ||
    probedRules.find((r) => r.rule.id !== defaultR1?.rule.id && r.rule.speakerNpcId !== defaultR1?.rule.speakerNpcId && r.isCounter) ||
    probedRules.find((r) => r.rule.id !== defaultR1?.rule.id && r.rule.speakerNpcId !== defaultR1?.rule.speakerNpcId) ||
    probedRules[1] ||
    defaultR1;
  const defaultR3 =
    probedRules.find(
      (r) =>
        r.rule.id !== defaultR1?.rule.id &&
        r.rule.id !== defaultR2?.rule.id &&
        r.rule.speakerNpcId !== defaultR1?.rule.speakerNpcId &&
        r.rule.speakerNpcId !== defaultR2?.rule.speakerNpcId
    ) ||
    probedRules.find((r) => r.rule.id !== defaultR1?.rule.id && r.rule.id !== defaultR2?.rule.id) ||
    probedRules[2] ||
    defaultR2;

  const estimate4BeatTotal = (r1, r2, r3, slipEntry) =>
    computeSafeBeatDuration(r1?.voiceDur || 0, 1.0, 7.5) +
    computeSafeBeatDuration(slipEntry?.voiceDur || 0, 0, 7.5) +
    computeSafeBeatDuration(r2?.voiceDur || 0, 0.85, 8.5) +
    computeSafeBeatDuration(r3?.voiceDur || 0, 0.75, 8.5) +
    5.0;

  let chosenR1 = defaultR1;
  let chosenR2 = defaultR2;
  let chosenR3 = defaultR3;
  let chosenSlip = starterSlipEntry;

  // 若默认组合总时长超出 75s，在选词阶段优先挑各角色更精炼的高冲突整句（绝不裁切原声）
  if (estimate4BeatTotal(chosenR1, chosenR2, chosenR3, chosenSlip) > MAX_VIDEO_DURATION_SEC) {
    const npcOrder = (caseDef.npcs || []).map((n) => n.id);
    const bestPerNpc = [];
    for (const npcId of npcOrder) {
      const cands = probedRules
        .filter((r) => r.rule.speakerNpcId === npcId && r.voiceDur > 0)
        .sort((a, b) => {
          // 优先选精炼高冲突整句（COUNTER_ACCUSE 给予 1.5s 权重偏好）
          const sa = a.voiceDur - (a.isCounter ? 1.5 : 0);
          const sb = b.voiceDur - (b.isCounter ? 1.5 : 0);
          return sa - sb;
        });
      if (cands[0]) bestPerNpc.push(cands[0]);
    }
    if (bestPerNpc.length >= 3) {
      chosenR1 = bestPerNpc[0];
      chosenR2 = bestPerNpc[1];
      chosenR3 = bestPerNpc[2];
    }
    const shortestSlip = [...probedSlips]
      .filter((s) => s.voiceDur > 0)
      .sort((a, b) => a.voiceDur - b.voiceDur)[0];
    if (shortestSlip && shortestSlip.voiceDur < chosenSlip.voiceDur) {
      chosenSlip = shortestSlip;
    }
  }

  // Beat 1（冷开场）：优先选有真声且最具破防张力的规则直接拍案炸场
  const hookEntry = chosenR2?.voiceFile ? chosenR2 : chosenR1;
  const midEntry = hookEntry?.rule.id === chosenR2?.rule.id ? chosenR1 : chosenR2;
  const fatalEntry = chosenR3;

  const includeAlibiBeat =
    estimate4BeatTotal(hookEntry, midEntry, fatalEntry, chosenSlip) <= MAX_VIDEO_DURATION_SEC;

  const rawBeats = [
    {
      id: 'beat_01_cold_open',
      mode: 'dialogue',
      gavelSfx: 1.0,
      bgArt: resolveArtFile(shots[0]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(hookEntry?.npc?.portraitKey, 'broken'),
      eraTag: `${caseDef.eraLine || caseDef.eraSetting || ''} · 当堂对质`,
      stamp: '拍案惊堂 · 证人暴击原声',
      bigRedSeal: '拍案\n惊堂',
      speakerLabel: `${hookEntry?.npc?.name || '证人'} · 当堂破防`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(
        hookEntry?.rule.fallbackDialogue || hookEntry?.rule.newText || chosenSlip?.slip?.originalText || ''
      ),
      voiceFile: hookEntry?.voiceFile || chosenSlip?.voiceFile || null,
      voiceDuration: hookEntry?.voiceDur || chosenSlip?.voiceDur || 0,
      motion: 'zoom_in',
      fallbackDuration: 7.5,
    },
    ...(includeAlibiBeat
      ? [
          {
            id: 'beat_02_alibi',
            mode: 'dialogue',
            gavelSfx: 0,
            bgArt:
              resolveArtFile(shots[1]?.artKey) ||
              resolveArtFile(caseDef.timeSlots?.[1]?.artKey) ||
              fallbackBg,
            portraitArt: resolvePortraitFile(chosenSlip?.npc?.portraitKey, 'calm'),
            eraTag: `${caseDef.timeSlots?.[chosenSlip?.slip?.timeIndex ?? 0]?.label || '案发当夜'} · 倒叙原供`,
            stamp: '方才口供 · 滴水不漏？',
            speakerLabel: `${chosenSlip?.npc?.name || '证人'} · ${chosenSlip?.npc?.title || ''}`,
            highlightSpeaker: false,
            subtitle: cleanDialogue(chosenSlip?.slip?.originalText || ''),
            voiceFile: chosenSlip?.voiceFile || null,
            voiceDuration: chosenSlip?.voiceDur || 0,
            motion: 'pan_right',
            fallbackDuration: 7.5,
          },
        ]
      : []),
    {
      id: 'beat_03_revise',
      mode: 'dialogue',
      gavelSfx: 0.85,
      bgArt:
        resolveArtFile(caseDef.timeSlots?.[2]?.artKey) ||
        resolveArtFile(shots[1]?.artKey) ||
        fallbackBg,
      portraitArt: resolvePortraitFile(midEntry?.npc?.portraitKey, 'sweating'),
      eraTag: '物证拍案 · 补录破防原声',
      stamp: '戳穿·当堂改口',
      bigRedSeal: '戳穿\n改口',
      speakerLabel: `${midEntry?.npc?.name || '证人'} · 改口反咬`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(midEntry?.rule.fallbackDialogue || midEntry?.rule.newText || ''),
      voiceFile: midEntry?.voiceFile || null,
      voiceDuration: midEntry?.voiceDur || 0,
      motion: 'zoom_in',
      fallbackDuration: 8.5,
    },
    {
      id: 'beat_04_fatal',
      mode: 'dialogue',
      gavelSfx: 0.75,
      bgArt:
        resolveArtFile(caseDef.timeSlots?.[3]?.artKey) ||
        resolveArtFile(shots[2]?.artKey) ||
        fallbackBg,
      portraitArt: resolvePortraitFile(fatalEntry?.npc?.portraitKey, 'broken'),
      eraTag: '连锁对质 · 防线彻底崩塌',
      stamp: '同伙反咬 · 致命破绽',
      bigRedSeal: '供词\n崩塌',
      speakerLabel: `${fatalEntry?.npc?.name || '证人'} · 致命补录`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(fatalEntry?.rule.fallbackDialogue || fatalEntry?.rule.newText || ''),
      voiceFile: fatalEntry?.voiceFile || null,
      voiceDuration: fatalEntry?.voiceDur || 0,
      motion: 'pan_left',
      fallbackDuration: 8.5,
    },
    {
      id: 'beat_05_cliffhanger',
      mode: 'cliffhanger',
      gavelSfx: 0.7,
      bgArt:
        resolveArtFile(caseDef.endings?.sealed?.artKey) ||
        resolveArtFile(shots[2]?.artKey) ||
        fallbackBg,
      portraitArt: '',
      seal: '落笔\n成史',
      candlesLeft: 2,
      candlesTotal: caseDef.candles || 10,
      topLabel: `羅生門 · 《${caseDef.title}》`,
      headline: `直笔存真\n还是曲笔留白？`,
      subline: '32卷全门类满贯 · 1,719条满编配音',
      ctaPill: '评论区写下你的落笔选择 ↓',
      voiceFile: null,
      voiceDuration: 0,
      motion: 'zoom_in',
      fallbackDuration: 5.0,
    },
  ];

  // 每幕时长严格满足 beat.duration >= rawVoiceDuration + voiceDelay + 0.50（绝不强压裁切原声）
  const beats = rawBeats.map((b) => {
    const rawVoiceDur = b.voiceDuration || (b.voiceFile ? probeDurationSec(b.voiceFile) : 0);
    const dur =
      b.mode === 'cliffhanger'
        ? b.fallbackDuration
        : computeSafeBeatDuration(rawVoiceDur, b.gavelSfx, b.fallbackDuration);
    return {
      ...b,
      voiceDuration: rawVoiceDur,
      duration: dur,
      overlayPath: path.join(workDir, `${b.id}_overlay.png`),
      clipPath: path.join(workDir, `${b.id}.mp4`),
      audioPath: path.join(workDir, `${b.id}.wav`),
    };
  });

  // 若总时长不足 42 秒则只做温和延长（绝不做压缩截短）
  const totalDur = beats.reduce((sum, b) => sum + b.duration, 0);
  if (totalDur < 42) {
    const dialogueBeats = beats.filter((b) => b.mode !== 'cliffhanger');
    const perBeat = (44 - totalDur) / Math.max(1, dialogueBeats.length);
    for (const b of dialogueBeats) {
      b.duration = Number((b.duration + perBeat).toFixed(2));
    }
  }

  // 防再犯硬断言
  assertBeatDurationsSafe(beats);

  return beats;
}

function buildMotionFilter(motion, durationSec, fps = 30) {
  const frames = Math.max(30, Math.round(durationSec * fps));
  const baseScale = 'scale=1320:2346:force_original_aspect_ratio=increase,crop=1320:2346';
  let zp;
  if (motion === 'zoom_out') {
    zp = `zoompan=z='max(1.0,1.12-0.12*on/${frames})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  } else if (motion === 'pan_right') {
    zp = `zoompan=z='1.08':x='(iw-iw/zoom)*on/${frames}':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  } else if (motion === 'pan_left') {
    zp = `zoompan=z='1.08':x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  } else {
    zp = `zoompan=z='min(1.12,1.0+0.12*on/${frames})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  }
  return `${baseScale},${zp}`;
}

function buildVideoMeta(caseDef, durationSec) {
  const npcs = (caseDef.npcs || []).slice(0, 3).map((n) => `${n.name}（${sanitizeMetaSentence(n.title)}）`).join('、');
  return [
    `# B站 / 抖音短视频发布文案｜《${caseDef.title}》`,
    '',
    `## 推荐标题`,
    `拍案惊堂！《${caseDef.title}》三方口供全对不上：戳穿当堂改口，最后两支烛火你敢照实写吗？`,
    '',
    `## 视频简介`,
    `${sanitizeMetaSentence(caseDef.eraLine || caseDef.eraSetting || '')}，围绕《${caseDef.title}》的三份当夜供词彼此抵牾。`,
    '',
    `本片截取开源古风公案推理游戏《羅生門》实机对质片段：${npcs}三方当堂互咬，每一句改口都藏着新的破绽。`,
    '',
    `全片时长约 ${Math.round(durationSec)} 秒，定格在最后 2 支烛火——如果今晚由你执笔修撰${sanitizeMetaSentence(caseDef.caseBookTitle || '史册')}，你会直笔存真，还是曲笔留白？`,
    '',
    `游戏已完结 32 卷全满贯 · 1,719 条满编分角色配音，AGPLv3 开源免费、浏览器零下载即点即玩，详见主页简介。`,
    '',
    `## 置顶评论互动钩子`,
    `余烛只剩最后两支！只听刚才三个人当堂反咬的原声，你会怎么落笔？评论区说说你的推断！`,
    '',
    `## 推荐标签`,
    `#罗生门 #历史推理 #${caseDef.title} #古风悬疑 #独立游戏 #开源游戏 #文字推理`,
    '',
    `## 合规声明`,
    `本视频画面插画、古风纯器乐配乐与分角色配音均含 AI 辅助生成，剧情推演基于传世史料演绎，不代表史学定论。`,
  ].join('\n');
}

export function renderShortVideo({ caseId, outDir }) {
  const caseDef = loadCaseDefinition(caseId);
  const voiceMaps = loadStaticVoiceMap();
  const bgmFile = resolveCaseBgmFile(caseDef);
  if (!bgmFile) {
    throw new Error(`未找到卷宗 ${caseDef.id} 对应的 BGM 文件`);
  }

  const dirKey = normalizeCaseKey(caseId);
  const targetDir = outDir || path.join(__dirname, 'samples', dirKey, 'video');
  fs.mkdirSync(targetDir, { recursive: true });

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rashomon_vid_'));
  const outputMp4 = path.join(targetDir, `${dirKey}_9x16.mp4`);

  try {
    const beats = selectDramaticBeats(caseDef, voiceMaps, workDir);
    const overlaySpecPath = path.join(workDir, 'overlay_spec.json');
    fs.writeFileSync(
      overlaySpecPath,
      JSON.stringify(
        {
          meta: {
            headerLabel: `羅生門 · 《${caseDef.title}》`,
            watermark: '画面/配音含 AI 辅助',
          },
          beats,
        },
        null,
        2
      ),
      'utf8'
    );

    // 1) 使用 Pillow 生成每幕 1080×1920 RGBA 字幕、戳穿红印与最后两支烛火尾卡
    const pyBin = resolvePythonWithPil();
    execFileSync(pyBin, [PIL_RENDERER, 'video-overlays', overlaySpecPath], { stdio: 'inherit' });

    // 2) 合成惊堂木拍案音效，并逐幕渲染 Ken Burns 视频切片与人声/拍案混音轨
    const gavelFullPath = path.join(workDir, 'gavel_full.wav');
    synthesizeGavelSfx(gavelFullPath, 1.0);

    const fps = 30;
    for (const beat of beats) {
      const motionFilter = buildMotionFilter(beat.motion, beat.duration, fps);
      const filterComplex = `[0:v]${motionFilter},format=rgba[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]`;
      execFileSync(
        FFMPEG_BIN,
        [
          '-y',
          '-v', 'error',
          '-loop', '1',
          '-i', beat.bgArt,
          '-loop', '1',
          '-i', beat.overlayPath,
          '-filter_complex', filterComplex,
          '-map', '[v]',
          '-t', String(beat.duration),
          '-r', String(fps),
          '-c:v', 'libx264',
          '-preset', 'medium',
          '-crf', '22',
          '-pix_fmt', 'yuv420p',
          '-an',
          beat.clipPath,
        ],
        { stdio: 'inherit' }
      );

      const hasVoice = Boolean(beat.voiceFile && fs.existsSync(beat.voiceFile));
      const gavelVol = Number(beat.gavelSfx || 0);
      const fadeOutStart = Math.max(0, Number((beat.duration - 0.1).toFixed(2)));

      if (hasVoice && gavelVol > 0) {
        // 0 秒拍案惊堂木 + 紧接 160ms 后炸出证人原声
        execFileSync(
          FFMPEG_BIN,
          [
            '-y',
            '-v', 'error',
            '-i', beat.voiceFile,
            '-i', gavelFullPath,
            '-filter_complex',
            `[0:a]aresample=48000,aformat=channel_layouts=stereo,adelay=160|160,apad,atrim=0:${beat.duration}[v0];` +
            `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=${gavelVol.toFixed(2)},apad,atrim=0:${beat.duration}[g0];` +
            `[v0][g0]amix=inputs=2:duration=first:normalize=0,afade=t=out:st=${fadeOutStart}:d=0.08,alimiter=limit=0.95[aout]`,
            '-map', '[aout]',
            '-c:a', 'pcm_s16le',
            beat.audioPath,
          ],
          { stdio: 'inherit' }
        );
      } else if (hasVoice) {
        execFileSync(
          FFMPEG_BIN,
          [
            '-y',
            '-v', 'error',
            '-i', beat.voiceFile,
            '-af', `aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${beat.duration},afade=t=out:st=${fadeOutStart}:d=0.08`,
            '-c:a', 'pcm_s16le',
            beat.audioPath,
          ],
          { stdio: 'inherit' }
        );
      } else if (gavelVol > 0) {
        execFileSync(
          FFMPEG_BIN,
          [
            '-y',
            '-v', 'error',
            '-i', gavelFullPath,
            '-af', `aresample=48000,aformat=channel_layouts=stereo,volume=${gavelVol.toFixed(2)},apad,atrim=0:${beat.duration},afade=t=out:st=${fadeOutStart}:d=0.08`,
            '-c:a', 'pcm_s16le',
            beat.audioPath,
          ],
          { stdio: 'inherit' }
        );
      } else {
        execFileSync(
          FFMPEG_BIN,
          [
            '-y',
            '-v', 'error',
            '-f', 'lavfi',
            '-i', 'anullsrc=r=48000:cl=stereo',
            '-t', String(beat.duration),
            '-c:a', 'pcm_s16le',
            beat.audioPath,
          ],
          { stdio: 'inherit' }
        );
      }
    }

    // 3) 拼接视频轨与人声/拍案轨
    const videoConcatFile = path.join(workDir, 'videos.txt');
    const audioConcatFile = path.join(workDir, 'audios.txt');
    fs.writeFileSync(
      videoConcatFile,
      beats.map((b) => `file '${b.clipPath.replace(/'/g, "'\\''")}'`).join('\n') + '\n',
      'utf8'
    );
    fs.writeFileSync(
      audioConcatFile,
      beats.map((b) => `file '${b.audioPath.replace(/'/g, "'\\''")}'`).join('\n') + '\n',
      'utf8'
    );

    const concatVideoPath = path.join(workDir, 'concat_video.mp4');
    const concatVoicePath = path.join(workDir, 'concat_voice.wav');
    execFileSync(
      FFMPEG_BIN,
      ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', videoConcatFile, '-c', 'copy', concatVideoPath],
      { stdio: 'inherit' }
    );
    execFileSync(
      FFMPEG_BIN,
      ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', audioConcatFile, '-c:a', 'pcm_s16le', concatVoicePath],
      { stdio: 'inherit' }
    );

    const totalDuration = probeDurationSec(concatVideoPath);
    const bgmFadeOutStart = Math.max(0, Number((totalDuration - 2.0).toFixed(2)));

    // 4) 使用 sidechaincompress 实现人声/拍案闪避（ducking）混音 + loudnorm 响度归一与安全真峰值限幅（确保 AAC 封装后 True Peak <= -1.2 dBTP）
    const mixFilter = [
      `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=1.08,asplit=2[voice_main][voice_sc]`,
      `[2:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${totalDuration.toFixed(2)},volume=0.32,afade=t=in:st=0:d=0.4,afade=t=out:st=${bgmFadeOutStart}:d=1.8[bgm_base]`,
      `[bgm_base][voice_sc]sidechaincompress=threshold=0.025:ratio=6:attack=35:release=360:makeup=1[bgm_ducked]`,
      `[voice_main][bgm_ducked]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-15:TP=-2.2:LRA=11,alimiter=limit=0.78:level=false:attack=5:release=50[aout]`,
    ].join(';');

    execFileSync(
      FFMPEG_BIN,
      [
        '-y',
        '-v', 'error',
        '-i', concatVideoPath,
        '-i', concatVoicePath,
        '-stream_loop', '-1',
        '-i', bgmFile,
        '-filter_complex', mixFilter,
        '-map', '0:v:0',
        '-map', '[aout]',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        '-shortest',
        outputMp4,
      ],
      { stdio: 'inherit' }
    );

    const finalDuration = probeDurationSec(outputMp4);
    const metaContent = buildVideoMeta(caseDef, finalDuration);
    const metaPath = path.join(targetDir, 'video_meta.md');
    fs.writeFileSync(metaPath, `${metaContent}\n`, 'utf8');

    const compliance = checkCompliance(metaContent, { platform: 'bili' });
    if (!compliance.ok) {
      throw new Error(
        `生成的视频文案未通过合规门禁：\n${compliance.errors.map((e) => `- [${e.rule}] ${e.message}`).join('\n')}`
      );
    }

    return {
      caseId: caseDef.id,
      outDir: targetDir,
      videoPath: outputMp4,
      metaPath,
      durationSec: finalDuration,
      beatsCount: beats.length,
      beatsSummary: beats.map((b) => ({
        id: b.id,
        voiceDuration: b.voiceDuration,
        duration: b.duration,
        gavelSfx: b.gavelSfx,
      })),
      compliance,
    };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  const res = renderShortVideo(args);
  console.log(`[render_short_video] 成片已导出：${res.videoPath}`);
  console.log(`[render_short_video] 时长：${res.durationSec.toFixed(2)}s（${res.beatsCount} 幕，0秒惊堂木冷开场）`);
  console.log(`[render_short_video] 文案合规自检 PASS (bili)：${res.metaPath}`);
}
