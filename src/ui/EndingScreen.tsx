import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameState } from '../engine/types';
import { buildShareText } from '../engine/gameReducer';
import {
  assembleChronicle,
  splitClauseRedaction,
  type ChronicleDocument,
  type VerdictMarkKind,
} from '../engine/chronicle';
import { generateQrMatrix } from '../engine/qrcode';
import { voiceEngine } from '../audio/voiceEngine';
import { trackMetricsEvent, type WishlistPriceTier } from '../services/metricsClient';
import { GITHUB_RELEASES_URL, GITHUB_REPO_URL, isNonCommercialCnHost } from '../utils/hostPolicy';
import { art } from './Portrait';
import { Emblem } from './Emblem';
import {
  PURE_SEAL_CAPTION,
  PURE_SEAL_COLOPHON_TEXT,
  collectChronicleFontSample,
  ensureChronicleFontLoaded,
  ensurePosterLogoLoaded,
  renderSharePosterCanvas,
  resolveSharePosterVariant,
} from './sharePosterCanvas';

const WISHLIST_STORAGE_KEY = 'rashomon_wishlist_intent_v1';

const WISHLIST_TIER_OPTIONS: ReadonlyArray<{ tier: WishlistPriceTier; label: string }> = [
  { tier: '18', label: '¥18' },
  { tier: '28', label: '¥28' },
  { tier: '38', label: '¥38' },
  { tier: 'free_only', label: '仅玩免费版' },
];

function readStoredWishlistTier(): WishlistPriceTier | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (raw === '18' || raw === '28' || raw === '38' || raw === 'free_only') {
      return raw;
    }
  } catch {
    // 忽略无痕模式或受限存储
  }
  return null;
}

function saveStoredWishlistTier(tier: WishlistPriceTier): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(WISHLIST_STORAGE_KEY, tier);
    }
  } catch {
    // 忽略无痕模式写入异常
  }
}

const MARK_BADGE: Record<VerdictMarkKind, { cls: string; ch: string }> = {
  truth: { cls: 't', ch: '实' },
  official: { cls: 'o', ch: '曲' },
  scapegoat: { cls: 's', ch: '代' },
  doubt: { cls: 'd', ch: '疑' },
};

/** 纯前端实时渲染 ISO 标准可扫描 QR SVG（零外域请求） */
const QrCodeSvg: React.FC<{ url: string }> = ({ url }) => {
  const qr = useMemo(() => generateQrMatrix(url), [url]);
  const quiet = 2;
  const total = qr.size + quiet * 2;
  const badgeOuter = Number((qr.size * 0.16).toFixed(2));
  const badgeInner = Number((badgeOuter - 1.1).toFixed(2));
  const center = total / 2;

  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="crispEdges"
      role="img"
      aria-label={`扫码直达《${url}》`}
    >
      <rect width={total} height={total} fill="#f5ecd8" />
      {qr.modules.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width="1" height="1" fill="#20140a" />
          ) : null
        )
      )}
      <rect
        x={center - badgeOuter / 2}
        y={center - badgeOuter / 2}
        width={badgeOuter}
        height={badgeOuter}
        rx="0.8"
        fill="#f5ecd8"
      />
      <rect
        x={center - badgeInner / 2}
        y={center - badgeInner / 2}
        width={badgeInner}
        height={badgeInner}
        rx="0.45"
        fill="#b92b1e"
      />
      <text
        x={center}
        y={center + badgeInner * 0.3}
        textAnchor="middle"
        fontSize={badgeInner * 0.72}
        fill="#fff7e6"
        fontFamily="'Songti SC', 'STSong', 'RashomonBrush', 'RashomonKaiFallback', serif"
        fontWeight="700"
      >
        門
      </text>
    </svg>
  );
};

/** 渲染四条浅文言正文（支持精确子串防剧透墨涂） */
const ChronicleClausesText: React.FC<{ doc: ChronicleDocument; redacted: boolean }> = ({
  doc,
  redacted,
}) => (
  <>
    {doc.clauses.map((item) => {
      const segs = splitClauseRedaction(item.clause, item.redact, redacted);
      return (
        <React.Fragment key={item.factId}>
          {segs.map((seg, idx) =>
            seg.redacted ? (
              <span key={`${item.factId}-${idx}`} className="redacted">
                {seg.text}
              </span>
            ) : (
              <React.Fragment key={`${item.factId}-${idx}`}>{seg.text}</React.Fragment>
            )
          )}
        </React.Fragment>
      );
    })}
  </>
);

