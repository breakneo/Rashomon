import React from 'react';
import { CASE_CATALOG } from '../cases/zhuying';
import type { CaseDefinition } from '../engine/types';

interface HomeCoverProps {
  activeCase: CaseDefinition;
  onStartCase: () => void;
  onOpenHistory: () => void;
}

/**
 * 《罗生门》独立游戏首页：PC 横幅 / 手机竖幅双端适配水墨宫门封面 + 卷宗书廊
 */
export const HomeCover: React.FC<HomeCoverProps> = ({
  activeCase,
  onStartCase,
  onOpenHistory,
}) => {
  return (
    <div className="home-wrap">
      <section className="cover-hero">
        {/* PC 端横幅水墨宫门飞雪矢量封面 */}
        <svg
          className="cover-art cover-art-desktop"
          viewBox="0 0 1200 540"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#efe6d3" />
              <stop offset="55%" stopColor="#e5d7bd" />
              <stop offset="100%" stopColor="#d7c5a5" />
            </linearGradient>
            <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f3b659" stopOpacity="0.88" />
              <stop offset="45%" stopColor="#d97b32" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#d97b32" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="scrimLeft" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f5eee0" stopOpacity="0.92" />
              <stop offset="55%" stopColor="#f5eee0" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#f5eee0" stopOpacity="0.06" />
            </linearGradient>
          </defs>

          {/* 暖宣纸天空与远山淡墨 */}
          <rect width="1200" height="540" fill="url(#skyGrad)" />
          <path
            d="M0 360 Q180 260 360 330 T760 285 T1200 320 L1200 540 L0 540 Z"
            fill="#c6bba6"
            opacity="0.45"
          />
          <path
            d="M0 410 Q240 340 480 390 T960 345 T1200 385 L1200 540 L0 540 Z"
            fill="#9e998c"
            opacity="0.34"
          />

          {/* 右侧核心意象：宋代重檐飞檐宫门（罗生门 / 万岁殿剪影） */}
          <g transform="translate(650, 92)">
            {/* 烛火暖光晕 */}
            <circle cx="240" cy="240" r="155" fill="url(#lanternGlow)" />
            {/* 上层歇山顶飞檐 */}
            <path
              d="M55 110 Q240 42 425 110 L398 134 Q240 94 82 134 Z"
              fill="#2e353b"
            />
            <path d="M98 128 L382 128 L370 164 L110 164 Z" fill="#464d52" />
            {/* 下层重檐 */}
            <path
              d="M14 196 Q240 132 466 196 L432 222 Q240 184 48 222 Z"
              fill="#262c31"
            />
            {/* 宫门朱漆廊柱与半掩殿门 */}
            <rect x="86" y="216" width="16" height="190" fill="#6f2820" />
            <rect x="164" y="216" width="14" height="190" fill="#6f2820" />
            <rect x="302" y="216" width="14" height="190" fill="#6f2820" />
            <rect x="378" y="216" width="16" height="190" fill="#6f2820" />
            {/* 殿门缝隙透出的暖烛光 */}
            <rect x="218" y="224" width="44" height="176" fill="#f3c575" opacity="0.72" />
            {/* 烛影晃动剪影 */}
            <path
              className="cover-shadow-sway"
              d="M234 396 L236 310 Q240 296 246 310 L250 396 Z"
              fill="#2b211b"
              opacity="0.55"
            />
            {/* 檐下孤灯 */}
            <line x1="132" y1="216" x2="132" y2="246" stroke="#3a332d" strokeWidth="2" />
            <ellipse cx="132" cy="256" rx="9" ry="12" fill="#e69a3c" stroke="#6f2820" strokeWidth="1.5" />
            <line x1="348" y1="216" x2="348" y2="246" stroke="#3a332d" strokeWidth="2" />
            <ellipse cx="348" cy="256" rx="9" ry="12" fill="#e69a3c" stroke="#6f2820" strokeWidth="1.5" />
            {/* 石阶与积雪 */}
            <rect x="34" y="400" width="412" height="16" rx="2" fill="#8b8375" />
            <rect x="16" y="416" width="448" height="20" rx="2" fill="#777064" />
            <path
              d="M42 400 Q160 392 260 400 T438 398 L438 406 L42 406 Z"
              fill="#faf6ec"
              opacity="0.88"
            />
          </g>

          {/* 飞雪飘落微粒 */}
          <g className="cover-snow" fill="#fffdf7" opacity="0.82">
            <circle cx="180" cy="90" r="2.2" />
            <circle cx="340" cy="150" r="1.8" />
            <circle cx="520" cy="70" r="2.5" />
            <circle cx="690" cy="120" r="2.0" />
            <circle cx="840" cy="80" r="2.6" />
            <circle cx="980" cy="145" r="2.1" />
            <circle cx="1080" cy="95" r="1.8" />
            <circle cx="760" cy="230" r="2.3" />
            <circle cx="920" cy="260" r="1.9" />
            <circle cx="610" cy="290" r="2.1" />
            <circle cx="1040" cy="310" r="2.4" />
            <circle cx="430" cy="240" r="1.6" />
          </g>

          {/* 借鉴 Saltline：仅在文字一侧压柔和阅读幕布，保留画面呼吸感 */}
          <rect width="740" height="540" fill="url(#scrimLeft)" />
        </svg>

        {/* 手机端专属竖幅宋风宫门飞雪封面（宫门居中置顶、孤灯暖光、不裁切） */}
        <svg
          className="cover-art cover-art-mobile"
          viewBox="0 0 430 580"
          preserveAspectRatio="xMidYMin slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="mSkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e242b" />
              <stop offset="34%" stopColor="#343a40" />
              <stop offset="56%" stopColor="#d9ccb4" />
              <stop offset="100%" stopColor="#f5eee0" />
            </linearGradient>
            <radialGradient id="mLantern" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f6bd60" stopOpacity="0.92" />
              <stop offset="50%" stopColor="#d97b32" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#d97b32" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="mBottomFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f5eee0" stopOpacity="0" />
              <stop offset="42%" stopColor="#f5eee0" stopOpacity="0.86" />
              <stop offset="100%" stopColor="#f5eee0" stopOpacity="0.98" />
            </linearGradient>
          </defs>

          <rect width="430" height="580" fill="url(#mSkyGrad)" />

          {/* 墨夜残月与远山 */}
          <circle cx="348" cy="54" r="22" fill="#f7eed7" opacity="0.82" />
          <path d="M0 198 Q110 142 225 178 T430 165 L430 300 L0 300 Z" fill="#2d343b" opacity="0.55" />

          {/* 居中宋代重檐宫门（万岁殿夜雪，位置偏上为文字留足呼吸感） */}
          <g transform="translate(32, 6) scale(0.76)">
            <circle cx="240" cy="215" r="145" fill="url(#mLantern)" />
            <path d="M55 110 Q240 42 425 110 L398 134 Q240 94 82 134 Z" fill="#171b20" />
            <path d="M98 128 L382 128 L370 164 L110 164 Z" fill="#2d333a" />
            <path d="M14 196 Q240 132 466 196 L432 222 Q240 184 48 222 Z" fill="#14181d" />
            {/* 匾额 */}
            <rect x="206" y="138" width="68" height="24" rx="2" fill="#6f2820" stroke="#d4a14c" strokeWidth="1.6" />
            <rect x="86" y="216" width="16" height="170" fill="#7c2b22" />
            <rect x="164" y="216" width="14" height="170" fill="#7c2b22" />
            <rect x="302" y="216" width="14" height="170" fill="#7c2b22" />
            <rect x="378" y="216" width="16" height="170" fill="#7c2b22" />
            {/* 殿门缝暖光与晃动烛影 */}
            <rect x="216" y="220" width="48" height="164" fill="#f7ca77" opacity="0.88" />
            <path
              className="cover-shadow-sway"
              d="M233 384 L236 296 Q240 282 246 296 L250 384 Z"
              fill="#261c16"
              opacity="0.65"
            />
            {/* 檐下双灯笼 */}
            <line x1="132" y1="216" x2="132" y2="246" stroke="#2a241f" strokeWidth="2.2" />
            <ellipse cx="132" cy="256" rx="10" ry="13" fill="#f0a241" stroke="#6f2820" strokeWidth="1.8" />
            <line x1="348" y1="216" x2="348" y2="246" stroke="#2a241f" strokeWidth="2.2" />
            <ellipse cx="348" cy="256" rx="10" ry="13" fill="#f0a241" stroke="#6f2820" strokeWidth="1.8" />
            {/* 积雪石阶 */}
            <rect x="34" y="384" width="412" height="14" rx="2" fill="#7d7569" />
            <path d="M40 382 Q160 374 260 382 T438 380 L438 390 L40 390 Z" fill="#fcf8ef" opacity="0.92" />
          </g>

          {/* 飞雪微粒 */}
          <g className="cover-snow" fill="#fffdf7" opacity="0.9">
            <circle cx="54" cy="46" r="2.2" />
            <circle cx="122" cy="84" r="1.8" />
            <circle cx="204" cy="36" r="2.4" />
            <circle cx="286" cy="72" r="2.0" />
            <circle cx="378" cy="112" r="2.3" />
            <circle cx="88" cy="158" r="2.0" />
            <circle cx="316" cy="176" r="2.4" />
            <circle cx="176" cy="204" r="1.7" />
            <circle cx="390" cy="48" r="1.9" />
          </g>

          <rect x="0" y="185" width="430" height="395" fill="url(#mBottomFade)" />
        </svg>

        <div className="cover-content">
          <div className="cover-kicker">
            <span className="cover-seal">罗</span>
            <span>中国古代公案 × 实录对质博弈</span>
          </div>
          <h1 className="cover-title">罗生门</h1>
          <p className="cover-tagline">
            同一夜，三份供词，人人各怀私心。
            <br />
            你不是全知判官，而是执笔定史的史官——你盖印的那一版，便是明天的正史。
          </p>

          <div className="cover-feature-row">
            <span>🎭 动态神态变脸</span>
            <span>📜 活口供当场改口</span>
            <span>🎵 专属五声古琴配乐</span>
            <span>📚 宋明正史典籍考据</span>
          </div>

          <div className="cover-cta-row">
            <button className="primary-btn cover-start-btn" onClick={onStartCase}>
              启卷入局 · 《{activeCase.title}》
            </button>
            <button className="ghost-btn cover-hist-btn" onClick={onOpenHistory}>
              📚 查阅历史典籍记载
            </button>
          </div>
          <div className="cover-audio-hint">
            🎵 点击「启卷入局」将自动开启本卷古风配乐 {activeCase.bgmTitle}（随时可静音）
          </div>
        </div>
      </section>

      {/* 卷宗书廊：展示三卷古风公案规划 */}
      <section className="catalog-section">
        <div className="catalog-head">
          <h2>公案卷宗录</h2>
          <span>取材中国古代著名历史疑案与公案原典</span>
        </div>
        <div className="catalog-grid">
          {CASE_CATALOG.map((item) => (
            <article
              key={item.id}
              className={`catalog-card ${item.playable ? 'playable' : 'upcoming'}`}
              onClick={item.playable ? onStartCase : undefined}
            >
              <div className="catalog-top">
                <span className="catalog-order">{item.orderLabel}</span>
                <span className={`catalog-badge ${item.playable ? 'live' : ''}`}>
                  {item.playable ? '立即启卷' : '筹备中'}
                </span>
              </div>
              <h3>{item.title}</h3>
              <div className="catalog-era">{item.eraTag}</div>
              <p className="catalog-teaser">{item.teaser}</p>
              <div className="catalog-meta">
                <span>📖 典出：{item.sourceBook}</span>
                <span>🎵 配乐：{item.bgmTitle}</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
