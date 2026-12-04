import { describe, it, expect } from 'vitest';
import { extractSpokenText, synthesizeSpeech, transcribeAudio } from '../server/audioCore.mjs';
import { encodeWavPcm16 } from '../src/audio/voiceInput';
import { splitIntoClauses, voiceEngine } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import { FENGBOTING_CASE, GANLU_CASE, HONGWAN_CASE, SHAQIU_CASE, SHIWUGUAN_CASE, XUANWUMEN_CASE, ZHUYING_CASE } from '../src/cases';

describe('语音播报文本清洗、全预录配音映射与 Qwen3-ASR 辅助模块', () => {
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

  it('未配置百炼密钥时 /api/tts 逻辑快速返回降级标志', async () => {
    const res = await synthesizeSpeech({ text: '“你好”', npcId: 'jia' }, {});
    expect(res.ok).toBe(false);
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

  it('配音默认开启，且开关在无人播报时关闭与开启均立刻广播状态变更', () => {
    expect(voiceEngine.isEnabled()).toBe(true);
    const events: boolean[] = [];
    const unsub = voiceEngine.subscribe((snap) => events.push(snap.enabled));
    voiceEngine.setEnabled(false);
    voiceEngine.setEnabled(true);
    voiceEngine.setEnabled(false);
    voiceEngine.setEnabled(true);
    unsub();
    expect(events).toEqual([false, true, false, true]);
    expect(voiceEngine.isEnabled()).toBe(true);
  });

  it('前七卷宗全部固定卡片、过场与全 20 条路线 B 假口供 100% 精确命中，且去重总音频随补录只增不减（单卷均 ≤50 条）', () => {
    expect(Object.keys(STATIC_VOICE_MAP).length).toBeGreaterThanOrEqual(188);
    expect(Object.keys(STATIC_CUTSCENE_VOICE_MAP).length).toBeGreaterThanOrEqual(202);
    const uniqueMp3 = new Set([...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)]);
    expect(uniqueMp3.size).toBeGreaterThanOrEqual(349);
    for (const c of [ZHUYING_CASE, SHIWUGUAN_CASE, HONGWAN_CASE, SHAQIU_CASE, XUANWUMEN_CASE, GANLU_CASE, FENGBOTING_CASE]) {
      const caseUrls = new Set<string>();
      for (let i = 0; i < c.openingShots.length; i++) {
        const u = STATIC_CUTSCENE_VOICE_MAP[`${c.id}:opening:${i}`];
        expect(u, `missing opening ${c.id}:${i}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
        caseUrls.add(u);
      }
      expect(STATIC_CUTSCENE_VOICE_MAP[`${c.id}:briefing`], `briefing should be omitted ${c.id}`).toBeUndefined();
      for (const endId of ['truth', 'curved', 'scapegoat', 'sealed', 'partial'] as const) {
        const u = STATIC_CUTSCENE_VOICE_MAP[`${c.id}:ending:${endId}`];
        expect(u, `missing ending ${c.id}:${endId}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
        caseUrls.add(u);
      }
      for (const s of c.slips.filter((x) => !x.locked)) {
        const k = `${s.npcId}:${extractSpokenText(s.originalText).slice(0, 220)}`;
        const u = STATIC_VOICE_MAP[k];
        expect(u, `missing slip ${c.id}:${s.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
        caseUrls.add(u);
      }
      for (const npc of c.npcs) {
        if (npc.secretUnlockText) {
          const sk = `${npc.id}:${extractSpokenText(npc.secretUnlockText).slice(0, 220)}`;
          const u = STATIC_VOICE_MAP[sk];
          expect(u, `missing secret ${c.id}:${npc.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
          caseUrls.add(u);
        }
        const uc = STATIC_CUTSCENE_VOICE_MAP[`${c.id}:confess:${npc.id}`];
        const um = STATIC_CUTSCENE_VOICE_MAP[`${c.id}:miss:${npc.id}`];
        const ul = STATIC_CUTSCENE_VOICE_MAP[`${c.id}:locked:${npc.id}`];
        expect(uc).toMatch(/^\/audio\/voice\/.+\.mp3$/);
        expect(um).toMatch(/^\/audio\/voice\/.+\.mp3$/);
        expect(ul).toBe(um); // 全 7 卷 locked 统一复用 miss 语音
        caseUrls.add(uc);
        caseUrls.add(um);
        expect(STATIC_CUTSCENE_VOICE_MAP[`${c.id}:repeat:${npc.id}`]).toBeUndefined();
      }
      for (const rule of c.contradictions) {
        const slip = c.slips.find((s) => s.id === rule.revisedSlipId)!;
        const k = `${slip.npcId}:${extractSpokenText(rule.newText).slice(0, 220)}`;
        const ur = STATIC_VOICE_MAP[k];
        const ucut = STATIC_CUTSCENE_VOICE_MAP[`${c.id}:rule:${rule.id}`];
        expect(ur, `missing revised ${c.id}:${rule.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
        expect(ucut, `missing cutscene ${c.id}:${rule.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
        caseUrls.add(ur);
        caseUrls.add(ucut);
        if (rule.bluff) {
          const bk = `${slip.npcId}:${extractSpokenText(rule.bluff.newText).slice(0, 220)}`;
          const ubCard = STATIC_VOICE_MAP[bk];
          const ubCut = STATIC_CUTSCENE_VOICE_MAP[`${c.id}:bluff:${rule.id}`];
          expect(ubCard, `missing bluff card ${c.id}:${rule.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
          expect(ubCut, `bluff card & cutscene must reuse same mp3 ${c.id}:${rule.id}`).toBe(ubCard);
          caseUrls.add(ubCard);
        }
      }
      for (const ev of c.evidences) {
        const k = `narrator:${extractSpokenText(`${ev.title}。${ev.detail}`).slice(0, 220)}`;
        const u = STATIC_VOICE_MAP[k];
        expect(u, `missing evidence ${c.id}:${ev.id}`).toMatch(/^\/audio\/voice\/.+\.mp3$/);
        caseUrls.add(u);
      }
      expect(caseUrls.size, `case ${c.id} exceeds 50 unique voices`).toBeLessThanOrEqual(50);
    }
    // 后续自拟卷宗默认不带配音（查无预录条目时返回 null）
    expect(voiceEngine.resolveStaticUrl({ npcId: 'custom_npc', text: '这是一条自拟卷宗台词' })).toBeNull();
    expect(voiceEngine.resolveStaticUrl({ npcId: 'custom_npc', text: 'x', cutsceneKey: 'custom-case:rule:r1' })).toBeNull();

    const clauses = splitIntoClauses('好细心的史官。墨是殿下扶斧时沾的，可殿下转手就交给了王继恩！斧子落雪，必是那内侍慌了手脚！');
    expect(clauses.length).toBeGreaterThanOrEqual(2);
  });

  it('卷宗柒《风波亭狱案》32 张 c7_ 美术键与 50 条 c7_ 语音路径映射完整无重漏', () => {
    const artKeys = new Set<string>([
      FENGBOTING_CASE.backdropKey || 'c7_cover',
      ...FENGBOTING_CASE.openingShots.map((x) => x.artKey),
      ...FENGBOTING_CASE.timeSlots.map((x) => x.artKey),
      ...FENGBOTING_CASE.evidences.map((x) => x.artKey),
      ...(FENGBOTING_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(FENGBOTING_CASE.endings).map((x) => x.artKey),
      ...FENGBOTING_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^c7_/);
    }

    const c7Voices = [
      ...Object.values(STATIC_VOICE_MAP).filter((u) => u.startsWith('/audio/voice/c7_')),
      ...Object.values(STATIC_CUTSCENE_VOICE_MAP).filter((u) => u.startsWith('/audio/voice/c7_')),
    ];
    expect(new Set(c7Voices).size).toBe(50);
  });
});
