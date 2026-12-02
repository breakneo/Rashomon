import React from 'react';
import type { WeatherTheme } from '../engine/types';

interface Props {
  theme?: WeatherTheme;
  dense?: boolean;
}

/** 一卷一天气特效层（纯 CSS 轻量渲染，零主线程开销） */
export const WeatherOverlay: React.FC<Props> = ({ theme = 'snow', dense = false }) => {
  if (theme === 'dawn-mist') {
    const mistBands = dense ? 7 : 5;
    const motes = dense ? 22 : 16;
    return (
      <div className="weather weather-dawn-mist" aria-hidden="true">
        {Array.from({ length: mistBands }).map((_, i) => (
          <span
            key={`m-${i}`}
            className="mist-band"
            style={{
              '--y': `${12 + i * 14}%`,
              '--d': `${22 + (i % 4) * 7}s`,
              '--delay': `${-i * 4.5}s`,
              '--h': `${18 + (i % 3) * 8}%`,
              '--o': `${0.14 + (i % 3) * 0.05}`,
            } as React.CSSProperties}
          />
        ))}
        {Array.from({ length: motes }).map((_, i) => (
          <i
            key={`p-${i}`}
            style={{
              '--x': `${(i * 31 + 7) % 100}%`,
              '--y': `${(i * 23 + 11) % 85}%`,
              '--d': `${9 + (i % 6) * 2}s`,
              '--delay': `${-(i % 9)}s`,
              '--s': `${2 + (i % 3)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'heat-dust') {
    const count = dense ? 38 : 30;
    return (
      <div className="weather weather-heat-dust" aria-hidden="true">
        <div className="heat-haze" />
        {Array.from({ length: count }).map((_, i) => (
          <i
            key={i}
            style={{
              '--x': `${(i * 29) % 100}%`,
              '--y': `${(i * 19 + 8) % 92}%`,
              '--d': `${6 + (i % 6) * 1.4}s`,
              '--delay': `${-(i % 10) * 0.9}s`,
              '--s': `${2 + (i % 4)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'rain') {
    const count = dense ? 56 : 46;
    return (
      <div className="weather weather-rain" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
          <i
            key={i}
            style={{
              '--x': `${(i * 23 + 3) % 106 - 3}%`,
              '--d': `${0.75 + (i % 6) * 0.14}s`,
              '--delay': `${-(i % 12) * 0.17}s`,
              '--len': `${18 + (i % 5) * 6}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'autumn-rain') {
    const drops = dense ? 42 : 34;
    const leaves = dense ? 10 : 7;
    return (
      <div className="weather weather-autumn-rain" aria-hidden="true">
        {Array.from({ length: drops }).map((_, i) => (
          <i
            key={`r-${i}`}
            className="rain-drop"
            style={{
              '--x': `${(i * 27 + 5) % 104 - 2}%`,
              '--d': `${1.05 + (i % 5) * 0.18}s`,
              '--delay': `${-(i % 10) * 0.22}s`,
              '--len': `${14 + (i % 4) * 5}px`,
            } as React.CSSProperties}
          />
        ))}
        {Array.from({ length: leaves }).map((_, i) => (
          <b
            key={`l-${i}`}
            className="autumn-leaf"
            style={{
              '--x': `${(i * 17 + 9) % 96}%`,
              '--d': `${8 + (i % 4) * 2.2}s`,
              '--delay': `${-(i % 7) * 1.3}s`,
              '--s': `${6 + (i % 3) * 2}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'sleet') {
    const drops = dense ? 34 : 26;
    const flakes = dense ? 22 : 16;
    return (
      <div className="weather weather-sleet" aria-hidden="true">
        {Array.from({ length: drops }).map((_, i) => (
          <i
            key={`r-${i}`}
            className="sleet-drop"
            style={{
              '--x': `${(i * 31 + 2) % 108 - 4}%`,
              '--d': `${0.9 + (i % 5) * 0.15}s`,
              '--delay': `${-(i % 9) * 0.18}s`,
              '--len': `${15 + (i % 4) * 5}px`,
            } as React.CSSProperties}
          />
        ))}
        {Array.from({ length: flakes }).map((_, i) => (
          <b
            key={`f-${i}`}
            className="sleet-flake"
            style={{
              '--x': `${(i * 37 + 11) % 100}%`,
              '--d': `${3.8 + (i % 5) * 0.8}s`,
              '--delay': `${-(i % 8) * 0.6}s`,
              '--s': `${2 + (i % 3)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'blizzard') {
    const count = dense ? 56 : 46;
    return (
      <div className="weather weather-blizzard" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
          <i
            key={i}
            style={{
              '--x': `${(i * 29 + 5) % 116 - 4}%`,
              '--d': `${2.1 + (i % 6) * 0.45}s`,
              '--delay': `${-(i % 10) * 0.35}s`,
              '--s': `${2 + (i % 4)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  // 默认 snow（温和冬雪）
  const count = dense ? 40 : 36;
  return (
    <div className="snowfall" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <i
          key={i}
          style={{
            '--x': `${(i * 37) % 100}%`,
            '--d': `${6 + (i % 7)}s`,
            '--delay': `${-(i % 9)}s`,
            '--s': `${2 + (i % 4)}px`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
};
