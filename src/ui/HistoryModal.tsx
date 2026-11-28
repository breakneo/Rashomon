import React from 'react';
import type { CaseDefinition } from '../engine/types';

interface HistoryModalProps {
  caseDef: CaseDefinition;
  onClose: () => void;
}

/**
 * 历史文献记载与考据弹层：展示公案对应的真实史书原典与分歧点
 */
export const HistoryModal: React.FC<HistoryModalProps> = ({ caseDef, onClose }) => {
  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="历史文献考据">
      <div className="history-modal" onClick={(e) => e.stopPropagation()}>
        <header className="history-head">
          <div>
            <span className="history-kicker">历史文献考据 · {caseDef.orderLabel}</span>
            <h3>《{caseDef.title}》史料原典一览</h3>
          </div>
          <button type="button" className="ghost-btn" onClick={onClose}>
            关闭
          </button>
        </header>

        <p className="history-intro">{caseDef.historicalIntro}</p>

        <div className="history-list">
          {caseDef.historicalRecords.map((rec) => (
            <article className="history-item" key={rec.id}>
              <div className="history-item-top">
                <strong>{rec.bookTitle}</strong>
                <span className="history-era">{rec.authorEra}</span>
                <span className="history-stance">{rec.stanceLabel}</span>
              </div>
              <blockquote className="history-quote">{rec.excerpt}</blockquote>
              <p className="history-note">📌 考据解读：{rec.modernNote}</p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
