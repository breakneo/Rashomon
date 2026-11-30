import React, { useEffect, useRef, useState } from 'react';
import type { EmotionMood } from '../engine/types';

declare const __ART_VER__: string;
const ART_VER = typeof __ART_VER__ !== 'undefined' ? __ART_VER__ : 'dev';

const MOODS: EmotionMood[] = ['calm', 'guarded', 'sweating', 'broken'];

export const art = (key: string) => `/art/${key}.jpg?v=${ART_VER}`;

interface PortraitProps {
  portraitKey: string;
  mood: EmotionMood;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  reacting?: boolean;
}

/**
 * 写实动态半身像：四种表情叠放，切换时交叉淡化；
 * 常态呼吸起伏 + 轻微摆动，被对质时近景冲击。
 */
export const Portrait: React.FC<PortraitProps> = ({ portraitKey, mood, name, size = 'md', reacting }) => {
  const [pulse, setPulse] = useState(false);
  const prev = useRef(mood);
  useEffect(() => {
    if (prev.current !== mood || reacting) {
      setPulse(true);
      const t = setTimeout(() => setPulse(false), 650);
      prev.current = mood;
      return () => clearTimeout(t);
    }
  }, [mood, reacting]);

  return (
    <div className={`portrait portrait-${size} mood-${mood} ${pulse ? 'portrait-hit' : ''}`} aria-label={`${name}`}>
      <div className="portrait-inner">
        {MOODS.map((m) => (
          <img
            key={m}
            src={art(`${portraitKey}_${m}`)}
            alt=""
            draggable={false}
            className={m === mood ? 'on' : ''}
            loading={m === 'calm' ? 'eager' : 'lazy'}
          />
        ))}
      </div>
      <i className="portrait-vignette" />
    </div>
  );
};
