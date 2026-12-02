import React from 'react';
import { ALL_CASE_CATALOG, getCaseById } from '../cases';
import { art } from './Portrait';
import { Emblem } from './Emblem';
import { WeatherOverlay } from './WeatherOverlay';

interface Props {
  selectedCaseId: string;
  onSelectCase: (caseId: string) => void;
  onStart: (caseId?: string) => void;
  onHistory: () => void;
}

/** 首页：全幅暗金主视觉，支持在首页自由切换全部已开放卷宗 */
export const HomeCover: React.FC<Props> = ({
  selectedCaseId,
  onSelectCase,
  onStart,
  onHistory,
}) => {
  const isCase1 = selectedCaseId === 'zhuying-fusheng';
  const activeCase = getCaseById(selectedCaseId);
  const coverKey = isCase1 ? 'cover_desktop' : activeCase.backdropKey || 'cover_desktop';
  return (
    <section className="home">
      <picture className="home-bg">
        {isCase1 && <source media="(max-width: 860px)" srcSet={art('cover_mobile')} />}
        <img src={art(coverKey)} alt="" draggable={false} />
      </picture>
      <div className="home-shade" />
      <WeatherOverlay key={activeCase.id} theme={activeCase.weatherTheme ?? 'snow'} />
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
