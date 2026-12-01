import React, { useCallback, useEffect, useState } from 'react';
import type { CaseDefinition } from '../engine/types';
import { voiceEngine } from '../audio/voiceEngine';
import { art } from './Portrait';

/** 开场动画：三个镜头推拉（Ken Burns）+ 交叉淡化 + 飘雪 + 字幕上浮 + 旁白配音（不念底部点击提示） */
export const OpeningCinematic: React.FC<{ caseDef: CaseDefinition; onDone: () => void }> = ({ caseDef, onDone }) => {
  const [shot, setShot] = useState(0);
  const total = caseDef.openingShots.length;

  const finish = useCallback(() => {
    voiceEngine.stop();
    onDone();
  }, [onDone]);

  const advance = useCallback(() => {
    voiceEngine.unlock();
    if (shot + 1 >= total) {
      finish();
    } else {
      setShot((s) => s + 1);
    }
  }, [shot, total, finish]);

  useEffect(() => {
    const idx = Math.min(shot, total - 1);
    const caption = caseDef.openingShots[idx]?.caption ?? '';
    if (!caption) return;
    void voiceEngine.speak({
      id: `opening-${caseDef.id}-${idx}`,
      text: caption,
      npcId: 'narrator',
      cutsceneKey: `${caseDef.id}:opening:${idx}`,
    });
  }, [caseDef.id, caseDef.openingShots, shot, total]);

  useEffect(() => () => voiceEngine.stop(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault();
        advance();
      } else if (e.key === 'Escape') {
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, finish]);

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
        <div className="cine-tap-hint">{isLast ? '点击屏幕进入案卷' : '点击屏幕继续'}</div>
      </div>
      <button type="button" className="cine-skip" onClick={(e) => { e.stopPropagation(); finish(); }}>跳过</button>
      <div className="cine-progress">
        {caseDef.openingShots.map((_, i) => <i key={i} className={i <= shot ? 'on' : ''} />)}
      </div>
    </section>
  );
};
