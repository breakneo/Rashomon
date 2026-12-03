import React, { useMemo } from 'react';
import type { WeatherTheme } from '../engine/types';

interface Props {
  theme?: WeatherTheme;
  dense?: boolean;
}

export interface WeatherParticleSpec {
  x: number;
  y: number;
  d: number;
  delay: number;
  size: number;
  len: number;
  dx: number;
  opacity: number;
}

/**
 * Mulberry32 确定性独立伪随机数生成器
 * 每个粒子的位置、速度、延迟、大小、飘移均从独立随机数流依次抽取，
 * 彻底消除 x 与 delay/duration 相关性导致的“一行一行/斜线队列”人工感。
 */
export function createWeatherRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randBetween(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

/** 分层抖动 + Fisher-Yates 洗牌：既保证屏幕左中右均匀无空洞，又彻底打断索引与时间的任何相关性 */
function buildStratifiedAxis(rng: () => number, count: number, min: number, max: number): number[] {
  const step = (max - min) / Math.max(1, count);
  const arr = Array.from({ length: count }, (_, i) => min + (i + rng()) * step);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const THEME_SEED: Record<WeatherTheme, number> = {
  snow: 0x1a9f7c31,
  blizzard: 0x29e5b4d7,
  sleet: 0x3f8291a5,
  rain: 0x4c1d76e9,
  'autumn-rain': 0x57b3a91d,
  'heat-dust': 0x68e4c23b,
  'dawn-mist': 0x7a95f103,
};

/** 生成指定天气主题的独立随机粒子配置（供渲染与统计分布单测共用） */
export function buildWeatherParticles(theme: WeatherTheme, count: number, salt = 0): WeatherParticleSpec[] {
  const rng = createWeatherRng((THEME_SEED[theme] ?? 0x12345678) ^ Math.imul(salt + 1, 0x9e3779b1));
  const xSpan: Record<WeatherTheme, [number, number]> = {
    snow: [-2, 102],
    blizzard: [-6, 118],
    rain: [-4, 108],
    'autumn-rain': [-4, 106],
    sleet: [-4, 110],
    'heat-dust': [0, 104],
    'dawn-mist': [2, 98],
  };
  const [minX, maxX] = xSpan[theme] ?? [-2, 102];
  const xs = buildStratifiedAxis(rng, count, minX, maxX);
  const list: WeatherParticleSpec[] = [];
  for (let i = 0; i < count; i++) {
    const x = xs[i];
    if (theme === 'blizzard') {
      const d = randBetween(rng, 1.9, 4.9);
      list.push({
        x,
        y: 0,
        d,
        delay: -randBetween(rng, 0, d * 1.4),
        size: randBetween(rng, 2, 5.5),
        len: 0,
        dx: randBetween(rng, -290, -110),
        opacity: randBetween(rng, 0.45, 0.94),
      });
    } else if (theme === 'rain') {
      const d = randBetween(rng, 0.62, 1.45);
      list.push({
        x,
        y: 0,
        d,
        delay: -randBetween(rng, 0, d * 1.6),
        size: 1.4,
        len: randBetween(rng, 15, 42),
        dx: randBetween(rng, -130, -85),
        opacity: randBetween(rng, 0.45, 0.88),
      });
    } else if (theme === 'autumn-rain') {
      const d = randBetween(rng, 0.92, 1.9);
      list.push({
        x,
        y: 0,
        d,
        delay: -randBetween(rng, 0, d * 1.5),
        size: randBetween(rng, 6, 11.5),
        len: randBetween(rng, 13, 32),
        dx: randBetween(rng, -115, -65),
        opacity: randBetween(rng, 0.4, 0.85),
      });
    } else if (theme === 'sleet') {
      const d = randBetween(rng, 0.8, 1.65);
      list.push({
        x,
        y: 0,
        d,
        delay: -randBetween(rng, 0, d * 1.6),
        size: randBetween(rng, 2, 5),
        len: randBetween(rng, 14, 34),
        dx: randBetween(rng, -155, -80),
        opacity: randBetween(rng, 0.5, 0.9),
      });
    } else if (theme === 'heat-dust') {
      const d = randBetween(rng, 5.2, 14.2);
      list.push({
        x,
        y: randBetween(rng, 4, 96),
        d,
        delay: -randBetween(rng, 0, d),
        size: randBetween(rng, 1.8, 5.2),
        len: 0,
        dx: 0,
        opacity: randBetween(rng, 0.4, 0.85),
      });
    } else if (theme === 'dawn-mist') {
      const d = randBetween(rng, 7.5, 20);
      list.push({
        x,
        y: randBetween(rng, 5, 92),
        d,
        delay: -randBetween(rng, 0, d),
        size: randBetween(rng, 2, 4.8),
        len: 0,
        dx: 0,
        opacity: randBetween(rng, 0.25, 0.65),
      });
    } else {
      // 默认 snow（温和自然飘雪：保留原版轻盈舒展质感，独立随机打散）
      const d = randBetween(rng, 5.8, 13.5);
      list.push({
        x,
        y: 0,
        d,
        delay: -randBetween(rng, 0, d * 1.25),
        size: randBetween(rng, 2, 5.4),
        len: 0,
        dx: randBetween(rng, -68, 22),
        opacity: randBetween(rng, 0.45, 0.92),
      });
    }
  }
  return list;
}

/** 一卷一天气特效层（纯 CSS 轻量渲染，独立随机分布，零主线程开销） */
export const WeatherOverlay: React.FC<Props> = ({ theme = 'snow', dense = false }) => {
  const specs = useMemo(() => {
    if (theme === 'dawn-mist') {
      const rng = createWeatherRng(THEME_SEED['dawn-mist'] ^ 0x55aa);
      const mistCount = dense ? 7 : 5;
      const bands = Array.from({ length: mistCount }, (_, i) => ({
        y: (8 + (i / mistCount) * 78 + randBetween(rng, -4, 4)).toFixed(1),
        d: randBetween(rng, 20, 38).toFixed(1),
        delay: (-randBetween(rng, 0, 26)).toFixed(1),
        h: randBetween(rng, 18, 34).toFixed(1),
        o: randBetween(rng, 0.12, 0.24).toFixed(2),
      }));
      return { primary: buildWeatherParticles('dawn-mist', dense ? 24 : 18, 1), secondary: [], bands };
    }
    if (theme === 'autumn-rain') {
      const leavesRng = createWeatherRng(THEME_SEED['autumn-rain'] ^ 0x3377);
      const leafCount = dense ? 12 : 8;
      const leaves = Array.from({ length: leafCount }, () => {
        const d = randBetween(leavesRng, 7.2, 15.5);
        return {
          x: randBetween(leavesRng, 2, 98),
          y: 0,
          d,
          delay: -randBetween(leavesRng, 0, d),
          size: randBetween(leavesRng, 6, 11),
          len: 0,
          dx: 0,
          opacity: randBetween(leavesRng, 0.55, 0.9),
        };
      });
      return { primary: buildWeatherParticles('autumn-rain', dense ? 44 : 36, 1), secondary: leaves, bands: [] };
    }
    if (theme === 'sleet') {
      const flakeRng = createWeatherRng(THEME_SEED.sleet ^ 0x8844);
      const flakeCount = dense ? 26 : 18;
      const flakes = Array.from({ length: flakeCount }, () => {
        const d = randBetween(flakeRng, 3.2, 7.2);
        return {
          x: randBetween(flakeRng, -2, 104),
          y: 0,
          d,
          delay: -randBetween(flakeRng, 0, d * 1.2),
          size: randBetween(flakeRng, 2.2, 5),
          len: 0,
          dx: randBetween(flakeRng, -135, -55),
          opacity: randBetween(flakeRng, 0.5, 0.9),
        };
      });
      return { primary: buildWeatherParticles('sleet', dense ? 36 : 28, 1), secondary: flakes, bands: [] };
    }
    const countMap: Record<WeatherTheme, [number, number]> = {
      snow: [38, 48],
      blizzard: [54, 68],
      rain: [48, 62],
      'heat-dust': [32, 42],
      'autumn-rain': [36, 44],
      sleet: [28, 36],
      'dawn-mist': [18, 24],
    };
    const [base, high] = countMap[theme] ?? [38, 48];
    return { primary: buildWeatherParticles(theme, dense ? high : base, 1), secondary: [], bands: [] };
  }, [theme, dense]);

  if (theme === 'dawn-mist') {
    return (
      <div className="weather weather-dawn-mist" aria-hidden="true">
        {specs.bands.map((b, i) => (
          <span
            key={`m-${i}`}
            className="mist-band"
            style={{
              '--y': `${b.y}%`,
              '--d': `${b.d}s`,
              '--delay': `${b.delay}s`,
              '--h': `${b.h}%`,
              '--o': b.o,
            } as React.CSSProperties}
          />
        ))}
        {specs.primary.map((p, i) => (
          <i
            key={`p-${i}`}
            style={{
              '--x': `${p.x.toFixed(2)}%`,
              '--y': `${p.y.toFixed(2)}%`,
              '--d': `${p.d.toFixed(2)}s`,
              '--delay': `${p.delay.toFixed(2)}s`,
              '--s': `${p.size.toFixed(1)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'heat-dust') {
    return (
      <div className="weather weather-heat-dust" aria-hidden="true">
        <div className="heat-haze" />
        {specs.primary.map((p, i) => (
          <i
            key={i}
            style={{
              '--x': `${p.x.toFixed(2)}%`,
              '--y': `${p.y.toFixed(2)}%`,
              '--d': `${p.d.toFixed(2)}s`,
              '--delay': `${p.delay.toFixed(2)}s`,
              '--s': `${p.size.toFixed(1)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'rain') {
    return (
      <div className="weather weather-rain" aria-hidden="true">
        {specs.primary.map((p, i) => (
          <i
            key={i}
            style={{
              '--x': `${p.x.toFixed(2)}%`,
              '--d': `${p.d.toFixed(2)}s`,
              '--delay': `${p.delay.toFixed(2)}s`,
              '--len': `${p.len.toFixed(0)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'autumn-rain') {
    return (
      <div className="weather weather-autumn-rain" aria-hidden="true">
        {specs.primary.map((p, i) => (
          <i
            key={`r-${i}`}
            className="rain-drop"
            style={{
              '--x': `${p.x.toFixed(2)}%`,
              '--d': `${p.d.toFixed(2)}s`,
              '--delay': `${p.delay.toFixed(2)}s`,
              '--len': `${p.len.toFixed(0)}px`,
            } as React.CSSProperties}
          />
        ))}
        {specs.secondary.map((p, i) => (
          <b
            key={`l-${i}`}
            className="autumn-leaf"
            style={{
              '--x': `${p.x.toFixed(2)}%`,
              '--d': `${p.d.toFixed(2)}s`,
              '--delay': `${p.delay.toFixed(2)}s`,
              '--s': `${p.size.toFixed(1)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'sleet') {
    return (
      <div className="weather weather-sleet" aria-hidden="true">
        {specs.primary.map((p, i) => (
          <i
            key={`r-${i}`}
            className="sleet-drop"
            style={{
              '--x': `${p.x.toFixed(2)}%`,
              '--d': `${p.d.toFixed(2)}s`,
              '--delay': `${p.delay.toFixed(2)}s`,
              '--len': `${p.len.toFixed(0)}px`,
            } as React.CSSProperties}
          />
        ))}
        {specs.secondary.map((p, i) => (
          <b
            key={`f-${i}`}
            className="sleet-flake"
            style={{
              '--x': `${p.x.toFixed(2)}%`,
              '--d': `${p.d.toFixed(2)}s`,
              '--delay': `${p.delay.toFixed(2)}s`,
              '--s': `${p.size.toFixed(1)}px`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  if (theme === 'blizzard') {
    return (
      <div className="weather weather-blizzard" aria-hidden="true">
        {specs.primary.map((p, i) => (
          <i
            key={i}
            style={{
              '--x': `${p.x.toFixed(2)}%`,
              '--dx': `${p.dx.toFixed(0)}px`,
              '--d': `${p.d.toFixed(2)}s`,
              '--delay': `${p.delay.toFixed(2)}s`,
              '--s': `${p.size.toFixed(1)}px`,
              '--o': `${p.opacity.toFixed(2)}`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }

  // 默认 snow（温和自然冬雪）
  return (
    <div className="snowfall" aria-hidden="true">
      {specs.primary.map((p, i) => (
        <i
          key={i}
          style={{
            '--x': `${p.x.toFixed(2)}%`,
            '--dx': `${p.dx.toFixed(0)}px`,
            '--d': `${p.d.toFixed(2)}s`,
            '--delay': `${p.delay.toFixed(2)}s`,
            '--s': `${p.size.toFixed(1)}px`,
            '--o': `${p.opacity.toFixed(2)}`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
};
