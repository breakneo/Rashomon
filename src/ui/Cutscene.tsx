import React, { useEffect, useState } from 'react';
import type { ClashCutscene, GameState } from '../engine/types';
import type { CrosstalkEvent } from '../engine/crosstalk';
import { voiceEngine, type VoiceRole } from '../audio/voiceEngine';
import { Portrait } from './Portrait';

/** 逐字显现 */
export function useTypewriter(text: string, speed = 32) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const t = setInterval(() => setN((v) => (v >= text.length ? v : v + 1)), speed);
    return () => clearInterval(t);
  }, [text, speed]);
  return { shown: text.slice(0, n), done: n >= text.length, finish: () => setN(text.length) };
}

/** 对质过场：人物近景推入 + 台词逐字 + 同步分角色语音反馈 + 新查实的疑点 */
export const Cutscene: React.FC<{
  state: GameState;
  cut: ClashCutscene;
  crosstalk?: CrosstalkEvent | null;
  onClose: () => void;
}> = ({ state, cut, crosstalk, onClose }) => {
  const npc = state.npcs.find((n) => n.id === cut.speakerNpcId);
  const { shown, done, finish } = useTypewriter(cut.dialogue);
  const [voiceSnap, setVoiceSnap] = useState(() => voiceEngine.getSnapshot());
  const cutSpeechId = `cut-${cut.speakerNpcId || 'sys'}-${cut.ruleId || cut.outcome}-${cut.dialogue.slice(0, 10)}`;
  const role: VoiceRole = (cut.speakerNpcId as VoiceRole) || 'narrator';
  const caseId = state.caseDef.id;
  const cutsceneKey =
    cut.confessedNpcId && cut.confessedNpcId === cut.speakerNpcId
      ? `${caseId}:confess:${cut.speakerNpcId}`
      : cut.outcome === 'bluff' && cut.ruleId
        ? `${caseId}:bluff:${cut.ruleId}`
        : cut.outcome === 'bluff_hold' && cut.speakerNpcId
          ? `${caseId}:miss:${cut.speakerNpcId}`
          : cut.outcome === 'hit' && cut.ruleId
            ? `${caseId}:rule:${cut.ruleId}`
            : cut.speakerNpcId
              ? `${caseId}:${cut.outcome}:${cut.speakerNpcId}`
              : '';
  const hasVoiceClip = Boolean(cutsceneKey && voiceEngine.resolveStaticUrl({ npcId: role, text: cut.dialogue, cutsceneKey }));

  useEffect(() => voiceEngine.subscribe(setVoiceSnap), []);

  useEffect(() => {
    if (!hasVoiceClip) return;
    void voiceEngine.speak({
      id: cutSpeechId,
      text: cut.dialogue,
      npcId: role,
      cutsceneKey,
      mood: npc?.mood,
    });
    return () => voiceEngine.stop();
  }, [cutSpeechId, cut.dialogue, role, cutsceneKey, hasVoiceClip, npc?.mood]);

  const facts = state.caseDef.facts;
  const newFactLabels = cut.newFacts
    .map((vid) => {
      const f = facts.find((x) => x.versions.some((v) => v.id === vid));
      const v = f?.versions.find((x) => x.id === vid);
      return f && v ? { q: f.question, t: v.text, truth: v.isTruth } : null;
    })
    .filter(Boolean) as { q: string; t: string; truth: boolean }[];
  const accused = state.npcs.find((n) => n.id === cut.accusedNpcId);
  const unlocked = state.npcs.find((n) => n.id === cut.unlockedSecretNpcId);
  const isSpeaking = voiceSnap.speakingId === cutSpeechId;

  const handleClose = () => {
    voiceEngine.stop();
    onClose();
  };

  return (
    <div className={`cut cut-${cut.outcome}`} onClick={() => (done ? handleClose() : finish())}>
      <div className="cut-flash" />
      <div className="cut-stage">
        {npc && (
          <div className="cut-portrait">
            <Portrait portraitKey={npc.portraitKey} mood={npc.mood} name={npc.name} size="lg" reacting />
            <div className="cut-name">
              <strong>{npc.name}</strong>
              <span>{npc.title}</span>
            </div>
          </div>
        )}
        <div className="cut-text">
          <div className="cut-head-row">
            <div className="cut-headline">{cut.headline}</div>
            {voiceSnap.enabled && hasVoiceClip && (
              <button
                type="button"
                className={`voice-btn ${isSpeaking ? 'on' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isSpeaking) voiceEngine.stop();
                  else {
                    void voiceEngine.speak({
                      id: cutSpeechId,
                      text: cut.dialogue,
                      npcId: role,
                      cutsceneKey,
                      mood: npc?.mood,
                    });
                  }
                }}
                aria-label={isSpeaking ? '停止语音' : '重听台词'}
              >
                <span className="voice-wave" aria-hidden="true"><i /><i /><i /></span>
                <span>{isSpeaking ? (voiceSnap.loading ? '备声中…' : '演述中') : '重听'}</span>
              </button>
            )}
          </div>
          <p className="cut-dialogue">{shown}<span className="caret" /></p>
          {done && crosstalk && (
            <div className={`cut-crosstalk tone-${crosstalk.tone}`}>
              <Portrait portraitKey={crosstalk.portraitKey} mood={crosstalk.mood} name={crosstalk.npcName} size="sm" />
              <div className="cut-crosstalk-body">
                <span>{crosstalk.npcName} · 旁听插嘴</span>
                <strong>「{crosstalk.line}」</strong>
              </div>
            </div>
          )}
          {done && (
            <div className="cut-results">
              {cut.piercedBluff && <div className="cut-chip truth"><span>乘胜追击</span>识破此前托词，本次对质不耗烛火</div>}
              {cut.bluffHint && <div className="cut-chip bluff"><span>批注</span>{cut.bluffHint}</div>}
              {accused && <div className="cut-chip warn">{accused.name}被当面指认，口风骤松</div>}
              {unlocked && <div className="cut-chip gold">{unlocked.name}交出了藏着的东西</div>}
              {newFactLabels.map((f) => (
                <div key={f.t} className={`cut-chip ${f.truth ? 'truth' : ''}`}>
                  <span>{f.truth ? '查实' : '新说法'}</span>
                  {f.q}：{f.t}
                </div>
              ))}
            </div>
          )}
          <div className="cut-hint">
            <button
              type="button"
              className="cut-hint-btn"
              onClick={(e) => {
                e.stopPropagation();
                if (done) handleClose();
                else finish();
              }}
            >
              {done ? '继续勘问' : '显示全部'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
