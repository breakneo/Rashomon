import React from 'react';
import type { GlossaryItem } from '../engine/types';

/** 正文中自动给称谓/器物加释义（悬停或点按可看） */
export const GlossText: React.FC<{ text: string; glossary: GlossaryItem[] }> = ({ text, glossary }) => {
  const terms = glossary.map((g) => g.term).sort((a, b) => b.length - a.length);
  if (!terms.length) return <>{text}</>;
  const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) => {
        const g = glossary.find((x) => x.term === p);
        return g ? (
          <abbr key={i} className="gloss" title={g.meaning} tabIndex={0} data-tip={g.meaning}>
            {p}
          </abbr>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        );
      })}
    </>
  );
};