/** 横屏全右起竖排定稿卷宗（桌面/宽屏 >=760px：100% 从右向左竖书，0 压线） */
const DesktopHorizontalChronicle: React.FC<{ doc: ChronicleDocument }> = ({ doc }) => (
  <div className={`artifact-frame ${doc.material.className}`}>
    <div className="grid-canvas horiz-scroll-outer">
      <div className="horiz-scroll-box">
        <div className="full-vrl ink-text">
          <div className="v-col-meta">
            <span className="tag-bracket">{doc.docHeader}</span>　{doc.eraCode}
          </div>
          <div className="v-col-title ink-title">{doc.docTitle}</div>
          <div className="v-col-body">
            <ChronicleClausesText doc={doc} redacted={false} />
          </div>
          <div className="v-col-note">
            <span className="note-lead">{doc.commentaryLabel}</span>
            {doc.commentary}
          </div>
          <div className="v-col-sign">
            <span>{doc.authorRole}・执笔定稿</span>
            <span className="seal-inline" aria-label={`朱印：${doc.stamp.join('')}`}>
              {doc.stamp.map((ch, idx) => (
                <span key={idx}>{ch}</span>
              ))}
            </span>
          </div>
          {doc.redGloss && <div className="v-col-gloss">朱批・{doc.redGloss}</div>}
        </div>
      </div>
    </div>
  </div>
);

/** 竖屏定稿卷宗（移动端 <760px 与 9:16 分享长图共用：头尾横排 + 正文右起竖排居中 0 压线） */
const VerticalChronicleDoc: React.FC<{ doc: ChronicleDocument; redacted: boolean }> = ({
  doc,
  redacted,
}) => (
  <div className={`artifact-frame ${doc.material.className}`}>
    <div className="grid-canvas">
      <div className="poster-doc-head">
        <span className="p-tag">{doc.docHeader}</span>
        <span className="p-era">{doc.eraCode}</span>
      </div>
      <div className="poster-vrl-scroll">
        <div className="poster-vrl-track">
          <div className="poster-vrl-body ink-text">
            <div className="poster-vrl-title ink-title">{doc.docTitle}</div>
            <div className="poster-vrl-clauses">
              <ChronicleClausesText doc={doc} redacted={redacted} />
            </div>
          </div>
        </div>
      </div>
      <div className="poster-doc-foot">
        <div className="p-comment ink-text">
          <strong>{doc.commentaryLabel}</strong>
          {doc.commentary}
          <div className="p-sign">
            —— {doc.authorRole} · 执笔定稿
            {doc.redGloss ? <em className="p-sign-gloss">　【朱批：{doc.redGloss}】</em> : null}
          </div>
        </div>
        <div className="seal-big" aria-label={`朱印：${doc.stamp.join('')}`}>
          {doc.stamp.map((ch, idx) => (
            <span key={idx}>{ch}</span>
          ))}
        </div>
      </div>
    </div>
  </div>
);

/** 横排阅读定稿卷宗（可一键与传统右起竖排切换，便于无障碍快速扫读） */
const HorizontalReadingChronicle: React.FC<{ doc: ChronicleDocument }> = ({ doc }) => (
  <div className={`artifact-frame ${doc.material.className} chronicle-horiz-frame`}>
    <div className="grid-canvas chronicle-horiz-body">
      <div className="poster-doc-head">
        <span className="p-tag">{doc.docHeader}</span>
        <span className="p-era">{doc.eraCode}</span>
      </div>
      <div className="chronicle-horiz-content ink-text">
        <h4 className="chronicle-horiz-title ink-title">{doc.docTitle}</h4>
        <div className="chronicle-horiz-clauses">
          {doc.clauses.map((item) => (
            <p key={item.factId}>{item.clause}</p>
          ))}
        </div>
      </div>
      <div className="poster-doc-foot">
        <div className="p-comment ink-text">
          <strong>{doc.commentaryLabel}</strong>
          {doc.commentary}
          <div className="p-sign">
            —— {doc.authorRole} · 执笔定稿
            {doc.redGloss ? <em className="p-sign-gloss">　【朱批：{doc.redGloss}】</em> : null}
          </div>
        </div>
        <div className="seal-big" aria-label={`朱印：${doc.stamp.join('')}`}>
          {doc.stamp.map((ch, idx) => (
            <span key={idx}>{ch}</span>
          ))}
        </div>
      </div>
    </div>
  </div>
);

