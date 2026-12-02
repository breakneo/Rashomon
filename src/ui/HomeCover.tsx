import React from 'react';
import { ALL_CASE_CATALOG, getCaseById } from '../cases';
import { isCaseUnlocked } from '../engine/progression';
import { art } from './Portrait';
import { Emblem } from './Emblem';

interface Props {
  selectedCaseId: string;
  unlockedOtherCases: boolean;
  lockNotice?: string;
  onSelectCase: (caseId: string) => void;
  onStart: (caseId?: string) => void;
  onHistory: () => void;
}

/** 首页：全幅暗金主视觉，新玩家需先通关卷宗壹《烛影斧声》后解锁全部卷宗 */
export const HomeCover: React.FC<Props> = ({
  selectedCaseId,
  unlockedOtherCases,
  lockNotice,
  onSelectCase,
  onStart,
  onHistory,
}) => {
  const isCase1 = selectedCaseId === 'zhuying-fusheng';
  const coverKey = isCase1 ? 'cover_desktop' : getCaseById(selectedCaseId).backdropKey || 'cover_desktop';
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
        {lockNotice && <p className="home-lock-notice" role="status">{lockNotice}</p>}
        <ul className="home-cases">
          {ALL_CASE_CATALOG.map((c) => {
            const lockedByOrder = c.playable && !isCaseUnlocked(c.id, unlockedOtherCases);
            const canSelect = c.playable && !lockedByOrder;
            const active = canSelect && c.id === selectedCaseId;
            return (
              <li
                key={c.id}
                className={`${canSelect ? 'playable' : ''} ${lockedByOrder ? 'locked-case' : ''} ${active ? 'on' : ''} ${c.custom ? 'custom' : ''}`}
                role={c.playable ? 'button' : undefined}
                tabIndex={c.playable ? 0 : undefined}
                aria-pressed={canSelect ? active : undefined}
                aria-disabled={lockedByOrder || undefined}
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
                <em>{!c.playable ? '敬请期待' : lockedByOrder ? '先通卷宗壹解锁' : c.eraTag}</em>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
