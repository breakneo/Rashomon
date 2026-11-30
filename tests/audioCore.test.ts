import { describe, it, expect } from 'vitest';
import { extractSpokenText, synthesizeSpeech, transcribeAudio } from '../server/audioCore.mjs';
import { formatClassicalForTts, isLocalTtsAvailable, KOKORO_SPEAKERS, synthesizeLocalSpeech } from '../server/localTts.mjs';
import { encodeWavPcm16 } from '../src/audio/voiceInput';
import { splitIntoClauses, voiceEngine } from '../src/audio/voiceEngine';
import { STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import { ZHUYING_CASE } from '../src/cases/zhuying';

describe('语音播报文本清洗与 Qwen3-ASR 辅助模块', () => {
  it('优先提取引号内人物对白并剥离舞台动作旁白', () => {
    const raw = '贾琰眸光一沉，冷笑道：“好细心的史官（顿了顿）。墨是殿下扶斧时沾的！”';
    expect(extractSpokenText(raw)).toBe('好细心的史官 。墨是殿下扶斧时沾的！');
  });

  it('无引号时剥离括号说明保留正文', () => {
    expect(extractSpokenText('（神色紧张）沈校尉低头不敢接话。')).toBe('沈校尉低头不敢接话。');
  });

  it('16kHz PCM WAV 编码器产出标准 RIFF/WAVE 头且区分静音与有声 RMS', () => {
    const silent = new Float32Array(4800);
    const resSilent = encodeWavPcm16(silent, 48000, 16000);
    expect(String.fromCharCode(...resSilent.wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...resSilent.wav.slice(8, 12))).toBe('WAVE');
    expect(resSilent.wav.length).toBe(44 + 1600 * 2);
    expect(resSilent.rms).toBe(0);

    const tone = new Float32Array(4800);
    for (let i = 0; i < tone.length; i++) tone[i] = 0.25 * Math.sin((2 * Math.PI * 440 * i) / 48000);
    const resTone = encodeWavPcm16(tone, 48000, 16000);
    expect(resTone.rms).toBeGreaterThan(0.15);
  });

  it('未配置百炼密钥时 /api/tts 逻辑快速指示走浏览器配音', async () => {
    const res = await synthesizeSpeech({ text: '“你好”', npcId: 'jia' }, {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.fallback).toBe('browser-tts');
  });

  it('ASR 校验超限音频并在 Mock 魔搭 Qwen3-ASR 时完整解析 SSE', async () => {
    const tooSmall = await transcribeAudio({ audioBuffer: new Uint8Array(10) }, {});
    expect(tooSmall.ok).toBe(false);

    const mockFetch = async (url: string) => {
      if (String(url).endsWith('/upload')) {
        return new Response(JSON.stringify(['/tmp/gradio/abc/q.wav']), { status: 200 });
      }
      if (String(url).endsWith('/call/asr_inference')) {
        return new Response(JSON.stringify({ event_id: 'ev123' }), { status: 200 });
      }
      return new Response('event: complete\ndata: ["请问柱斧上的松烟墨从何而来？", null]\n', { status: 200 });
    };
    const fakeWav = new Uint8Array(200);
    const res = await transcribeAudio({ audioBuffer: fakeWav }, {}, mockFetch as typeof fetch);
    expect(res.ok).toBe(true);
    expect(res.text).toBe('请问柱斧上的松烟墨从何而来？');
    expect(res.engineSource).toBe('modelscope-qwen3-asr');
  });

  it('配音开关在无人播报时关闭与开启均立刻广播状态变更', () => {
    const events: boolean[] = [];
    const unsub = voiceEngine.subscribe((snap) => events.push(snap.enabled));
    voiceEngine.setEnabled(true);
    voiceEngine.setEnabled(false);
    voiceEngine.setEnabled(true);
    unsub();
    expect(events).toEqual([true, false, true]);
    expect(voiceEngine.isEnabled()).toBe(true);
  });

  it('本地 24kHz Kokoro 多男声神经 TTS 为三位纯男声 NPC 产出合法高清 WAV', async () => {
    expect(KOKORO_SPEAKERS.jia.voice.startsWith('zm_')).toBe(true);
    expect(KOKORO_SPEAKERS.wang.voice.startsWith('zm_')).toBe(true);
    expect(KOKORO_SPEAKERS.shen.voice.startsWith('zm_')).toBe(true);
    expect(formatClassicalForTts('贾琰道：“大人明鉴，殿下并未碰过柱斧。”')).toContain('大人，明鉴');
    if (!isLocalTtsAvailable()) return;
    const res = await synthesizeLocalSpeech({ text: '贾琰道：“殿下那夜并未碰过柱斧。”', npcId: 'jia', mood: 'calm' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.contentType).toBe('audio/wav');
      expect(res.modelName).toBe('kokoro-v1.1-24k');
      expect(res.audioBuffer.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(res.audioBuffer.readUInt32LE(24)).toBe(24000);
      expect(res.audioBuffer.byteLength).toBeGreaterThan(20000);
    }
  });

  it('24 张固定卡片语音映射与案卷正文 100% 精确命中且按句流水线切分正常', () => {
    expect(Object.keys(STATIC_VOICE_MAP).length).toBe(24);
    for (const s of ZHUYING_CASE.slips.filter((x) => !x.locked)) {
      const k = `${s.npcId}:${extractSpokenText(s.originalText).slice(0, 220)}`;
      expect(STATIC_VOICE_MAP[k], `missing slip ${s.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
    }
    const wangSecretText = ZHUYING_CASE.npcs.find((n) => n.id === 'wang')?.secretUnlockText;
    expect(wangSecretText).toBeTruthy();
    if (wangSecretText) {
      const secretKey = `wang:${extractSpokenText(wangSecretText).slice(0, 220)}`;
      expect(STATIC_VOICE_MAP[secretKey]).toBe('/audio/voice/slip_w4_secret.mp3');
    }
    for (const c of ZHUYING_CASE.contradictions) {
      const slip = ZHUYING_CASE.slips.find((s) => s.id === c.revisedSlipId)!;
      const k = `${slip.npcId}:${extractSpokenText(c.newText).slice(0, 220)}`;
      expect(STATIC_VOICE_MAP[k], `missing revised ${c.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
    }
    for (const ev of ZHUYING_CASE.evidences) {
      const k = `narrator:${extractSpokenText(`${ev.title}。${ev.detail}`).slice(0, 220)}`;
      expect(STATIC_VOICE_MAP[k], `missing evidence ${ev.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
    }
    const clauses = splitIntoClauses('好细心的史官。墨是殿下扶斧时沾的，可殿下转手就交给了王继恩！斧子落雪，必是那内侍慌了手脚！');
    expect(clauses.length).toBeGreaterThanOrEqual(2);
    expect(clauses.join('')).toBe('好细心的史官。墨是殿下扶斧时沾的，可殿下转手就交给了王继恩！斧子落雪，必是那内侍慌了手脚！');
  });
});
