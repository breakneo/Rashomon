import React, { useEffect } from 'react';
import type { CaseDefinition } from '../engine/types';

/** 史料与人物说明 */
export const HistoryModal: React.FC<{ caseDef: CaseDefinition; onClose: () => void }> = ({ caseDef, onClose }) => {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="modal" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h3>《{caseDef.title}》史料</h3>
          <button className="btn-ghost sm" onClick={onClose}>关闭</button>
        </header>
        <p className="modal-intro"><em>提示：以下为真实历史文献摘录，初次破案前阅读可能涉及案情走向。</em></p>
        <p className="modal-intro">{caseDef.historicalIntro}</p>
        {caseDef.historicalRecords.map((r) => (
          <article className="hist" key={r.id}>
            <div className="hist-top">
              <strong>{r.bookTitle}</strong>
              <span>{r.authorEra}</span>
              <em>{r.stanceLabel}</em>
            </div>
            <blockquote>{r.excerpt}</blockquote>
            <p>{r.modernNote}</p>
          </article>
        ))}
        <h4 className="modal-sub">人物</h4>
        <ul className="cast-list">
          {caseDef.npcs.map((n) => (
            <li key={n.id}>
              <strong>{n.name}</strong>（{n.title}）{n.historical ? '史有其人' : '本卷虚构'} · {n.shortDesc}
            </li>
          ))}
        </ul>
        <h4 className="modal-sub">称谓与器物</h4>
        <dl className="gloss-list">
          {caseDef.glossary.map((g) => (
            <div key={g.term}>
              <dt>{g.term}</dt>
              <dd>{g.meaning}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
};
