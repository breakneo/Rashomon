import React from 'react';
import { getRulesForTier } from '../engine/gameReducer';
import { getDifficultyMeta, shouldShowBriefingRules } from '../engine/progression';
import type { CaseDefinition, NpcState } from '../engine/types';
import { Portrait, art } from './Portrait';

export interface BriefingPanelProps {
  caseDef: CaseDefinition;
  npcs: NpcState[];
  onStart: () => void;
}

/** 卷首简报与人物介绍页：仅《烛影斧声》展示玩法说明块，其余正卷与自拟卷聚焦案情背景与人物 */
export const BriefingPanel: React.FC<BriefingPanelProps> = ({ caseDef, npcs, onStart }) => {
  const diffMeta = getDifficultyMeta(caseDef.difficultyTier);
  const tierRules = getRulesForTier(caseDef.difficultyTier);
  const showRules = shouldShowBriefingRules(caseDef.id);

  return (
    <section className="briefing">
      <div className="briefing-meta-row">
        <div className="briefing-role">你是 · {caseDef.playerRole}</div>
        {!caseDef.id.startsWith('custom-') && (
          <span className={`briefing-tier-badge tier-${diffMeta.tier}`} title={diffMeta.desc}>
            {diffMeta.title}
          </span>
        )}
      </div>
      <h2>{caseDef.mission}</h2>
      {caseDef.briefingSummary && (
        <div className="briefing-summary-wrap">
          <p className="briefing-summary">{caseDef.briefingSummary}</p>
        </div>
      )}
      <div className="briefing-section-title">当堂受审证人 · 可当面对质</div>
      <div className="briefing-cast">
        {npcs.map((n) => (
          <div className="cast" key={n.id}>
            <Portrait portraitKey={n.portraitKey} mood="calm" name={n.name} size="md" />
            <div className="cast-meta">
              <strong>{n.name}</strong>
              <span>{n.title}</span>
              <p>{n.shortDesc}</p>
            </div>
          </div>
        ))}
      </div>
      {caseDef.relatedFigures && caseDef.relatedFigures.length > 0 && (
        <>
          <div className="briefing-section-title">案中关联人物</div>
          <div className={`briefing-related count-${caseDef.relatedFigures.length}`}>
            {caseDef.relatedFigures.map((fig) => (
              <div className="rel-card" key={fig.id}>
                <div className="rel-portrait">
                  <img src={art(fig.portraitKey)} alt={fig.name} draggable={false} />
                </div>
                <div className="rel-meta">
                  <div className="rel-head">
                    <strong>{fig.name}</strong>
                    <em className="rel-tag">{fig.relationTag}</em>
                  </div>
                  <span className="rel-title">{fig.title}</span>
                  <p className="rel-bio">{fig.bio}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {showRules && (
        <div className="briefing-rules">
          <div>
            <b>怎么问</b>
            找出两处对不上的说法（证词与证词，或证词与物证），选中后按“对质”。抓住真破绽，对方只能改口。
          </div>
          <div>
            <b>烛火</b>
            {tierRules.missCandleCost > 1
              ? `一夜 ${caseDef.candles} 支，每次对质烧一支；拿不相干的两件事去问，会白白多烧一支。烛尽便要落笔。`
              : `一夜 ${caseDef.candles} 支，每次对质皆烧一支，纵使一时问偏亦不增耗。烛尽便要落笔。`}
          </div>
          <div>
            <b>破绽</b>
            口供里的漏洞，满 {tierRules.confessAt} 会彻底失守、吐露实情。
          </div>
          <div>
            <b>口风</b>
            对方捂嘴不松的程度。问非所问会让口风{tierRules.missGuardGain <= 6 ? '微升' : '更紧'}，满{' '}
            {tierRules.lockAt} 便闭口不言；被同伙当面指认会骤松，跌至 {tierRules.secretUnlockAt}{' '}
            以下会为自保交出藏着的东西。
          </div>
        </div>
      )}
      <button className="btn-primary btn-lg" onClick={onStart}>
        开始勘问
      </button>
    </section>
  );
};
