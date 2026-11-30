import React, { useEffect, useState } from 'react';
import type { CaseDefinition } from '../engine/types';
import { art } from './Portrait';

const SHOT_MS = 3600;

/** 开场动画：三个镜头推拉（Ken Burns）+ 交叉淡化 + 飘雪 + 字幕上浮 */
export const OpeningCinematic: React.FC<{ caseDef: CaseDefinition; onDone: () => void }> = ({ caseDef, onDone }) => {
  const [shot, setShot] = useState(0);
  const total = caseDef.openingShots.length;

  useEffect(() => {
    if (shot >= total) {
      onDone();
      return;
    }
    const t = setTimeout(() => setShot((s) => s + 1), SHOT_MS);
    return () => clearTimeout(t);
  }, [shot, total, onDone]);

  return (
    <section className="cine" onClick={() => setShot((s) => s + 1)}>
      {caseDef.openingShots.map((s, i) => (
        <div key={s.artKey} className={`cine-shot kb-${i % 3} ${i === shot ? 'on' : ''} ${i < shot ? 'past' : ''}`}>
          <img src={art(s.artKey)} alt="" draggable={false} />
        </div>
      ))}
      <div className="cine-bars" />
      <div className="snowfall" aria-hidden="true">
        {Array.from({ length: 40 }).map((_, i) => (
          <i key={i} style={{ '--x': `${(i * 29) % 100}%`, '--d': `${5 + (i % 6)}s`, '--delay': `${-(i % 8)}s`, '--s': `${2 + (i % 3)}px` } as React.CSSProperties} />
        ))}
      </div>
      <div className="cine-caption" key={shot}>
        {shot === 0 && <div className="cine-era">{caseDef.eraLine}</div>}
        {shot === total - 1 && <div className="cine-title">{caseDef.title}</div>}
        <p>{caseDef.openingShots[Math.min(shot, total - 1)].caption}</p>
      </div>
      <button className="cine-skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>跳过</button>
      <div className="cine-progress">
        {caseDef.openingShots.map((_, i) => <i key={i} className={i <= shot ? 'on' : ''} />)}
      </div>
    </section>
  );
};
