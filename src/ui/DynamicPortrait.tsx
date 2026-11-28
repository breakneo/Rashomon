import React from 'react';
import type { EmotionMood } from '../engine/types';

interface DynamicPortraitProps {
  variant: 'scholar' | 'eunuch' | 'guard';
  mood: EmotionMood;
  reacting?: boolean;
  name: string;
}

/**
 * 宋风工笔感动态人物头像组件
 * 根据人物当前情绪状态（calm / guarded / sweating / broken）实时切换眉眼、嘴型、冷汗滴落与呼吸动效。
 */
export const DynamicPortrait: React.FC<DynamicPortraitProps> = ({
  variant,
  mood,
  reacting = false,
  name,
}) => {
  const palette = {
    scholar: { robe: '#5b392b', trim: '#c7954a', hat: '#262321', bg: '#efe4cf' },
    eunuch: { robe: '#355451', trim: '#b79d6b', hat: '#24292b', bg: '#e8ebe3' },
    guard: { robe: '#354154', trim: '#b58d52', hat: '#3d4652', bg: '#e6e8ec' },
  }[variant];

  const skinTone = mood === 'broken' ? '#ede1d4' : mood === 'sweating' ? '#f3e4d0' : '#f4e0c8';
  const moodRing =
    mood === 'broken'
      ? '#b83227'
      : mood === 'sweating'
        ? '#cf6b2e'
        : mood === 'guarded'
          ? '#4b6570'
          : '#c7b595';

  return (
    <div
      className={`portrait-wrap mood-${mood} ${reacting ? 'portrait-react' : ''}`}
      aria-label={`${name}头像`}
      style={{ borderColor: moodRing }}
    >
      <svg viewBox="0 0 96 96" className="portrait-svg" role="img">
        <defs>
          <radialGradient id={`bg-${variant}`} cx="50%" cy="38%" r="65%">
            <stop offset="0%" stopColor="#faf4e6" />
            <stop offset="100%" stopColor={palette.bg} />
          </radialGradient>
        </defs>

        {/* 宣纸团扇底纹 */}
        <rect x="0" y="0" width="96" height="96" fill={`url(#bg-${variant})`} />
        <circle
          cx="48"
          cy="48"
          r="42"
          fill="none"
          stroke={moodRing}
          strokeOpacity="0.28"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* 破防裂纹暗纹 */}
        {mood === 'broken' && (
          <path
            d="M12 18 L24 30 L19 42 M84 22 L73 34 L79 44"
            stroke="#b83227"
            strokeWidth="1.4"
            strokeOpacity="0.55"
            fill="none"
          />
        )}

        {/* 呼吸主体组 */}
        <g className="portrait-breath">
          {/* 肩部与宋代官服/甲胄 */}
          <path d="M16 96 C18 72 30 66 48 66 C66 66 78 72 80 96 Z" fill={palette.robe} />
          <path d="M37 67 L48 80 L59 67" fill="none" stroke={palette.trim} strokeWidth="2.4" />
          {variant === 'guard' && (
            <>
              <path d="M24 77 L34 73 L33 88 L22 90 Z" fill="#6d7682" opacity="0.8" />
              <path d="M72 77 L62 73 L63 88 L74 90 Z" fill="#6d7682" opacity="0.8" />
            </>
          )}

          {/* 颈部 */}
          <rect x="42" y="57" width="12" height="12" rx="4" fill="#e6cca9" />

          {/* 头部轮廓 */}
          <ellipse cx="48" cy="45" rx="18" ry="20" fill={skinTone} stroke="#3c3128" strokeWidth="1.4" />

          {/* 双耳 */}
          <ellipse cx="30" cy="46" rx="2.6" ry="4.5" fill={skinTone} stroke="#3c3128" strokeWidth="1.2" />
          <ellipse cx="66" cy="46" rx="2.6" ry="4.5" fill={skinTone} stroke="#3c3128" strokeWidth="1.2" />

          {/* 宋代特征头冠/发髻 */}
          {variant === 'scholar' && (
            <g>
              {/* 宋代展脚幞头 */}
              <path d="M29 35 C30 22 38 18 48 18 C58 18 66 22 67 35 Z" fill={palette.hat} />
              <rect x="6" y="29" width="25" height="3.2" rx="1.5" fill={palette.hat} />
              <rect x="65" y="29" width="25" height="3.2" rx="1.5" fill={palette.hat} />
              <path d="M31 34 Q48 30 65 34" fill="none" stroke={palette.trim} strokeWidth="1.4" />
            </g>
          )}
          {variant === 'eunuch' && (
            <g>
              {/* 内侍软角小帽 */}
              <path d="M30 35 C31 23 39 19 48 19 C57 19 65 23 66 35 Z" fill={palette.hat} />
              <path d="M30 33 Q48 28 66 33" fill="none" stroke={palette.trim} strokeWidth="1.6" />
              <circle cx="48" cy="25" r="2.6" fill={palette.trim} />
            </g>
          )}
          {variant === 'guard' && (
            <g>
              {/* 宋代兜鍪头盔 */}
              <path d="M27 37 C28 21 37 16 48 16 C59 16 68 21 69 37 Z" fill={palette.hat} stroke="#232930" strokeWidth="1.3" />
              <path d="M48 11 L48 17" stroke="#b83227" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M28 36 Q48 31 68 36" fill="none" stroke={palette.trim} strokeWidth="2" />
            </g>
          )}

          {/* 眉部：随情绪实时变形 */}
          {mood === 'calm' && (
            <g stroke="#2a221b" strokeWidth="1.8" strokeLinecap="round" fill="none">
              <path d="M36 40 Q40 38 44 40" />
              <path d="M52 40 Q56 38 60 40" />
            </g>
          )}
          {mood === 'guarded' && (
            <g stroke="#221b16" strokeWidth="2.1" strokeLinecap="round" fill="none">
              <path d="M35 39 L44 41.5" />
              <path d="M61 39 L52 41.5" />
            </g>
          )}
          {mood === 'sweating' && (
            <g stroke="#2a1f19" strokeWidth="2" strokeLinecap="round" fill="none">
              <path d="M36 41.5 Q40 38.5 44 39" />
              <path d="M60 41.5 Q56 38.5 52 39" />
            </g>
          )}
          {mood === 'broken' && (
            <g stroke="#6b1d17" strokeWidth="2.1" strokeLinecap="round" fill="none">
              <path d="M35 42.5 L44 38" />
              <path d="M61 42.5 L52 38" />
            </g>
          )}

          {/* 眼部：带自然眨眼动画 + 情绪眼神差异 */}
          <g className="portrait-eyes">
            {mood === 'guarded' ? (
              <>
                <ellipse cx="40" cy="45" rx="3.4" ry="1.8" fill="#fff" stroke="#2a221b" strokeWidth="1" />
                <ellipse cx="56" cy="45" rx="3.4" ry="1.8" fill="#fff" stroke="#2a221b" strokeWidth="1" />
                <circle cx="41.2" cy="45" r="1.4" fill="#1b1613" />
                <circle cx="57.2" cy="45" r="1.4" fill="#1b1613" />
              </>
            ) : mood === 'broken' ? (
              <>
                <circle cx="40" cy="45.5" r="3.4" fill="#fff" stroke="#2a221b" strokeWidth="1.1" />
                <circle cx="56" cy="45.5" r="3.4" fill="#fff" stroke="#2a221b" strokeWidth="1.1" />
                <circle cx="40" cy="46.2" r="1.1" fill="#1b1613" />
                <circle cx="56" cy="46.2" r="1.1" fill="#1b1613" />
              </>
            ) : (
              <>
                <ellipse cx="40" cy="45" rx="3.2" ry="2.4" fill="#fff" stroke="#2a221b" strokeWidth="1" />
                <ellipse cx="56" cy="45" rx="3.2" ry="2.4" fill="#fff" stroke="#2a221b" strokeWidth="1" />
                <circle cx="40" cy="45" r={mood === 'sweating' ? 1.2 : 1.7} fill="#1b1613" />
                <circle cx="56" cy="45" r={mood === 'sweating' ? 1.2 : 1.7} fill="#1b1613" />
              </>
            )}
          </g>

          {/* 鼻与胡须（区分文臣/内侍/武将） */}
          <path d="M48 46 L47 51 L49.5 51.5" fill="none" stroke="#8a6c50" strokeWidth="1.1" strokeLinecap="round" />
          {variant === 'scholar' && (
            <path d="M41 55 Q48 53 55 55 M46 61 L48 64 L50 61" fill="none" stroke="#302822" strokeWidth="1.3" strokeLinecap="round" />
          )}
          {variant === 'guard' && (
            <path d="M42 54 Q48 52 54 54" fill="none" stroke="#302822" strokeWidth="1.5" strokeLinecap="round" />
          )}

          {/* 嘴部：随情绪变化 */}
          {mood === 'calm' && (
            <path d="M44 56.5 Q48 58.2 52 56.5" fill="none" stroke="#5c362c" strokeWidth="1.4" strokeLinecap="round" />
          )}
          {mood === 'guarded' && (
            <path d="M43.5 57 L52.5 56.8" fill="none" stroke="#4a2c24" strokeWidth="1.6" strokeLinecap="round" />
          )}
          {mood === 'sweating' && (
            <path d="M43.5 57.8 Q46 56 48 57.5 Q50 59 52.5 57.2" fill="none" stroke="#6b2f26" strokeWidth="1.5" strokeLinecap="round" />
          )}
          {mood === 'broken' && (
            <ellipse cx="48" cy="57.8" rx="3.4" ry="2.2" fill="#59221d" />
          )}

          {/* 动态冷汗滴落（心虚/破防时出现） */}
          {(mood === 'sweating' || mood === 'broken') && (
            <path
              className="portrait-sweat"
              d="M61 36 C61 36 63.6 39.8 63.6 41.5 A2.6 2.6 0 1 1 58.4 41.5 C58.4 39.8 61 36 61 36 Z"
              fill="#6fb2cc"
              stroke="#3a768d"
              strokeWidth="0.7"
            />
          )}
        </g>
      </svg>
    </div>
  );
};
