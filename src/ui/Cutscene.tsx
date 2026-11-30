import React, { useEffect, useState } from 'react';
import type { ClashCutscene, GameState } from '../engine/types';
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

/** 对质过场：人物近景推入 + 台词逐字 + 新查实的疑点 */
export const Cutscene: React.FC<{ state: GameState; cut: ClashCutscene; onClose: () => void }> = ({ state, cut, onClose }) => {
  const npc = state.npcs.find((n) => n.id === cut.speakerNpcId);
  const { shown, done, finish } = useTypewriter(cut.dialogue);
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

  return (
    <div className={`cut cut-${cut.outcome}`} onClick={() => (done ? onClose() : finish())}>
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
          <div className="cut-headline">{cut.headline}</div>
          <p className="cut-dialogue">{shown}<span className="caret" /></p>
          {done && (
            <div className="cut-results">
              {accused && <div className="cut-chip warn">{accused.name}被当面指认，底气骤失</div>}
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
                if (done) onClose();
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
