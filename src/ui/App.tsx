import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ZHUYING_CASE } from '../cases/zhuying';
import {
  applyClashResolution,
  buildShareMatrix,
  createInitialGameState,
  findMatchedContradiction,
  getCardLabel,
  resolveVerdict,
} from '../engine/gameReducer';
import type { EmotionMood, GameState } from '../engine/types';
import { fetchServerStatus, requestClashProposal } from '../services/aiClient';
import { soundEngine } from '../audio/soundEngine';
import { DynamicPortrait } from './DynamicPortrait';
import { HomeCover } from './HomeCover';
import { OpeningCinematic } from './OpeningCinematic';
import { HistoryModal } from './HistoryModal';

const MOOD_TEXT: Record<EmotionMood, string> = {
  calm: '从容',
  guarded: '防备',
  sweating: '心虚',
  broken: '动摇',
};

export const App: React.FC = () => {
  const [state, setState] = useState<GameState>(() => createInitialGameState(ZHUYING_CASE));
  const [question, setQuestion] = useState('');
  const [showAskInput, setShowAskInput] = useState(false);
  const [muted, setMuted] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pickedVerdict, setPickedVerdict] = useState<string>('record-truth');
  const [copied, setCopied] = useState(false);
  const [hasServerKey, setHasServerKey] = useState(false);
  const [serverModel, setServerModel] = useState('Qwen/Qwen2.5-72B-Instruct');
  const [userApiKey, setUserApiKey] = useState('');

  useEffect(() => {
    void fetchServerStatus().then((info) => {
      setHasServerKey(info.hasServerApiKey);
      setServerModel(info.modelName);
    });
    return () => {
      soundEngine.stopBgm();
    };
  }, []);

  const focusedDetail = useMemo(() => {
    const targetId = state.focusedCardId || state.selectedIds[state.selectedIds.length - 1];
    if (!targetId) return null;
    const slip = state.slips.find((s) => s.id === targetId);
    if (slip) {
      const npc = state.npcs.find((n) => n.id === slip.npcId);
      return {
        label: `${npc?.name ?? ''} · ${slip.timeLabel}${slip.version > 1 ? '（已改口）' : ''}`,
        oldText: slip.version > 1 ? slip.originalText : undefined,
        text: slip.locked ? `【尚未松口】${slip.unlockHint ?? slip.currentText}` : slip.currentText,
      };
    }
    const ev = state.caseDef.evidences.find((e) => e.id === targetId);
    if (ev) {
      return {
        label: `物证 · ${ev.title}`,
        text: ev.detail,
      };
    }
    return null;
  }, [state.focusedCardId, state.selectedIds, state.slips, state.npcs, state.caseDef.evidences]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
    if (!next && state.phase !== 'home') {
      soundEngine.startBgm(state.caseDef.bgmTheme);
    }
  };

  const handleStartFromHome = () => {
    soundEngine.playSelect();
    if (!muted) {
      soundEngine.startBgm(state.caseDef.bgmTheme);
    }
    setState((prev) => ({ ...prev, phase: 'opening' }));
  };

  const handleFinishOpening = useCallback(() => {
    setState((prev) => (prev.phase === 'opening' ? { ...prev, phase: 'briefing' } : prev));
  }, []);

  const handleCardClick = (id: string, locked?: boolean) => {
    setState((prev) => ({ ...prev, focusedCardId: id }));
    if (locked || state.busy || state.phase !== 'playing') return;
    soundEngine.playSelect();

    setState((prev) => {
      if (prev.selectedIds.includes(id)) {
        return { ...prev, selectedIds: prev.selectedIds.filter((x) => x !== id) };
      }
      const nextIds =
        prev.selectedIds.length >= 2 ? [prev.selectedIds[1], id] : [...prev.selectedIds, id];
      return { ...prev, selectedIds: nextIds };
    });
  };

  const handleClash = async () => {
    if (state.selectedIds.length < 2 || state.busy) return;
    const [idA, idB] = state.selectedIds;
    const matched = findMatchedContradiction(state.caseDef, idA, idB);

    setState((prev) => ({ ...prev, busy: true }));
    const proposal = await requestClashProposal({
      state,
      idA,
      idB,
      question,
      userApiKey,
    });

    const nextState = applyClashResolution(state, idA, idB, proposal, question);
    const newlyUnlocked =
      nextState.npcs.filter((n) => n.secretUnlocked).length >
      state.npcs.filter((n) => n.secretUnlocked).length;

    soundEngine.playClash(Boolean(matched?.isCore));
    if (newlyUnlocked) {
      setTimeout(() => soundEngine.playUnlock(), 240);
    }

    setShaking(true);
    setTimeout(() => setShaking(false), 360);
    setQuestion('');
    setShowAskInput(false);
    setState(nextState);
  };

  const handleConfirmVerdict = () => {
    soundEngine.playStamp();
    setState((prev) => resolveVerdict(prev, pickedVerdict));
  };

  const handleRestartCase = () => {
    setCopied(false);
    setQuestion('');
    setShowAskInput(false);
    setPickedVerdict('record-truth');
    setState({ ...createInitialGameState(ZHUYING_CASE), phase: 'playing' });
  };

  const handleBackHome = () => {
    soundEngine.stopBgm();
    setCopied(false);
    setQuestion('');
    setShowAskInput(false);
    setPickedVerdict('record-truth');
    setState(createInitialGameState(ZHUYING_CASE));
  };

  const handleCopyShare = async () => {
    const text = buildShareMatrix(state);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 忽略剪贴板受限环境
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const remainingRounds = Math.max(0, state.maxRounds - state.auditLog.length);
  const usingCloud = hasServerKey || Boolean(userApiKey.trim());

  return (
    <div className="app-shell">
      {/* 阶段零：独立游戏首页（含 PC / 手机双端适配封面） */}
      {state.phase === 'home' && (
        <HomeCover
          activeCase={state.caseDef}
          onStartCase={handleStartFromHome}
          onOpenHistory={() => setHistoryOpen(true)}
        />
      )}

      {/* 阶段一：简洁电影感开场动画 */}
      {state.phase === 'opening' && (
        <OpeningCinematic caseDef={state.caseDef} onComplete={handleFinishOpening} />
      )}

      {/* 进入卷宗后的统一精简顶栏 */}
      {state.phase !== 'home' && state.phase !== 'opening' && (
        <header className="topbar">
          <div className="brand-group" onClick={handleBackHome} style={{ cursor: 'pointer' }} title="返回首页">
            <div className="seal-mark">罗</div>
            <div className="brand-text">
              <h1>罗生门</h1>
              <p>
                {state.caseDef.orderLabel} · {state.caseDef.title}
                <span className="desktop-only">（{state.caseDef.playerRole}）</span>
              </p>
            </div>
          </div>

          <div className="top-tools">
            {state.phase === 'playing' && (
              <span className="round-badge">
                余 {remainingRounds}/{state.maxRounds} 轮
              </span>
            )}
            <button className="ghost-btn" onClick={() => setHistoryOpen(true)}>
              📚<span className="desktop-only"> 史料典籍</span>
            </button>
            <button className="ghost-btn" onClick={toggleMute} aria-label="开关配乐与音效">
              {muted ? '🔇' : '🎵'}
              <span className="desktop-only"> {muted ? '静音' : '配乐'}</span>
            </button>
            <button className="ghost-btn subtle" onClick={() => setDrawerOpen(true)}>
              推演{state.auditLog.length > 0 ? `(${state.auditLog.length})` : ''}
            </button>
            <button className="ghost-btn" onClick={handleBackHome}>
              首页
            </button>
          </div>
        </header>
      )}

      {/* 阶段二：卷首引子（人物 + 历史文献简介） */}
      {state.phase === 'briefing' && (
        <section className="intro-card">
          <div className="intro-era">{state.caseDef.eraLine}</div>
          <h2 className="intro-title">{state.caseDef.title}</h2>
          <div className="intro-role-pill">
            你的身份：{state.caseDef.playerRole} · 配乐：{state.caseDef.bgmTitle}
          </div>
          <p className="intro-desc">{state.caseDef.introQuote}</p>

          <div className="briefing-history-box">
            <div className="briefing-history-head">
              <strong>📜 历史文献背景</strong>
              <button
                type="button"
                className="ghost-btn subtle"
                onClick={() => setHistoryOpen(true)}
              >
                展开全部 {state.caseDef.historicalRecords.length} 部原典 →
              </button>
            </div>
            <p>{state.caseDef.historicalIntro}</p>
            <div className="briefing-sources">
              {state.caseDef.historicalRecords.map((r) => (
                <span key={r.id}>{r.bookTitle}</span>
              ))}
            </div>
          </div>

          <div className="intro-cast">
            {state.npcs.map((npc) => (
              <div className="intro-cast-item" key={npc.id}>
                <DynamicPortrait variant={npc.portraitVariant} mood="calm" name={npc.name} />
                <div>
                  <strong>{npc.name}</strong>
                  <span>
                    {npc.title} · {npc.shortDesc}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <button
            className="primary-btn"
            onClick={() => {
              soundEngine.playSelect();
              setState((prev) => ({ ...prev, phase: 'playing' }));
            }}
          >
            秉烛开卷
          </button>
        </section>
      )}

      {/* 阶段三：三方时空证词主对质盘 */}
      {state.phase === 'playing' && (
        <div className="play-layout">
          <section className="subtitle-bar" aria-live="polite">
            <div className="subtitle-main">
              <div className="subtitle-meta">
                <span>🕯️ {state.lastSpeaker}</span>
                <span>·</span>
                <span>{state.lastHeadline}</span>
              </div>
              <div className="subtitle-text">{state.lastDialogue}</div>
            </div>
            {state.auditLog.length >= 2 && (
              <button
                className="ghost-btn verdict-cta"
                onClick={() => setState((prev) => ({ ...prev, phase: 'verdict' }))}
              >
                执笔定案 →
              </button>
            )}
          </section>

          <section className={`board-panel ${shaking ? 'shaking' : ''}`}>
            <div className="timeline-grid">
              <div className="corner-cell">当事人物 / 当夜时辰</div>
              {state.caseDef.timeSlots.map((slot) => (
                <div className="time-header" key={slot.label}>
                  <strong>{slot.label}</strong>
                  <span>{slot.caption}</span>
                </div>
              ))}

              {state.npcs.map((npc) => {
                const npcSlips = state.slips.filter((s) => s.npcId === npc.id);
                const isReacting = state.lastActionNpcId === npc.id;
                const isAccused = state.lastAccuseLink?.toNpcId === npc.id;

                return (
                  <div className="npc-group" key={npc.id}>
                    <div
                      className={`npc-card ${
                        npc.mood === 'sweating' || npc.mood === 'broken' ? 'hot' : ''
                      } ${isAccused ? 'accused' : ''}`}
                    >
                      <DynamicPortrait
                        variant={npc.portraitVariant}
                        mood={npc.mood}
                        reacting={isReacting || isAccused}
                        name={npc.name}
                      />
                      <div className="npc-info">
                        <div className="npc-name-row">
                          <strong>{npc.name}</strong>
                          <span className={`mood-chip ${npc.mood}`}>{MOOD_TEXT[npc.mood]}</span>
                        </div>
                        <div className="npc-role">{npc.title}</div>
                        <div className="mini-bars">
                          <div className="mini-bar-row">
                            <span>破绽</span>
                            <div className="mini-track crack">
                              <i style={{ width: `${npc.crack}%` }} />
                            </div>
                            <span className="mini-val">{npc.crack}</span>
                          </div>
                          <div className="mini-bar-row">
                            <span>防备</span>
                            <div className="mini-track guard">
                              <i style={{ width: `${npc.guard}%` }} />
                            </div>
                            <span className="mini-val">{npc.guard}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="npc-slips">
                      {npcSlips.map((slip) => {
                        const selected = state.selectedIds.includes(slip.id);
                        const revised = slip.version > 1 && !slip.locked;
                        return (
                          <button
                            type="button"
                            key={slip.id}
                            className={`slip-card ${selected ? 'selected' : ''} ${
                              revised ? 'revised' : ''
                            } ${slip.locked ? 'locked' : ''}`}
                            onClick={() => handleCardClick(slip.id, slip.locked)}
                            onMouseEnter={() =>
                              setState((prev) => ({ ...prev, focusedCardId: slip.id }))
                            }
                          >
                            <div className="slip-top">
                              <span className="slip-left-meta">
                                <span className="slip-icon">{slip.locked ? '🔒' : slip.icon}</span>
                                <span className="slip-time-mobile">{slip.timeLabel}</span>
                              </span>
                              <span className={`slip-ver ${revised ? 'revised' : ''}`}>
                                {slip.locked ? '未松口' : revised ? '改口' : '原话'}
                              </span>
                            </div>
                            <div className="slip-summary">{slip.summary}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="focus-reader">
              {focusedDetail ? (
                <>
                  <span className="focus-label">📖 {focusedDetail.label}</span>
                  <div className="focus-text">
                    {focusedDetail.oldText && (
                      <span className="focus-old">{focusedDetail.oldText}</span>
                    )}
                    <span>{focusedDetail.text}</span>
                  </div>
                </>
              ) : (
                <span className="focus-text" style={{ color: 'var(--ink-muted)' }}>
                  💡 点选任意证词或下方物证，此处展开原话；选定两处相悖之处即可当面对质。
                </span>
              )}
            </div>
          </section>

          <section className="lower-grid">
            <div className="sub-panel">
              <div className="panel-heading">
                <h2>物证</h2>
                <span>点选可与证词当面对质</span>
              </div>
              <div className="evidence-grid">
                {state.caseDef.evidences.map((ev) => {
                  const selected = state.selectedIds.includes(ev.id);
                  return (
                    <button
                      type="button"
                      key={ev.id}
                      className={`ev-card ${selected ? 'selected' : ''}`}
                      onClick={() => handleCardClick(ev.id)}
                      onMouseEnter={() => setState((prev) => ({ ...prev, focusedCardId: ev.id }))}
                    >
                      <span className="ev-icon">{ev.icon}</span>
                      <div className="ev-title">{ev.title}</div>
                      <div className="ev-short">{ev.shortLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sub-panel clash-dock">
              <div className="panel-heading desktop-only">
                <h2>当面对质</h2>
                <span>选两张卡直接对质，或附加一句追问</span>
              </div>
              <div className="clash-slots">
                <div className={`clash-slot ${state.selectedIds[0] ? 'filled' : ''}`}>
                  {state.selectedIds[0]
                    ? getCardLabel(state, state.selectedIds[0])
                    : '选第 1 张卡'}
                </div>
                <span className="clash-mid">对质</span>
                <div className={`clash-slot ${state.selectedIds[1] ? 'filled' : ''}`}>
                  {state.selectedIds[1]
                    ? getCardLabel(state, state.selectedIds[1])
                    : '选第 2 张卡'}
                </div>
              </div>

              <div className={`clash-input-wrap ${showAskInput ? 'open' : ''}`}>
                <input
                  className="clash-input"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="可选：附上一句当面追问（不填也可直接对质）"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleClash();
                  }}
                />
              </div>

              <div className="clash-actions-row">
                <button
                  type="button"
                  className="ghost-btn mobile-only ask-toggle-btn"
                  onClick={() => setShowAskInput((v) => !v)}
                >
                  {showAskInput ? '收起追问' : '附追问'}
                </button>
                <button
                  className="primary-btn clash-submit-btn"
                  disabled={state.selectedIds.length < 2 || state.busy}
                  onClick={() => void handleClash()}
                >
                  {state.busy ? '推演中…' : '举证对质'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 阶段四：执笔落印定案 */}
      {state.phase === 'verdict' && (
        <section className="verdict-card">
          <h2>执笔定案 · 记入《太祖实录》</h2>
          <p className="verdict-sub">
            对质已毕。三方各执一词，你即将盖下史馆朱砂官印——你采信的这一版，将成为后世史册的定论：
          </p>
          <div className="verdict-options">
            {state.caseDef.verdictOptions.map((opt) => (
              <button
                type="button"
                key={opt.id}
                className={`verdict-opt ${pickedVerdict === opt.id ? 'picked' : ''}`}
                onClick={() => {
                  soundEngine.playSelect();
                  setPickedVerdict(opt.id);
                }}
              >
                <strong>{opt.label}</strong>
                <p>{opt.subtitle}</p>
              </button>
            ))}
          </div>
          <div className="verdict-actions">
            <button className="primary-btn" onClick={handleConfirmVerdict}>
              盖印定稿
            </button>
            <button className="ghost-btn" onClick={handleRestartCase}>
              推倒重勘
            </button>
          </div>
        </section>
      )}

      {/* 阶段五：终局卷宗与战绩卡 */}
      {state.phase === 'ended' && state.ending && (
        <section className="ending-layout">
          <div className="dossier-final">
            <div className="final-stamp">{state.ending.stamp}</div>
            <span className="final-grade">{state.ending.grade}</span>
            <h2>{state.ending.title}</h2>
            <p className="final-body">{state.ending.verdictBody}</p>
            <div className="final-aftermath">{state.ending.aftermath}</div>
            <dl className="final-stats">
              <div>
                <dt>对质轮数</dt>
                <dd>{state.auditLog.length}</dd>
              </div>
              <div>
                <dt>迫使改口</dt>
                <dd>{state.npcs.reduce((a, n) => a + n.reviseCount, 0)} 次</dd>
              </div>
              <div>
                <dt>撬开密档</dt>
                <dd>{state.npcs.filter((n) => n.secretUnlocked).length} 份</dd>
              </div>
              <div>
                <dt>真相还原</dt>
                <dd>{state.ending.accuracy}%</dd>
              </div>
            </dl>
          </div>

          <aside className="share-panel">
            <h3 style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>本局对质战绩卡</h3>
            <pre className="share-pre">{buildShareMatrix(state)}</pre>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="primary-btn"
                  style={{ flex: 1, padding: '10px 14px', fontSize: 14 }}
                  onClick={() => void handleCopyShare()}
                >
                  {copied ? '已复制到剪贴板' : '复制战绩卡'}
                </button>
                <button className="ghost-btn" onClick={handleRestartCase}>
                  再勘一局
                </button>
              </div>
              <button className="ghost-btn" onClick={() => setHistoryOpen(true)}>
                📚 对照《宋史》《续湘山野录》等史料原典
              </button>
            </div>
          </aside>
        </section>
      )}

      {/* 历史典籍考据弹层 */}
      {historyOpen && (
        <HistoryModal caseDef={state.caseDef} onClose={() => setHistoryOpen(false)} />
      )}

      {/* 折叠式后台推演记录与模型设置抽屉 */}
      {drawerOpen && (
        <div className="drawer-overlay" onClick={() => setDrawerOpen(false)}>
          <aside className="drawer-box" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <h3>后台推演记录与模型设置</h3>
              <button className="ghost-btn" onClick={() => setDrawerOpen(false)}>
                关闭
              </button>
            </div>

            <div className="token-box">
              <div>
                <strong>当前驱动状态：</strong>
                {usingCloud
                  ? `魔搭云端大模型（${serverModel}）`
                  : '本地确定性推演引擎（免密钥可完整通关）'}
              </div>
              <label style={{ color: 'var(--ink-muted)' }}>
                可选：填入个人魔搭访问令牌（仅存当前浏览器内存，用于实时云端推理）
              </label>
              <input
                className="clash-input"
                type="password"
                value={userApiKey}
                onChange={(e) => setUserApiKey(e.target.value)}
                placeholder="ms-xxxxxxxx（留空则优先用服务端配置或本地推演）"
              />
            </div>

            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              每轮角色行动均经确定性规则层校验阈值（防备 ≥ 80 才可锁档、破绽 ≥ 75 且铁证命中触发交底、反咬压低对方防备至 ≤ 40 解锁私密证词）。
            </div>

            {state.auditLog.length === 0 ? (
              <div className="audit-item" style={{ color: 'var(--ink-muted)' }}>
                尚未发起对质。完成任意一轮举证对质后，此处将透明记录模型提案与规则层校验结果。
              </div>
            ) : (
              state.auditLog.map((entry) => (
                <div className="audit-item" key={entry.round}>
                  <div>
                    <strong>
                      第 {entry.round} 轮 · {entry.targetNpcName}
                    </strong>
                    <span className={`audit-tag ${entry.approved ? 'ok' : 'rej'}`}>
                      {entry.approved ? '规则核验通过' : '越权拦截重算'}
                    </span>
                  </div>
                  <div style={{ color: 'var(--ink-muted)', margin: '3px 0' }}>
                    对质：{entry.pairLabels[0]} × {entry.pairLabels[1]}
                    {' · '}
                    引擎：{entry.engineSource === 'modelscope-api' ? '魔搭大模型' : '本地推演'}
                  </div>
                  <div>{entry.auditSummary}</div>
                </div>
              ))
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
