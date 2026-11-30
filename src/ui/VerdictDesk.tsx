import React, { useState } from 'react';
import type { GameState } from '../engine/types';
import { DOUBT, factStatus } from '../engine/gameReducer';

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];

/** 执笔定案：各疑点逐条定稿，只能写你已经撬出来的说法，或记为存疑 */
export const VerdictDesk: React.FC<{
  state: GameState;
  onSubmit: (choices: Record<string, string>) => void;
  onBack: () => void;
}> = ({ state, onSubmit, onBack }) => {
  const { facts } = state.caseDef;
  const [choices, setChoices] = useState<Record<string, string>>(() =>
    Object.fromEntries(facts.map((f) => [f.id, f.initialVersionIds[0]]))
  );

  return (
    <section className="verdict">
      <header>
        <h2>执笔成卷</h2>
        <p>{state.caseDef.verdictLead || '这一夜写进卷宗的样子，由你决定。每一条只能写你已经问出来的说法；没问出来的，只能照旧卷口径写，或记为存疑。'}</p>
      </header>
      <ol className="verdict-list">
        {facts.map((f, idx) => {
          const options = f.versions.filter((v) => state.unlockedVersionIds.includes(v.id));
          const st = factStatus(state, f.id);
          return (
            <li key={f.id} className="verdict-item">
              <div className="verdict-q">
                <span className="vq-no">{CN_NUM[idx] ?? String(idx + 1)}</span>
                {f.question}
                <em className={`st st-${st}`}>{st === 'proven' ? '已查实' : st === 'claims' ? '各执一词' : '未查明'}</em>
              </div>
              <div className="verdict-opts">
                {options.map((v) => (
                  <label key={v.id} className={choices[f.id] === v.id ? 'on' : ''}>
                    <input type="radio" name={f.id} checked={choices[f.id] === v.id} onChange={() => setChoices((c) => ({ ...c, [f.id]: v.id }))} />
                    {v.text}
                  </label>
                ))}
                <label className={choices[f.id] === DOUBT ? 'on' : ''}>
                  <input type="radio" name={f.id} checked={choices[f.id] === DOUBT} onChange={() => setChoices((c) => ({ ...c, [f.id]: DOUBT }))} />
                  记为存疑，并录各方说法
                </label>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="verdict-actions">
        {state.candles > 0 && <button className="btn-ghost" onClick={onBack}>再问几句（余烛 {state.candles}）</button>}
        <button className="btn-primary btn-lg" onClick={() => onSubmit(choices)}>落印成卷</button>
      </div>
    </section>
  );
};
