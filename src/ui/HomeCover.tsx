import React from 'react';
import { ALL_CASE_CATALOG } from '../cases';
import { art } from './Portrait';
import { Emblem } from './Emblem';

interface Props {
  selectedCaseId: string;
  onSelectCase: (caseId: string) => void;
  onStart: (caseId?: string) => void;
  onHistory: () => void;
}

/** 首页：全幅暗金主视觉，支持在首页直接切换四卷宗（《烛影斧声》《十五贯》《红丸案》《沙丘之谋》） */
export const HomeCover: React.FC<Props> = ({ selectedCaseId, onSelectCase, onStart, onHistory }) => {
  const isCase1 = selectedCaseId === 'zhuying-fusheng';
  const coverKey =
    selectedCaseId === 'shiwuguan'
      ? 'c2_open_1'
      : selectedCaseId === 'hongwan'
        ? 'c3_open_1'
        : selectedCaseId === 'shaqiu-zhimou'
          ? 'c4_open_1'
          : 'cover_desktop';
  return (
    <section className="home">
      <picture className="home-bg">
        {isCase1 && <source media="(max-width: 860px)" srcSet={art('cover_mobile')} />}
        <img src={art(coverKey)} alt="" draggable={false} />
      </picture>
      <div className="home-shade" />
      <div className="snowfall" aria-hidden="true">
        {Array.from({ length: 36 }).map((_, i) => (
          <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${6 + (i % 7)}s`, '--delay': `${-(i % 9)}s`, '--s': `${2 + (i % 4)}px` } as React.CSSProperties} />
        ))}
      </div>
      <div className="home-content">
        <Emblem size={56} className="home-emblem" />
        <h1 className="home-title">羅生門</h1>
        <p className="home-sub">
          一桩旧案，各执一词。<br />
          纸上未必是真相，落笔方成史载。
        </p>
        <div className="home-actions">
          <button className="btn-primary btn-lg" onClick={() => onStart(selectedCaseId)}>启 卷</button>
          <button className="btn-ghost" onClick={onHistory}>史料</button>
        </div>
        <ul className="home-cases">
          {ALL_CASE_CATALOG.map((c) => {
            const active = c.playable && c.id === selectedCaseId;
            return (
              <li
                key={c.id}
                className={`${c.playable ? 'playable' : ''} ${active ? 'on' : ''} ${c.custom ? 'custom' : ''}`}
                role={c.playable ? 'button' : undefined}
                tabIndex={c.playable ? 0 : undefined}
                aria-pressed={c.playable ? active : undefined}
                onClick={() => c.playable && onSelectCase(c.id)}
                onKeyDown={(e) => {
                  if (c.playable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectCase(c.id);
                  }
                }}
              >
                <span>{c.orderLabel}</span>
                <strong>{c.title}</strong>
                <em>{c.playable ? c.eraTag : '敬请期待'}</em>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
