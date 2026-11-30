import React from 'react';

/**
 * 羅生門徽标：朱砂印框内一座重檐宫门剪影，门缝透出烛光（不用文字）
 */
export const Emblem: React.FC<{ size?: number; className?: string }> = ({ size = 36, className }) => (
  <svg className={`emblem ${className ?? ''}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <defs>
      <radialGradient id="emblem-glow" cx="50%" cy="72%" r="40%">
        <stop offset="0%" stopColor="#ffd88a" />
        <stop offset="100%" stopColor="#ff9a3c" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect x="2.5" y="2.5" width="43" height="43" rx="5" fill="rgba(198,59,43,0.12)" stroke="#c63b2b" strokeWidth="2.5" />
    {/* 上层屋檐 */}
    <path d="M10 17 Q24 9 38 17 L35 18.6 Q24 13.4 13 18.6 Z" fill="#c63b2b" />
    <rect x="15" y="18.4" width="18" height="3" fill="#c63b2b" />
    {/* 下层屋檐 */}
    <path d="M7 25 Q24 17.5 41 25 L37.6 26.8 Q24 21.6 10.4 26.8 Z" fill="#c63b2b" />
    {/* 立柱 */}
    <rect x="13" y="26.5" width="2.6" height="13" fill="#c63b2b" />
    <rect x="32.4" y="26.5" width="2.6" height="13" fill="#c63b2b" />
    {/* 半掩的门与烛光 */}
    <circle cx="24" cy="34" r="9" fill="url(#emblem-glow)" opacity="0.55" />
    <rect x="17.6" y="27.5" width="5.6" height="12" fill="#c63b2b" />
    <rect x="25.6" y="27.5" width="4.8" height="12" fill="#c63b2b" />
    <rect x="23.2" y="27.5" width="2.4" height="12" fill="#ffd88a" />
    {/* 台阶 */}
    <rect x="10" y="39.6" width="28" height="2.2" fill="#c63b2b" />
  </svg>
);
