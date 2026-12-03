import React from 'react';
import type { WeatherTheme } from '../engine/types';

interface Props {
  theme?: WeatherTheme;
  dense?: boolean;
}

/** 黄金分割低差异准随机（0~1），彻底消除线性取模公因子导致的粒子聚拢成条纹 */
export function weatherRatio(index: number, seed = 0.173): number {
  const raw = (index + 1) * 0.6180339887498949 + seed;
  return raw - Math.floor(raw);
}

/** 按索引生成确定性、无周期条纹的区间值 */
export function weatherRange(index: number, min: number, max: number, seed: number): number {
  return min + weatherRatio(index, seed) * (max - min);
}

/** 一卷一天气特效层（纯 CSS 轻量渲染，零主线程开销） */
export const WeatherOverlay: React.FC<Props> = ({ theme = 'snow', dense = false }) => {
  if (theme === 'dawn-mist') {
    const mistBands = dense ? 7 : 5;
    const motes = dense ? 24 : 18;
    return (
      <div className="weather weather-dawn-mist" aria-hidden="true">
        {Array.from({ length: mistBands }).map((_, i) => (
          <span
            key={`m-${i}`}
            className="mist-band"
            style={{
              '--y': `${(10 + (i / mistBands) * 76).toFixed(1)}%`,
              '--d': `${weatherRange(i, 20, 38, 0.19).toFixed(1)}s`,
              '--delay': `${(-weatherRange(i, 0, 22, 0.47)).toFixed(1)}s`,
              '--h': `${weatherRange(i, 18, 32, 0.63).toFixed(1)}%`,
              '--o': `${weatherRange(i, 0.13, 0.25, 0.81).toFixed(2)}`,
            } as React.CSSProperties}
          />
        ))}
        {Array.from({ length: motes }).map((_, i) => (
          <i
            key={`p-${i}`}
            style={{
              '--x': `${weatherRange(i, 2, 98, 0.11).toFixed(2)}%`,
              '--y': `${weatherRange(i, 6, 88, 0.37).toFixed(2)}%`,
              '--d': `${weatherRange(i, 8, 19, 0.53).toFixed(2)}s`,
              '--delay': `${(-weatherRange(i, 0, 12, 0.79)).toFixed(2)}s`,
              '--s': `${weatherRange(i, 2, 4.5, 0.23).toFixed(1)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'heat-dust') {
    const count = dense ? 40 : 32;
    return (
      <div className="weather weather-heat-dust" aria-hidden="true">
        <div className="heat-haze" />
        {Array.from({ length: count }).map((_, i) => (
          <i
            key={i}
            style={{
              '--x': `${weatherRange(i, 0, 102, 0.13).toFixed(2)}%`,
              '--y': `${weatherRange(i, 6, 94, 0.41).toFixed(2)}%`,
              '--d': `${weatherRange(i, 5.5, 13.5, 0.67).toFixed(2)}s`,
              '--delay': `${(-weatherRange(i, 0, 12, 0.89)).toFixed(2)}s`,
              '--s': `${weatherRange(i, 2, 5, 0.31).toFixed(1)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'rain') {
    const count = dense ? 60 : 48;
    return (
      <div className="weather weather-rain" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
          <i
            key={i}
            style={{
              '--x': `${weatherRange(i, -4, 106, 0.17).toFixed(2)}%`,
              '--d': `${weatherRange(i, 0.68, 1.48, 0.43).toFixed(2)}s`,
              '--delay': `${(-weatherRange(i, 0, 1.8, 0.71)).toFixed(2)}s`,
              '--len': `${weatherRange(i, 16, 40, 0.29).toFixed(0)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'autumn-rain') {
    const drops = dense ? 44 : 36;
    const leaves = dense ? 12 : 8;
    return (
      <div className="weather weather-autumn-rain" aria-hidden="true">
        {Array.from({ length: drops }).map((_, i) => (
          <i
            key={`r-${i}`}
            className="rain-drop"
            style={{
              '--x': `${weatherRange(i, -3, 105, 0.19).toFixed(2)}%`,
              '--d': `${weatherRange(i, 0.95, 1.85, 0.47).toFixed(2)}s`,
              '--delay': `${(-weatherRange(i, 0, 2.2, 0.73)).toFixed(2)}s`,
              '--len': `${weatherRange(i, 13, 30, 0.31).toFixed(0)}px`,
            } as React.CSSProperties}
          />
        ))}
        {Array.from({ length: leaves }).map((_, i) => (
          <b
            key={`l-${i}`}
            className="autumn-leaf"
            style={{
              '--x': `${weatherRange(i, 4, 98, 0.23).toFixed(2)}%`,
              '--d': `${weatherRange(i, 7.5, 14.5, 0.59).toFixed(2)}s`,
              '--delay': `${(-weatherRange(i, 0, 12, 0.83)).toFixed(2)}s`,
              '--s': `${weatherRange(i, 6, 11, 0.37).toFixed(1)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'sleet') {
    const drops = dense ? 36 : 28;
    const flakes = dense ? 26 : 18;
    return (
      <div className="weather weather-sleet" aria-hidden="true">
        {Array.from({ length: drops }).map((_, i) => (
          <i
            key={`r-${i}`}
            className="sleet-drop"
            style={{
              '--x': `${weatherRange(i, -4, 108, 0.13).toFixed(2)}%`,
              '--d': `${weatherRange(i, 0.82, 1.55, 0.41).toFixed(2)}s`,
              '--delay': `${(-weatherRange(i, 0, 1.8, 0.67)).toFixed(2)}s`,
              '--len': `${weatherRange(i, 14, 32, 0.29).toFixed(0)}px`,
            } as React.CSSProperties}
          />
        ))}
        {Array.from({ length: flakes }).map((_, i) => (
          <b
            key={`f-${i}`}
            className="sleet-flake"
            style={{
              '--x': `${weatherRange(i, -2, 104, 0.31).toFixed(2)}%`,
              '--d': `${weatherRange(i, 3.2, 6.8, 0.53).toFixed(2)}s`,
              '--delay': `${(-weatherRange(i, 0, 6.5, 0.79)).toFixed(2)}s`,
              '--s': `${weatherRange(i, 2.2, 4.8, 0.17).toFixed(1)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'blizzard') {
    const count = dense ? 64 : 52;
    return (
      <div className="weather weather-blizzard" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
          <i
            key={i}
            style={{
              '--x': `${weatherRange(i, -6, 114, 0.13).toFixed(2)}%`,
              '--dx': `${weatherRange(i, -250, -120, 0.41).toFixed(0)}px`,
              '--d': `${weatherRange(i, 1.8, 4.3, 0.73).toFixed(2)}s`,
              '--delay': `${(-weatherRange(i, 0, 4.5, 0.29)).toFixed(2)}s`,
              '--s': `${weatherRange(i, 2.2, 5.2, 0.59).toFixed(1)}px`,
              '--o': `${weatherRange(i, 0.52, 0.94, 0.83).toFixed(2)}`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  // 默认 snow（温和冬雪）
  const count = dense ? 44 : 36;
  return (
    <div className="snowfall" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <i
          key={i}
          style={{
            '--x': `${weatherRange(i, -2, 102, 0.17).toFixed(2)}%`,
            '--d': `${weatherRange(i, 5.8, 12.2, 0.43).toFixed(2)}s`,
            '--delay': `${(-weatherRange(i, 0, 11, 0.71)).toFixed(2)}s`,
            '--s': `${weatherRange(i, 2.2, 5.2, 0.29).toFixed(1)}px`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
};
