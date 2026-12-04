import React from 'react';
import type { CandleBurnFxState, CandleUrgencyMeta, WatchInfo } from '../engine/progression';

export interface CandleBarProps {
  candles: number;
  maxCandles: number;
  watchInfo: WatchInfo;
  urgency: CandleUrgencyMeta;
  missCandleCost: number;
  fx: (CandleBurnFxState & { seq: number }) | null;
}

/** 为每支烛火分配错落的动画相位与自然蜡高，杜绝同步机械摆动 */
function getCandleStyleVars(index: number, snuffOrder: number): React.CSSProperties {
  // 采用非共振质数步进，令相邻烛火的外焰、火芯、光晕与飘星完全错峰
  const flameDelay = -(((index * 0.43) % 2.3) + 0.12);
  const coreDelay = -(((index * 0.67 + 0.35) % 1.9) + 0.08);
  const auraDelay = -(((index * 0.89 + 0.5) % 3.1) + 0.15);
  const sparkDelay = -(((index * 1.17 + 0.25) % 3.8) + 0.2);
  const durFactor = 0.88 + ((index * 19) % 7) * 0.045; // 0.88x ~ 1.15x 细微节律差
  const waxHeight = 16 + ((index * 5 + 2) % 4); // 16px ~ 19px 自然燃耗高差
  const dripHeight = 4 + ((index * 7) % 5); // 4px ~ 8px 蜡泪长度
  const leanSign = index % 2 === 0 ? 1 : -1;
  const snuffDelay = snuffOrder >= 0 ? snuffOrder * 130 : 0;

  return {
    '--flame-delay': `${flameDelay.toFixed(2)}s`,
    '--core-delay': `${coreDelay.toFixed(2)}s`,
    '--aura-delay': `${auraDelay.toFixed(2)}s`,
    '--spark-delay': `${sparkDelay.toFixed(2)}s`,
    '--dur-factor': durFactor.toFixed(3),
    '--wax-h': `${waxHeight}px`,
    '--drip-h': `${dripHeight}px`,
    '--lean-sign': String(leanSign),
    '--snuff-delay': `${snuffDelay}ms`,
  } as React.CSSProperties;
}

/** 顶栏动态烛火台：分层摇曳焰芯、断烟余烬、骤燃震颤闪冲与三段式紧迫感递进 */
export const CandleBar: React.FC<CandleBarProps> = ({
  candles,
  maxCandles,
  watchInfo,
  urgency,
  missCandleCost,
  fx,
}) => {
  const isCritical = urgency.level === 'critical';
  const shockClass = fx?.heavyShock ? 'shake-heavy' : fx?.kind === 'miss' ? 'shake-mild' : '';
  const fxKindClass = fx ? `fx-kind-${fx.kind}` : '';

  // 刚熄灭的烛支按从右往左（高索引到低索引）错峰断烟
  const extinguishedDesc = fx ? [...fx.extinguishedIndices].sort((a, b) => b - a) : [];

  return (
    <div
      className={`candles urgency-${urgency.level} ${isCritical ? 'urgent' : ''} ${shockClass} ${fxKindClass}`}
      data-tour="candles"
      data-urgency={urgency.level}
      title={
        missCandleCost > 1
          ? `一夜五更十烛（${watchInfo.phaseText}）：每次对质燃尽一烛；若以不相干之辞强问，恐再耗一烛；回头揭破旧托词则免耗烛火`
          : `一夜五更十烛（${watchInfo.phaseText}）：每次对质燃尽一烛，烛尽便须落笔成卷`
      }
    >
      {fx && fx.kind !== 'free' && (
        <span
          key={`flash-${fx.seq}`}
          className={`candles-flash ${fx.heavyShock ? 'heavy' : 'mild'}`}
          aria-hidden="true"
        />
      )}

      <div className="candle-rack" aria-label={`余烛 ${candles} 支，共 ${maxCandles} 支`}>
        {Array.from({ length: maxCandles }).map((_, i) => {
          const isLit = i < candles;
          const snuffOrder = extinguishedDesc.indexOf(i);
          const isExtinguishing = !isLit && snuffOrder >= 0;
          const unitState = isLit ? 'lit' : isExtinguishing ? 'extinguishing' : 'spent';

          return (
            <span
              key={isExtinguishing && fx ? `c-${i}-ext-${fx.seq}` : `c-${i}`}
              className={`candle-unit ${unitState}`}
              style={getCandleStyleVars(i, snuffOrder)}
              aria-hidden="true"
            >
              {isLit && (
                <>
                  <span className="candle-aura" />
                  <span className="candle-flame">
                    <span className="candle-core" />
                  </span>
                  <span className="candle-spark" />
                </>
              )}
              {isExtinguishing && (
                <>
                  <span className="candle-snuff-flame" />
                  <span className="candle-ember" />
                  <span className="candle-smoke wisp-a" />
                  <span className="candle-smoke wisp-b" />
                </>
              )}
              <span className="candle-wick" />
              <span className="candle-body" />
            </span>
          );
        })}
      </div>

      <div className="candle-meta">
        <b className={`watch-tag urgency-${urgency.level} ${watchInfo.urgent ? 'urgent' : ''}`}>
          {watchInfo.label}
        </b>
        <span className={`candle-count urgency-${urgency.level}`}>
          余烛 <em>{candles}</em>
        </span>
        {urgency.alertBadge && (
          <strong className="candle-alert-pill" role="status">
            {urgency.alertBadge}
          </strong>
        )}
      </div>

      {fx && (
        <em
          key={fx.seq}
          className={`candle-delta kind-${fx.kind} ${fx.heavyShock ? 'heavy' : ''}`}
          role="status"
        >
          {fx.label}
        </em>
      )}
    </div>
  );
};
