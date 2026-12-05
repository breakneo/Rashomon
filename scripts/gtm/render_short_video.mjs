#!/usr/bin/env node
/**
 * 《罗生门》9:16（1080×1920）35–55s 有声反转动态漫短视频合成器
 *
 * 用法：
 *   node scripts/gtm/render_short_video.mjs --case zhuying_fusheng [--out <dir>]
 *
 * 管线：
 *   1) 读取卷宗真实美术图、分角色 3.1 Flash 配音 MP3 与 Lyria 纯器乐 BGM
 *   2) 自动编排 5 幕反转分镜（开场定调 → 证人原供 → 拍案戳穿甩锅 → 同伙反咬反转 → 致命破绽断章）+ 结尾悬念钩子卡
 *   3) 调用 Pillow 生成 1080×1920 透明字幕/人物头像/朱印/合规角标图层（杜绝乱码与方块字）
 *   4) 调用本机 ffmpeg 渲染 Ken Burns 缓推拉动效、叠加字幕层、执行 sidechaincompress 音频 ducking 混音，导出 H.264/AAC MP4
 *   5) 生成 B站/抖音发布文案 video_meta.md 并自动跑合规门禁自检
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
} from './case_loader.mjs';
import { checkCompliance } from './compliance_check.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PIL_RENDERER = path.join(__dirname, '_pil_renderer.py');
const FFMPEG_BIN = fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
const FFPROBE_BIN = fs.existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe';

function parseArgs(argv) {
  const args = { caseId: 'zhuying_fusheng', outDir: '' };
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

function selectDramaticBeats(caseDef, voiceMaps, workDir) {
  const npcsById = Object.fromEntries((caseDef.npcs || []).map((n) => [n.id, n]));
  const slipsById = Object.fromEntries((caseDef.slips || []).map((s) => [s.id, s]));
  const rules = caseDef.contradictions || [];
  const shots = caseDef.openingShots || [];

  const fallbackBg =
    resolveArtFile(shots[0]?.artKey) ||
    resolveArtFile('cover_mobile') ||
    resolveArtFile(caseDef.backdropKey);

  // Beat 1: 开场定调
  const shot0 = shots[0] || { artKey: caseDef.backdropKey, caption: caseDef.briefingSummary };
  const openVoice = findVoiceAudioForLine(voiceMaps, {
    npcId: 'narrator',
    text: shot0.caption,
    cutsceneKey: `${caseDef.id}:opening:0`,
  });

  // Beat 2: 首发矛盾的原供（建立反差）
  const starterSlipId = caseDef.starterPair?.[0] || rules[0]?.revisedSlipId;
  const starterSlip = slipsById[starterSlipId] || caseDef.slips[0];
  const starterNpc = npcsById[starterSlip?.npcId] || caseDef.npcs[0];
  const starterVoice = findVoiceAudioForLine(voiceMaps, {
    npcId: starterSlip?.npcId,
    text: starterSlip?.originalText,
  });

  // Beat 3: 第一击戳穿（首选 COUNTER_ACCUSE 甩锅同伙）
  const rule1 =
    rules.find((r) => r.revisedSlipId === starterSlip?.id && r.action === 'COUNTER_ACCUSE') ||
    rules[0];
  const rule1Npc = npcsById[rule1?.speakerNpcId] || caseDef.npcs[0];
  const rule1Voice =
    findVoiceAudioForLine(voiceMaps, {
      npcId: rule1?.speakerNpcId,
      text: rule1?.fallbackDialogue,
      cutsceneKey: `${caseDef.id}:rule:${rule1?.id}`,
    }) ||
    findVoiceAudioForLine(voiceMaps, {
      npcId: rule1?.speakerNpcId,
      text: rule1?.newText,
    });

  // Beat 4: 连锁反咬（优先 requiresRules 链条）
  const rule2 =
    rules.find((r) => Array.isArray(r.requiresRules) && r.requiresRules.includes(rule1?.id)) ||
    rules.find((r) => r.id !== rule1?.id && r.speakerNpcId !== rule1?.speakerNpcId && r.action === 'COUNTER_ACCUSE') ||
    rules[1];
  const rule2Npc = npcsById[rule2?.speakerNpcId] || caseDef.npcs[1] || caseDef.npcs[0];
  const rule2Voice =
    findVoiceAudioForLine(voiceMaps, {
      npcId: rule2?.speakerNpcId,
      text: rule2?.fallbackDialogue,
      cutsceneKey: `${caseDef.id}:rule:${rule2?.id}`,
    }) ||
    findVoiceAudioForLine(voiceMaps, {
      npcId: rule2?.speakerNpcId,
      text: rule2?.newText,
    });

  // Beat 5: 第三位证人爆出致命矛盾（停在此处断章）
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
  const rule3Voice =
    findVoiceAudioForLine(voiceMaps, {
      npcId: rule3?.speakerNpcId,
      text: rule3?.fallbackDialogue,
      cutsceneKey: `${caseDef.id}:rule:${rule3?.id}`,
    }) ||
    findVoiceAudioForLine(voiceMaps, {
      npcId: rule3?.speakerNpcId,
      text: rule3?.newText,
    });

  const rawBeats = [
    {
      id: 'beat_01_open',
      mode: 'dialogue',
      bgArt: resolveArtFile(shot0.artKey) || fallbackBg,
      portraitArt: '',
      eraTag: caseDef.eraLine || caseDef.eraSetting || '',
      stamp: `《${caseDef.title}》 · 历史悬案`,
      speakerLabel: '卷首旁白',
      highlightSpeaker: false,
      subtitle: cleanDialogue(shot0.caption),
      voiceFile: openVoice,
      motion: 'zoom_in',
      fallbackDuration: 7.0,
    },
    {
      id: 'beat_02_alibi',
      mode: 'dialogue',
      bgArt: resolveArtFile(shots[1]?.artKey) || resolveArtFile(caseDef.timeSlots?.[2]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(starterNpc?.portraitKey, 'calm'),
      eraTag: `${caseDef.timeSlots?.[starterSlip?.timeIndex ?? 0]?.label || '当夜'} · 原话供词`,
      stamp: '当堂立言 · 滴水不漏？',
      speakerLabel: `${starterNpc?.name || '证人'} · ${starterNpc?.title || ''}`,
      highlightSpeaker: false,
      subtitle: cleanDialogue(starterSlip?.originalText || ''),
      voiceFile: starterVoice,
      motion: 'pan_right',
      fallbackDuration: 7.5,
    },
    {
      id: 'beat_03_clash1',
      mode: 'dialogue',
      bgArt: resolveArtFile(caseDef.timeSlots?.[2]?.artKey) || resolveArtFile(shots[1]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(rule1Npc?.portraitKey, 'sweating'),
      eraTag: '物证拍案 · 首次改口',
      stamp: '破绽戳穿 · 当堂甩锅',
      speakerLabel: `${rule1Npc?.name || '证人'} · 改口反咬`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(rule1?.fallbackDialogue || rule1?.newText || ''),
      voiceFile: rule1Voice,
      motion: 'zoom_in',
      fallbackDuration: 9.0,
    },
    {
      id: 'beat_04_clash2',
      mode: 'dialogue',
      bgArt: resolveArtFile(caseDef.timeSlots?.[1]?.artKey) || resolveArtFile(shots[2]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(rule2Npc?.portraitKey, 'broken'),
      eraTag: '同伙互咬 · 供词炸裂',
      stamp: '连锁反转 · 血口喷人！',
      speakerLabel: `${rule2Npc?.name || '证人'} · 当场反咬`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(rule2?.fallbackDialogue || rule2?.newText || ''),
      voiceFile: rule2Voice,
      motion: 'pan_left',
      fallbackDuration: 9.0,
    },
    {
      id: 'beat_05_fatal',
      mode: 'dialogue',
      bgArt: resolveArtFile(caseDef.timeSlots?.[3]?.artKey) || resolveArtFile(shots[2]?.artKey) || fallbackBg,
      portraitArt: resolvePortraitFile(rule3Npc?.portraitKey, 'broken'),
      eraTag: '东华门更漏簿 · 致命铁证',
      stamp: '防线崩塌 · 幕后私令',
      speakerLabel: `${rule3Npc?.name || '证人'} · 致命供词`,
      highlightSpeaker: true,
      subtitle: cleanDialogue(rule3?.fallbackDialogue || rule3?.newText || ''),
      voiceFile: rule3Voice,
      motion: 'zoom_out',
      fallbackDuration: 8.0,
    },
    {
      id: 'beat_06_cliffhanger',
      mode: 'cliffhanger',
      bgArt: resolveArtFile(caseDef.endings?.sealed?.artKey) || resolveArtFile(shots[2]?.artKey) || fallbackBg,
      portraitArt: '',
      seal: '落笔\n成史',
      topLabel: `羅生門 · 《${caseDef.title}》`,
      headline: `三人各执一词\n这本${caseDef.caseBookTitle || '史册'}\n你敢照实写吗？`,
      subline: '25卷真实史料改编 · 当堂对质戳穿谎言',
      ctaPill: '评论区写下你的推断 ↓',
      voiceFile: null,
      motion: 'zoom_in',
      fallbackDuration: 4.2,
    },
  ];

  // 计算每幕时长并确保总时长稳定落在 35–55 秒区间
  const beats = rawBeats.map((b) => {
    const rawVoiceDur = b.voiceFile ? probeDurationSec(b.voiceFile) : 0;
    const dur = b.mode === 'cliffhanger'
      ? b.fallbackDuration
      : rawVoiceDur > 0
        ? Math.min(11.5, Math.max(4.5, Number((rawVoiceDur + 0.35).toFixed(2))))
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

  // 若总时长超过 53s，按比例微调最长单幕上限，确保稳落 [35s, 55s]
  let totalDur = beats.reduce((sum, b) => sum + b.duration, 0);
  if (totalDur > 53) {
    const scale = 50 / totalDur;
    for (const b of beats) {
      if (b.mode !== 'cliffhanger') {
        b.duration = Math.max(4.2, Number((b.duration * scale).toFixed(2)));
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
  // 先缩放到 1320×2346 再做丝滑 Ken Burns 缓推拉，最后锁定 1080×1920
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
  const npcs = (caseDef.npcs || []).slice(0, 3).map((n) => `${n.name}（${n.title}）`).join('、');
  return [
    `# B站 / 抖音短视频发布文案｜《${caseDef.title}》`,
    '',
    `## 推荐标题`,
    `雪夜骤崩，三方口供全对不上！《${caseDef.title}》当堂对质：一句物证逼出连锁反咬`,
    '',
    `## 视频简介`,
    `${caseDef.eraLine || caseDef.eraSetting}，围绕《${caseDef.title}》的三份当夜供词彼此抵牾。`,
    '',
    `视频还原古风公案推理游戏《羅生門》实机对质片段：${npcs}三方当堂互咬，每一句改口都藏着新的破绽。`,
    '',
    `全片时长约 ${Math.round(durationSec)} 秒，停在关键矛盾处——如果今晚由你执笔修撰${caseDef.caseBookTitle || '史册'}，你会直笔存真还是曲笔留白？`,
    '',
    `在线试玩（免下载即点即玩，含 25 卷真实史料改编公案）：可在魔搭创空间搜索「羅生門」或见主页简介。`,
    '',
    `## 置顶评论互动钩子`,
    `先别急着看史书！只看刚才三个人互咬的口供，你觉得那道私令究竟是谁下的？评论区写下你的推理！`,
    '',
    `## 推荐标签`,
    `#罗生门 #历史推理 #${caseDef.title} #古风悬疑 #独立游戏 #文字冒险 #史料疑案`,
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

  const dirKey = normalizeCaseKey(caseId).replace(/-/g, '_');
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

    // 1) 使用 Pillow 生成每幕 1080×1920 RGBA 字幕与人物叠加层
    execFileSync('python3', [PIL_RENDERER, 'video-overlays', overlaySpecPath], { stdio: 'inherit' });

    // 2) 逐幕渲染带 Ken Burns 动效的视频切片 + 对齐时长的人声轨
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

      if (beat.voiceFile && fs.existsSync(beat.voiceFile)) {
        // 统一 48kHz stereo 并用 apad + atrim 精准对齐当前幕时长，末尾淡出 80ms 避免爆音
        const fadeOutStart = Math.max(0, Number((beat.duration - 0.1).toFixed(2)));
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

    // 3) 拼接视频轨与人声轨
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

    // 4) 使用 sidechaincompress 实现专业人声闪避（ducking）混音 + BGM 收尾淡出 + 封装成片
    const mixFilter = [
      `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=1.18,asplit=2[voice_main][voice_sc]`,
      `[2:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${totalDuration.toFixed(2)},volume=0.34,afade=t=in:st=0:d=1.0,afade=t=out:st=${bgmFadeOutStart}:d=1.8[bgm_base]`,
      `[bgm_base][voice_sc]sidechaincompress=threshold=0.025:ratio=6:attack=40:release=380:makeup=1[bgm_ducked]`,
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
  console.log(`[render_short_video] 时长：${res.durationSec.toFixed(2)}s（${res.beatsCount} 幕）`);
  console.log(`[render_short_video] 文案合规自检 PASS (bili)：${res.metaPath}`);
}
