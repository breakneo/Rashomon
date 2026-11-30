import React, { useState } from 'react';
import type { GameState } from '../engine/types';
import { buildShareText } from '../engine/gameReducer';
import { art } from './Portrait';

/** 结局：插画推镜 + 官印砸下 + 判词逐行 + 逐条对照真相与史书 */
export const EndingScreen: React.FC<{
  state: GameState;
  onReplay: () => void;
  onHome: () => void;
  onHistory: () => void;
}> = ({ state, onReplay, onHome, onHistory }) => {
  const e = state.ending!;
  const { facts } = state.caseDef;
  const [copied, setCopied] = useState(false);
  const share = buildShareText(state);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share);
    } catch {
      /* 剪贴板受限时忽略 */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <section className="ending">
      <div className="ending-hero">
        <img src={art(e.artKey)} alt="" draggable={false} />
        <div className="ending-hero-shade" />
        <div className="ending-stamp">{e.stamp}</div>
        <div className="ending-headline">
          <span>{e.grade}</span>
          <h2>{e.title}</h2>
        </div>
      </div>

      <div className="ending-body">
        <p className="reveal r1">{e.body}</p>
        <p className="reveal r2 ending-after">{e.aftermath}</p>

        <div className="reveal r3 compare">
          <div className="compare-head">
            <h3>你的定稿 · 对照真相与史书</h3>
            <strong>还原 {e.truthCount} / {facts.length}</strong>
          </div>
          <div className="compare-table">
            {facts.map((f) => {
              const pick = f.versions.find((v) => v.id === state.verdictChoices[f.id]);
              const truth = f.versions.find((v) => v.isTruth)!;
              return (
                <div key={f.id} className="compare-row">
                  <div className="cr-q">{f.question}</div>
                  <div className={`cr-mine ${pick?.isTruth ? 'ok' : 'no'}`}>
                    <span>你写下</span>
                    {pick ? pick.text : '存疑'}
                    <i>{pick?.isTruth ? '✓ 与本卷真相一致' : `✗ 本卷真相：${truth.text}`}</i>
                  </div>
                  <ul className="cr-books">
                    {f.history.map((h) => {
                      const rel = h.versionId === null ? 'none' : pick && h.versionId === pick.id ? 'same' : 'diff';
                      return (
                        <li key={h.book} className={`rel-${rel}`}>
                          <b>{h.book}</b>
                          <span>{rel === 'same' ? '相同' : rel === 'diff' ? '不同' : '未载'}</span>
                          <em>{h.note}</em>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        <div className="reveal r4 ending-actions">
          <pre className="share">{share}</pre>
          <div className="ending-btns">
            <button className="btn-primary" onClick={copy}>{copied ? '已复制' : '复制战绩'}</button>
            <button className="btn-ghost" onClick={onReplay}>再勘一局</button>
            <button className="btn-ghost" onClick={onHistory}>史料原文</button>
            <button className="btn-ghost" onClick={onHome}>返回首页</button>
          </div>
        </div>
      </div>
    </section>
  );
};
