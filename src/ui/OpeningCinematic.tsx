import React, { useEffect, useState } from 'react';
import type { CaseDefinition } from '../engine/types';

interface OpeningCinematicProps {
  caseDef: CaseDefinition;
  onComplete: () => void;
}

/**
 * 简洁电影感水墨开场动画（约 4.2 秒三幕渐进，右上角支持随时跳过）
 */
export const OpeningCinematic: React.FC<OpeningCinematicProps> = ({ caseDef, onComplete }) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setStep(1), 1300);
    const t2 = window.setTimeout(() => setStep(2), 2700);
    const t3 = window.setTimeout(() => onComplete(), 4400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onComplete]);

  return (
    <section className="opening-stage" aria-label="卷宗开场动画">
      <button type="button" className="opening-skip" onClick={onComplete}>
        跳过开场 →
      </button>

      <div className="opening-snow-layer" aria-hidden="true">
        <span className="flake f1" />
        <span className="flake f2" />
        <span className="flake f3" />
        <span className="flake f4" />
        <span className="flake f5" />
        <span className="flake f6" />
      </div>

      <div className="opening-inner">
        <div className={`opening-era ${step >= 0 ? 'visible' : ''}`}>
          {caseDef.openingLines[0]}
        </div>

        <div className={`opening-title-row ${step >= 1 ? 'visible' : ''}`}>
          <span className="opening-seal">{caseDef.orderLabel}</span>
          <h2>{caseDef.title}</h2>
        </div>

        <p className={`opening-line ${step >= 1 ? 'visible' : ''}`}>
          {caseDef.openingLines[1]}
        </p>

        <p className={`opening-line emphasis ${step >= 2 ? 'visible' : ''}`}>
          {caseDef.openingLines[2]}
        </p>

        <div className="opening-progress">
          <i />
        </div>
      </div>
    </section>
  );
};