/** 结局：精简氛围头图 + 古籍载体定稿卷宗主角 + 史料对照 + 9:16 竖屏分享长图与高清 PNG 导出 */
export const EndingScreen: React.FC<{
  state: GameState;
  dailyBadge?: { objectiveTitle: string; objectiveDesc: string; bonusCleared: boolean; streak: number } | null;
  isNonCommercialCn?: boolean;
  onReplay: () => void;
  onHome: () => void;
  onHistory: () => void;
}> = ({ state, dailyBadge, isNonCommercialCn, onReplay, onHome, onHistory }) => {
  const e = state.ending!;
  const { facts } = state.caseDef;
  const [copied, setCopied] = useState(false);
  const [redacted, setRedacted] = useState(false);
  const [pureSeal, setPureSeal] = useState(false);
  const [horizRead, setHorizRead] = useState(false);
  const [savingPng, setSavingPng] = useState(false);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [votedPriceTier, setVotedPriceTier] = useState<WishlistPriceTier | null>(() => readStoredWishlistTier());
  const [voiceSnap, setVoiceSnap] = useState(() => voiceEngine.getSnapshot());
  const shareSectionRef = useRef<HTMLDivElement | null>(null);

  const nonCommercialCn = useMemo(
    () => (isNonCommercialCn !== undefined ? isNonCommercialCn : isNonCommercialCnHost()),
    [isNonCommercialCn]
  );
  const shareVariant = resolveSharePosterVariant(redacted, pureSeal);

  const chronicle = useMemo(() => assembleChronicle(state), [state]);
  const share = useMemo(() => buildShareText(state), [state]);
  const shortGrade = e.grade.split(' · ')[0] || e.grade;

  const endingSpeechId = `ending-${state.caseDef.id}-${e.id}`;
  const endingCutKey = `${state.caseDef.id}:ending:${e.id}`;
  const hasEndingVoice = Boolean(
    voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: e.body, cutsceneKey: endingCutKey })
  );
  const isSpeaking = voiceSnap.speakingId === endingSpeechId;

  const speakEnding = useCallback(() => {
    voiceEngine.unlock();
    void voiceEngine.speak({
      id: endingSpeechId,
      text: `${e.title}。${e.body}`,
      npcId: 'narrator',
      cutsceneKey: endingCutKey,
    });
  }, [endingSpeechId, endingCutKey, e.title, e.body]);

  useEffect(() => {
    const unsub = voiceEngine.subscribe(setVoiceSnap);
    speakEnding();
    return () => {
      unsub();
      voiceEngine.stop();
    };
  }, [speakEnding]);

  // 进入结局页即后台预热同源毛笔楷书与官方徽标，确保 Canvas 导出秒出真楷书与清晰徽标
  useEffect(() => {
    void ensureChronicleFontLoaded(collectChronicleFontSample(chronicle));
    void ensurePosterLogoLoaded();
  }, [chronicle]);

  // 切换防剧透或无码印章模式时同步清除旧预览图，避免误保存旧模式
  useEffect(() => {
    setPosterPreviewUrl(null);
  }, [redacted, pureSeal, chronicle.caseId, chronicle.endingId]);

  const copy = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(share);
        ok = true;
      }
    } catch {
      /* 受限环境降级到 textarea 复制 */
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = share;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        /* 剪贴板不可用时忽略 */
      }
    }
    trackMetricsEvent('share_export', {
      caseId: state.caseDef.id,
      endingId: e.id,
      shareKind: 'text_card',
    });
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportPosterPng = async () => {
    setSavingPng(true);
    try {
      const logoPromise = ensurePosterLogoLoaded();
      await ensureChronicleFontLoaded(collectChronicleFontSample(chronicle));
      const logoImage = await logoPromise;
      const canvas = renderSharePosterCanvas(chronicle, { redacted, pureSeal, scale: 2, logoImage });
      const dataUrl = canvas.toDataURL('image/png');
      setPosterPreviewUrl(dataUrl);
      trackMetricsEvent('share_export', {
        caseId: state.caseDef.id,
        endingId: e.id,
        shareKind: 'poster_png',
        variant: shareVariant,
      });
      const link = document.createElement('a');
      link.download = `luoshengmen-${chronicle.caseId}-${shareVariant}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setSavingPng(false);
    }
  };

  const handleWishlistVote = (tier: WishlistPriceTier) => {
    saveStoredWishlistTier(tier);
    setVotedPriceTier(tier);
    trackMetricsEvent('wishlist_intent', {
      caseId: state.caseDef.id,
      priceTier: tier,
    });
  };

  const scrollToSharePoster = () => {
    shareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const stampChars = Array.from(e.stamp.replace(/\s+/g, ''));

  return (
    <section className="ending">
      <div className="ending-hero ending-hero-compact">
        <img src={art(e.artKey)} alt="" draggable={false} />
        <div className="ending-hero-shade" />
        <div className={`ending-stamp ${stampChars.length === 4 ? 'stamp-2x2' : ''}`} aria-label={e.stamp}>
          {stampChars.length === 4 ? stampChars.map((ch, i) => <span key={i}>{ch}</span>) : e.stamp}
        </div>
        <div className="ending-headline">
          <div className="ending-headline-meta">
            <span>{e.grade}</span>
            <em className="ending-material-pill">{chronicle.material.label}</em>
          </div>
          <h2>{e.title}</h2>
        </div>
      </div>

      <div className="ending-body">
        {dailyBadge && (
          <div className={`ending-daily-banner ${dailyBadge.bonusCleared ? 'bonus-ok' : ''}`}>
            <strong>今日盲盒首勘 · 已归档</strong>
            <span>连勘 {dailyBadge.streak} 日</span>
            <em>
              挑战「{dailyBadge.objectiveTitle}」：
              {dailyBadge.bonusCleared ? '✔ 已达成' : `未达成（${dailyBadge.objectiveDesc}）`}
            </em>
          </div>
        )}

        <div className="chronicle-top-bar">
          <div className="chronicle-top-label">
            <strong>定稿卷宗</strong>
            <span>{chronicle.material.label} · 执笔归档</span>
          </div>
          <div className="chronicle-top-tools">
            <button
              type="button"
              className={`btn-ghost sm chronicle-mode-btn ${horizRead ? 'active-tool' : ''}`}
              onClick={() => setHorizRead((v) => !v)}
              aria-pressed={horizRead}
            >
              {horizRead ? '切换竖排古籍' : '横排阅读'}
            </button>
            {voiceSnap.enabled && hasEndingVoice && (
              <button
                type="button"
                className={`voice-btn sm ${isSpeaking ? 'on' : ''}`}
                onClick={() => (isSpeaking ? voiceEngine.stop() : speakEnding())}
              >
                <span className="voice-wave" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>{isSpeaking ? '旁白讲述中' : '重听结局旁白'}</span>
              </button>
            )}
            <button type="button" className="btn-primary sm" onClick={scrollToSharePoster}>
              生成竖屏卷宗卡 ↓
            </button>
          </div>
        </div>

        {/* 主角：古籍载体定稿卷宗（支持传统右起竖排与现代横排阅读一键切换） */}
        <div className="reveal r1 chronicle-stage" data-material={chronicle.material.id}>
          {horizRead ? (
            <HorizontalReadingChronicle doc={chronicle} />
          ) : (
            <>
              <div className="chronicle-desktop-doc">
                <DesktopHorizontalChronicle doc={chronicle} />
              </div>
              <div className="chronicle-mobile-doc poster-doc-wrap">
                <VerticalChronicleDoc doc={chronicle} redacted={false} />
              </div>
            </>
          )}
        </div>

        <div className="reveal r2 chronicle-mini-stats">
          <span>
            真相还原 <b>{e.truthCount}/{facts.length}</b>
          </span>
          <span>
            疑窦勘破 <b>{e.rulesCleared}/{e.totalRules}（{e.coveragePct}%）</b>
          </span>
          <span>
            对质 <b>{state.turn}</b> 回
          </span>
          <span>
            余烛 <b>{state.candles}</b> 支
          </span>
        </div>

        <div className="reveal r3 compare">
          <div className="compare-head">
            <h3>你的卷宗 · 史料对照</h3>
            <div className="compare-stats">
              <strong>
                卷宗疑点 · 还原 {e.truthCount} / {facts.length}
              </strong>
              <span className="compare-coverage">
                疑窦勘破 {e.rulesCleared} / {e.totalRules}（{e.coveragePct}%）
              </span>
            </div>
          </div>
          {e.id === 'truth' && e.rulesCleared < e.totalRules && (
            <p className="compare-coverage-tip">
              {e.rulesCleared < 6
                ? `已推得全部核心真相，尚余 ${e.totalRules - e.rulesCleared} 处隐藏矛盾未勘破；补勘至 6 处以上可获「甲等 / 甲上」评定。`
                : `尚余 ${e.totalRules - e.rulesCleared} 处支线矛盾可再勘，全破 ${e.totalRules}/${e.totalRules} 可膺「甲上 · 纤毫毕现」。`}
            </p>
          )}
          <div className="compare-table">
            {facts.map((f) => {
              const pick = f.versions.find((v) => v.id === state.verdictChoices[f.id]);
              const truth = f.versions.find((v) => v.isTruth)!;
              const truthProven = state.unlockedVersionIds.includes(truth.id);
              const mineStatus = pick?.isTruth ? 'ok' : truthProven ? 'curved' : 'unproven';
              const mineNote = pick?.isTruth
                ? '✓ 已查实并直书'
                : truthProven
                  ? '· 你已查得实情，落笔时改采他辞'
                  : '· 尚未查明，留待再勘';
              return (
                <div key={f.id} className="compare-row">
                  <div className="cr-q">{f.question}</div>
                  <div className={`cr-mine ${mineStatus}`}>
                    <span>你写下</span>
                    {pick ? pick.text : '存疑'}
                    <i>{mineNote}</i>
                  </div>
                  <ul className="cr-books">
                    {f.history.map((h) => {
                      const rel =
                        h.versionId === null
                          ? 'none'
                          : pick && h.versionId === pick.id
                            ? 'same'
                            : 'diff';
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

        {/* 9:16 竖屏定稿卷宗分享页 & 高清 PNG 导出 */}
        <div ref={shareSectionRef} className="reveal r4 ending-share-section">
          <div className="share-panel-head">
            <div>
              <h3>竖屏定稿卷宗分享长图</h3>
              <p>9:16 竖屏古籍成卷，可直接导出 2× 高清长图发群聊 / 朋友圈</p>
            </div>
            <div className="share-controls-group">
              <div className="share-mode-switch" role="group" aria-label="防剧透模式切换">
                <button
                  type="button"
                  className={`share-mode-pill ${!redacted ? 'active' : ''}`}
                  aria-pressed={!redacted}
                  onClick={() => setRedacted(false)}
                >
                  完整卷宗版
                </button>
                <button
                  type="button"
                  className={`share-mode-pill ${redacted ? 'active' : ''}`}
                  aria-pressed={redacted}
                  onClick={() => setRedacted(true)}
                >
                  墨涂防剧透
                </button>
              </div>
              <button
                type="button"
                className={`share-pure-toggle ${pureSeal ? 'active' : ''}`}
                aria-pressed={pureSeal}
                onClick={() => setPureSeal((v) => !v)}
              >
                <span className="pure-seal-dot" aria-hidden="true" />
                <span>无码纯净印章版</span>
              </button>
            </div>
          </div>

          <div className="ending-share-layout">
            <div className="phone-frame">
              <div
                className="share-poster"
                data-redacted={redacted ? 'true' : 'false'}
                data-pure-seal={pureSeal ? 'true' : 'false'}
                data-variant={shareVariant}
              >
                <div className="poster-top-ribbon">
                  <div className="poster-brand">
                    <Emblem size={22} className="poster-brand-logo" />
                    <strong>羅生門</strong>
                    <span>古风历史公案实录</span>
                  </div>
                  <span className="poster-cat-tag">
                    {chronicle.categoryLabel} · 《{chronicle.caseTitle}》
                  </span>
                </div>

                <div className="poster-doc-wrap">
                  <VerticalChronicleDoc doc={chronicle} redacted={redacted} />
                </div>

                <div className="poster-colophon">
                  <div className="colophon-hook">“{chronicle.hook}”</div>
                  <div className="colophon-grid">
                    <div className="colophon-stats">
                      <div className="stat-row">
                        <span className="stat-label">疑点定稿</span>
                        <span className="truth-squares">
                          {chronicle.clauses.map((cl) => {
                            const b = MARK_BADGE[cl.kind];
                            return (
                              <i key={cl.factId} className={`tsq ${b.cls}`}>
                                {b.ch}
                              </i>
                            );
                          })}
                        </span>
                        <strong className="stat-truth-num">
                          还原 {chronicle.truthCount}/{chronicle.totalFacts}
                        </strong>
                      </div>
                      <div className="stat-meta-pills">
                        <span>
                          勘破 {chronicle.rulesCleared}/{chronicle.totalRules} ({chronicle.coveragePct}%)
                        </span>
                        <span>对质 {chronicle.turns} 回</span>
                        <span>余烛 {chronicle.candles} 支</span>
                        <span>{shortGrade}</span>
                      </div>
                      {pureSeal ? (
                        <div className="colophon-seal-line">{PURE_SEAL_COLOPHON_TEXT}</div>
                      ) : (
                        <div className="colophon-url-line">{chronicle.shortShareUrl}</div>
                      )}
                    </div>
                    {pureSeal ? (
                      <div className="pure-seal-card" aria-label={PURE_SEAL_COLOPHON_TEXT}>
                        <div className="pure-seal-stamp" aria-hidden="true">
                          <span>实</span>
                          <span>录</span>
                          <span>院</span>
                          <span>勘</span>
                        </div>
                        <span className="pure-seal-caption">{PURE_SEAL_CAPTION}</span>
                      </div>
                    ) : (
                      <div className="qr-card">
                        <QrCodeSvg url={chronicle.shareUrl} />
                        <span className="qr-caption">扫码重勘此夜</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="ending-share-side">
              <div className="ending-share-tips">
                <strong>分享说明</strong>
                <p>
                  「墨涂防剧透」以古风黑墨朱框封条盖住四条核心定论词；开启「无码纯净印章版」将移除二维码与网址，改为朱砂勘印，更适合在社区与评论区直接晒图。
                </p>
              </div>
              <div className="ending-btns ending-btns-stack">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={savingPng}
                  onClick={handleExportPosterPng}
                >
                  {savingPng ? '绘卷导出中…' : '保存竖屏分享长图'}
                </button>
                <button type="button" className="btn-ghost" onClick={copy}>
                  {copied ? '已复制文字战绩' : '复制文字战绩'}
                </button>
                <button type="button" className="btn-ghost" onClick={onReplay}>
                  再勘一局
                </button>
                <button type="button" className="btn-ghost" onClick={onHistory}>
                  史料原文
                </button>
                <button type="button" className="btn-ghost" onClick={onHome}>
                  返回首页
                </button>
              </div>

              {posterPreviewUrl && (
                <div className="poster-png-preview">
                  <div className="poster-png-preview-head">
                    <span>已生成 2× 高清长图（手机端可长按图片保存）</span>
                    <button
                      type="button"
                      className="poster-png-close"
                      onClick={() => setPosterPreviewUrl(null)}
                    >
                      收起
                    </button>
                  </div>
                  <img
                    src={posterPreviewUrl}
                    alt={`${chronicle.caseTitle} 竖屏定稿卷宗分享长图`}
                    className="poster-png-img"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {!nonCommercialCn && (
          <aside className="reveal r5 ending-promo-footer" aria-label="开源支持与典藏意愿">
            <div className="ending-oss-strip">
              <div className="ending-oss-copy">
                <strong>晒出你的墨涂防剧透定稿卷宗</strong>
                <span>32 卷全满编配音 · AGPLv3 开源免费，欢迎前往仓库点亮星标。</span>
              </div>
              <a
                className="btn-ghost sm ending-oss-star-btn"
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub Star 支持 ↗
              </a>
            </div>

            <div className="ending-collector-card" data-testid="collector-survey">
              <div className="ending-collector-head">
                <strong>《史官典藏版》¥0 早鸟预约与定价意愿轻调研</strong>
                <span>刚破完一桩正史奇案？若 Steam 推出永久离线秒播全语音、带全成就/云存档，并独占《巫蛊之祸》《袁崇焕》《壬寅宫变》《梃击案》四朝禁档终章的《史官典藏版》，你愿以哪个价位入手？（匿名计数，不收集个人资料）</span>
              </div>
              {votedPriceTier ? (
                <div className="ending-collector-done" role="status">
                  <span className="ending-collector-done-msg">
                    已记入史馆备忘，感谢支持（已选：{WISHLIST_TIER_OPTIONS.find((o) => o.tier === votedPriceTier)?.label ?? votedPriceTier}）
                  </span>
                  <a
                    className="ending-collector-watch-link"
                    href={GITHUB_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    前往 GitHub Watch / Release 订阅更新 ↗
                  </a>
                </div>
              ) : (
                <div className="ending-collector-tiers" role="group" aria-label="选择期待的买断价位">
                  {WISHLIST_TIER_OPTIONS.map((opt) => (
                    <button
                      key={opt.tier}
                      type="button"
                      className="collector-tier-btn"
                      data-price-tier={opt.tier}
                      onClick={() => handleWishlistVote(opt.tier)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
};
