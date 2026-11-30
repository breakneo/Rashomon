import React from 'react';
import { CASE_CATALOG } from '../cases/zhuying';
import { art } from './Portrait';
import { Emblem } from './Emblem';

interface Props {
  onStart: () => void;
  onHistory: () => void;
}

/** 首页：全幅雪夜宫殿主视觉（PC 横版 / 手机竖版自动切换） */
export const HomeCover: React.FC<Props> = ({ onStart, onHistory }) => (
  <section className="home">
    <picture className="home-bg">
      <source media="(max-width: 860px)" srcSet={art('cover_mobile')} />
      <img src={art('cover_desktop')} alt="" draggable={false} />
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
        <button className="btn-primary btn-lg" onClick={onStart}>启 卷</button>
        <button className="btn-ghost" onClick={onHistory}>史料</button>
      </div>
      <ul className="home-cases">
        {CASE_CATALOG.map((c) => (
          <li key={c.id} className={`${c.playable ? 'on' : ''} ${c.custom ? 'custom' : ''}`}>
            <span>{c.orderLabel}</span>
            <strong>{c.title}</strong>
            <em>{c.playable ? c.eraTag : '敬请期待'}</em>
          </li>
        ))}
      </ul>
    </div>
  </section>
);
