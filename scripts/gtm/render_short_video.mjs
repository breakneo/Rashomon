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

function selectDramaticBeats(caseDef, voiceMaps, workDir) {
  const npcsById = Object.fromEntries((caseDef.npcs || []).map((n) => [n.id, n]));
  const slipsById = Object.fromEntries((caseDef.slips || []).map((s) => [s.id, s]));
  const rules = caseDef.contradictions || [];
  const shots = caseDef.openingShots || [];

  const fallbackBg =
    resolveArtFile(shots[0]?.artKey) ||
    resolveArtFile('cover_mobile') ||
    resolveArtFile(caseDef.backdropKey);

  // 选出最具戏剧冲击力的三条矛盾规则
  const starterSlipId = caseDef.starterPair?.[0] || rules[0]?.revisedSlipId;
  const starterSlip = slipsById[starterSlipId] || caseDef.slips[0];
  const starterNpc = npcsById[starterSlip?.npcId] || caseDef.npcs[0];
  const starterVoice = findVoiceAudioForLine(voiceMaps, {
    npcId: starterSlip?.npcId,
    text: starterSlip?.originalText,
  });

  const rule1 =
    rules.find((r) => r.revisedSlipId === starterSlip?.id && r.action === 'COUNTER_ACCUSE') ||
    rules.find((r) => r.action === 'COUNTER_ACCUSE') ||
    rules[0];
  const rule1Npc = npcsById[rule1?.speakerNpcId] || caseDef.npcs[0];
  const rule1Voice = resolveRuleVoice(voiceMaps, caseDef.id, rule1);

  const rule2 =
    rules.find((r) => Array.isArray(r.requiresRules) && r.requiresRules.includes(rule1?.id)) ||
    rules.find((r) => r.id !== rule1?.id && r.speakerNpcId !== rule1?.speakerNpcId && r.action === 'COUNTER_ACCUSE') ||
    rules.find((r) => r.id !== rule1?.id && r.speakerNpcId !== rule1?.speakerNpcId) ||
    rules[1] ||
    rule1;
  const rule2Npc = npcsById[rule2?.speakerNpcId] || caseDef.npcs[1] || caseDef.npcs[0];
  const rule2Voice = resolveRuleVoice(voiceMaps, caseDef.id, rule2);

  const rule3 =
    rules.find(
      (r) =>
        r.id !== rule1?.id &&
        r.id !== rule2?.id &&
        r.speakerNpcId !== rule1?.speakerNpcId &&
        r.speakerNpcId !== rule2?.speakerNpcId
    ) ||
    rules.find((r) => r.id !== rule1?.id && r.id !== rule2?.id) ||
    rules[2] ||
    rule2;
  const rule3Npc = npcsById[rule3?.speakerNpcId] || caseDef.npcs[2] || caseDef.npcs[0];
  const rule3Voice = resolveRuleVoice(voiceMaps, caseDef.id, rule3);

  // Beat 1（0 秒冷开场）：优先选有真声且最有破防张力的 rule2 或 rule1 直接 0 秒惊堂木炸场！
  const hookRule = rule2Voice ? rule2 : rule1;
  const hookNpc = rule2Voice ? rule2Npc : rule1Npc;
  const hookVoice = rule2Voice || rule1Voice || starterVoice;
  const midRule = hookRule?.id === rule2?.id ? rule1 : rule2;
  const midNpc = hookRule?.id === rule2?.id ? rule1Npc : rule2Npc;
  const midVoice = hookRule?.id === rule2?.id ? rule1Voice : rule2Voice;

  const rawBeats = [
    {
      id: 'beat_01_cold_open',
      mode: 'dialogue',
      gavelSfx: 1.0,
      bgArt: resolveArtFile(shots[0]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(hookNpc?.portraitKey, 'broken'),
      eraTag: `${caseDef.eraLine || caseDef.eraSetting || ''} · 0秒当堂暴击`,
      stamp: '拍案惊堂 · 证人暴击原声',
      bigRedSeal: '拍案\n惊堂',
      speakerLabel: `${hookNpc?.name || '证人'} · 当堂破防`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(hookRule?.fallbackDialogue || hookRule?.newText || starterSlip?.originalText || ''),
      voiceFile: hookVoice,
      motion: 'zoom_in',
      fallbackDuration: 7.5,
    },
    {
      id: 'beat_02_alibi',
      mode: 'dialogue',
      gavelSfx: 0,
      bgArt: resolveArtFile(shots[1]?.artKey) || resolveArtFile(caseDef.timeSlots?.[1]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(starterNpc?.portraitKey, 'calm'),
      eraTag: `${caseDef.timeSlots?.[starterSlip?.timeIndex ?? 0]?.label || '案发当夜'} · 倒叙原供`,
      stamp: '方才口供 · 滴水不漏？',
      speakerLabel: `${starterNpc?.name || '证人'} · ${starterNpc?.title || ''}`,
      highlightSpeaker: false,
      subtitle: cleanDialogue(starterSlip?.originalText || ''),
      voiceFile: starterVoice,
      motion: 'pan_right',
      fallbackDuration: 7.5,
    },
    {
      id: 'beat_03_revise',
      mode: 'dialogue',
      gavelSfx: 0.85,
      bgArt: resolveArtFile(caseDef.timeSlots?.[2]?.artKey) || resolveArtFile(shots[1]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(midNpc?.portraitKey, 'sweating'),
      eraTag: '物证拍案 · 补录破防原声',
      stamp: '戳穿·当堂改口',
      bigRedSeal: '戳穿\n改口',
      speakerLabel: `${midNpc?.name || '证人'} · 改口反咬`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(midRule?.fallbackDialogue || midRule?.newText || ''),
      voiceFile: midVoice,
      motion: 'zoom_in',
      fallbackDuration: 8.5,
    },
    {
      id: 'beat_04_fatal',
      mode: 'dialogue',
      gavelSfx: 0.75,
      bgArt: resolveArtFile(caseDef.timeSlots?.[3]?.artKey) || resolveArtFile(shots[2]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(rule3Npc?.portraitKey, 'broken'),
      eraTag: '连锁对质 · 防线彻底崩塌',
      stamp: '同伙反咬 · 致命破绽',
      bigRedSeal: '供词\n崩塌',
      speakerLabel: `${rule3Npc?.name || '证人'} · 致命补录`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(rule3?.fallbackDialogue || rule3?.newText || ''),
      voiceFile: rule3Voice,
      motion: 'pan_left',
      fallbackDuration: 8.5,
    },
    {
      id: 'beat_05_cliffhanger',
      mode: 'cliffhanger',
      gavelSfx: 0.7,
      bgArt: resolveArtFile(caseDef.endings?.sealed?.artKey) || resolveArtFile(shots[2]?.artKey) || fallbackBg,
      portraitArt: '',
      seal: '落笔\n成史',
      candlesLeft: 2,
      candlesTotal: caseDef.candles || 10,
      topLabel: `羅生門 · 《${caseDef.title}》`,
      headline: `直笔存真\n还是曲笔留白？`,
      subline: '32卷全门类满贯 · 1,719条满编配音',
      ctaPill: '评论区写下你的落笔选择 ↓',
      voiceFile: null,
      motion: 'zoom_in',
      fallbackDuration: 5.0,
    },
  ];

  // 计算每幕时长并稳稳控制在 35–52 秒黄金节奏
  const beats = rawBeats.map((b) => {
    const rawVoiceDur = b.voiceFile ? probeDurationSec(b.voiceFile) : 0;
    const dur = b.mode === 'cliffhanger'
      ? b.fallbackDuration
      : rawVoiceDur > 0
        ? Math.min(11.8, Math.max(5.5, Number((rawVoiceDur + 0.4).toFixed(2))))
        : b.fallbackDuration;
    return {
      ...b,
      voiceDuration: rawVoiceDur,
      duration: dur,
      overlayPath: path.join(workDir, `${b.id}_overlay.png`),
      clipPath: path.join(workDir, `${b.id}.mp4`),
      audioPath: path.join(workDir, `${b.id}.wav`),
    };
  });

  let totalDur = beats.reduce((sum, b) => sum + b.duration, 0);
  if (totalDur > 52) {
    const scale = 48 / totalDur;
    for (const b of beats) {
      if (b.mode !== 'cliffhanger') {
        b.duration = Math.max(5.0, Number((b.duration * scale).toFixed(2)));
      }
    }
    totalDur = beats.reduce((sum, b) => sum + b.duration, 0);
  }
  if (totalDur < 36) {
    const deficit = 38 - totalDur;
    const perBeat = deficit / Math.max(1, beats.length - 1);
    for (const b of beats) {
      if (b.mode !== 'cliffhanger') {
        b.duration = Number((b.duration + perBeat).toFixed(2));
      }
    }
  }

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
    `0秒拍案！《${caseDef.title}》三方口供全对不上：戳穿当堂改口，最后两支烛火你敢照实写吗？`,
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

    // 4) 使用 sidechaincompress 实现人声/拍案闪避（ducking）混音 + BGM 收尾淡出 + 封装成片
    const mixFilter = [
      `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=1.18,asplit=2[voice_main][voice_sc]`,
      `[2:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${totalDuration.toFixed(2)},volume=0.34,afade=t=in:st=0:d=0.4,afade=t=out:st=${bgmFadeOutStart}:d=1.8[bgm_base]`,
      `[bgm_base][voice_sc]sidechaincompress=threshold=0.025:ratio=6:attack=35:release=360:makeup=1[bgm_ducked]`,
      `[voice_main][bgm_ducked]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[aout]`,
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
