import React, { useCallback, useEffect, useState } from 'react';
import type { CaseDefinition } from '../engine/types';
import { art } from './Portrait';

/** 开场动画：三个镜头推拉（Ken Burns）+ 交叉淡化 + 飘雪 + 字幕上浮，全程由玩家手动点击推进 */
export const OpeningCinematic: React.FC<{ caseDef: CaseDefinition; onDone: () => void }> = ({ caseDef, onDone }) => {
  const [shot, setShot] = useState(0);
  const total = caseDef.openingShots.length;

  const advance = useCallback(() => {
    if (shot + 1 >= total) {
      onDone();
    } else {
      setShot((s) => s + 1);
    }
  }, [shot, total, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault();
        advance();
      } else if (e.key === 'Escape') {
        onDone();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, onDone]);

  const isLast = shot >= total - 1;

  return (
    <section className="cine" onClick={advance} role="button" tabIndex={0} aria-label={isLast ? '点击进入案卷' : '点击查看下一幕'}>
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
        {isLast && <div className="cine-title">{caseDef.title}</div>}
        <p>{caseDef.openingShots[Math.min(shot, total - 1)].caption}</p>
        <div className="cine-tap-hint">{isLast ? '点击屏幕进入案卷' : `点击屏幕继续（${shot + 1} / ${total}）`}</div>
      </div>
      <button type="button" className="cine-skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>跳过</button>
      <div className="cine-progress">
        {caseDef.openingShots.map((_, i) => <i key={i} className={i <= shot ? 'on' : ''} />)}
      </div>
    </section>
  );
};
