import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GlossaryItem } from '../engine/types';

interface TipState {
  term: string;
  meaning: string;
  top?: number;
  bottom?: number;
  left?: number;
}

/** 正文中自动给称谓/器物加释义（悬停或点按弹出，自动避让屏幕边缘防截断） */
export const GlossText: React.FC<{ text: string; glossary: GlossaryItem[] }> = ({ text, glossary }) => {
  const [tip, setTip] = useState<TipState | null>(null);
  const openedAtRef = useRef(0);

  const openTip = (item: GlossaryItem, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mobile = vw <= 860;
    const placeBelow = rect.top < 96;
    openedAtRef.current = Date.now();
    setTip({
      term: item.term,
      meaning: item.meaning,
      top: placeBelow ? rect.bottom + 8 : undefined,
      bottom: placeBelow ? undefined : vh - rect.top + 8,
      left: mobile ? undefined : Math.max(12, Math.min(rect.left + rect.width / 2 - 130, vw - 272)),
    });
  };

  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, { passive: true, capture: true });
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [tip]);

  const terms = glossary.map((g) => g.term).sort((a, b) => b.length - a.length);
  if (!terms.length) return <>{text}</>;
  const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  const parts = text.split(re);

  return (
    <>
      {parts.map((p, i) => {
        const g = glossary.find((x) => x.term === p);
        return g ? (
          <abbr
            key={i}
            className="gloss"
            tabIndex={0}
            role="button"
            aria-label={`${p}：${g.meaning}`}
            onClick={(e) => {
              e.stopPropagation();
              if (tip?.term === g.term && Date.now() - openedAtRef.current > 200) {
                setTip(null);
              } else {
                openTip(g, e.currentTarget);
              }
            }}
            onFocus={(e) => openTip(g, e.currentTarget)}
            onMouseEnter={(e) => {
              if (!window.matchMedia('(hover: none)').matches) openTip(g, e.currentTarget);
            }}
            onMouseLeave={() => {
              if (!window.matchMedia('(hover: none)').matches) setTip(null);
            }}
            onBlur={() => setTip((cur) => (cur?.term === g.term ? null : cur))}
          >
            {p}
          </abbr>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        );
      })}
      {tip &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="gloss-pop"
            role="tooltip"
            style={{ top: tip.top, bottom: tip.bottom, left: tip.left }}
            onClick={(e) => {
              e.stopPropagation();
              setTip(null);
            }}
          >
            <strong>{tip.term}</strong>
            <p>{tip.meaning}</p>
          </div>,
          document.body
        )}
    </>
  );
};
