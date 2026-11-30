import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ZHUYING_CASE } from '../cases/zhuying';
import { applyClash, createInitialGameState, factStatus, getCardLabel, previewClash, resolveVerdict, RULES } from '../engine/gameReducer';
import type { GameState, NpcState, TestimonySlip } from '../engine/types';
import { fetchServerStatus, requestClashProposal } from '../services/aiClient';
import { soundEngine } from '../audio/soundEngine';
import { Portrait, art } from './Portrait';
import { Emblem } from './Emblem';
import { GlossText } from './GlossText';
import { HomeCover } from './HomeCover';
import { OpeningCinematic } from './OpeningCinematic';
import { HistoryModal } from './HistoryModal';
import { Cutscene } from './Cutscene';
import { VerdictDesk } from './VerdictDesk';
import { EndingScreen } from './EndingScreen';

const MOOD_TEXT = { calm: '从容', guarded: '强硬', sweating: '心虚', broken: '动摇' } as const;
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];
const fresh = () => createInitialGameState(ZHUYING_CASE);

export const App: React.FC = () => {
  const [state, setState] = useState<GameState>(fresh);
  const [question, setQuestion] = useState('');
  const [muted, setMuted] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<string>(ZHUYING_CASE.npcs[0].id);
  const [hintSeen, setHintSeen] = useState(false);
  const [serverInfo, setServerInfo] = useState({ hasServerApiKey: false, modelName: '' });
  const [userApiKey, setUserApiKey] = useState('');
  const [flipIds, setFlipIds] = useState<string[]>([]);
  const glossary = state.caseDef.glossary;

  useEffect(() => {
    void fetchServerStatus().then(setServerInfo);
    return () => soundEngine.stopBgm();
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (state.phase === 'opening') soundEngine.playCue('opening');
    if (state.phase === 'playing' || state.phase === 'briefing') soundEngine.playCue('play');
    if (state.phase === 'ended') soundEngine.playCue('ending');
  }, [state.phase]);

  const focused = useMemo(() => {
    const id = state.focusedCardId ?? state.selectedIds[state.selectedIds.length - 1];
    if (!id) return null;
    const slip = state.slips.find((s) => s.id === id);
    if (slip) return { label: getCardLabel(state, id), slip };
    const ev = state.caseDef.evidences.find((e) => e.id === id);
    return ev ? { label: `物证 · ${ev.title}`, ev } : null;
  }, [state]);

  const toggleMute = () => {
    setMuted((m) => {
      soundEngine.setMuted(!m);
      return !m;
    });
  };

  const pick = (id: string, locked?: boolean) => {
    setState((s) => ({ ...s, focusedCardId: id }));
    if (locked || state.busy) return;
    soundEngine.playSelect();
    setState((s) => {
      if (s.selectedIds.includes(id)) return { ...s, selectedIds: s.selectedIds.filter((x) => x !== id) };
      return { ...s, selectedIds: s.selectedIds.length >= 2 ? [s.selectedIds[1], id] : [...s.selectedIds, id] };
    });
  };

  const clash = async () => {
    if (state.selectedIds.length < 2 || state.busy || state.candles <= 0) return;
    const [a, b] = state.selectedIds;
    const before = state;
    setState((s) => ({ ...s, busy: true }));
    const proposal = await requestClashProposal({ state: before, idA: a, idB: b, question, userApiKey });
    const next = applyClash(before, a, b, proposal, question);
    const hit = next.cutscene?.outcome === 'hit';
    soundEngine.playClash(hit);
    if (next.cutscene?.unlockedSecretNpcId || next.cutscene?.confessedNpcId) setTimeout(() => soundEngine.playUnlock(), 500);
    const changed = next.slips.filter((s, i) => s.version !== before.slips[i].version).map((s) => s.id);
    setFlipIds(changed);
    setQuestion('');
    setHintSeen(true);
    setState(next);
  };

  const closeCut = () => {
    setState((s) => ({ ...s, cutscene: null, phase: s.candles <= 0 ? 'verdict' : s.phase }));
    setTimeout(() => setFlipIds([]), 900);
  };

  const finishOpening = useCallback(() => setState((s) => (s.phase === 'opening' ? { ...s, phase: 'briefing' } : s)), []);
  const restart = () => {
    setMobileTab(ZHUYING_CASE.npcs[0].id);
    setState({ ...fresh(), phase: 'playing' });
  };
  const goHome = () => {
    soundEngine.stopBgm();
    setMobileTab(ZHUYING_CASE.npcs[0].id);
    setState(fresh());
  };

  const provenCount = state.caseDef.facts.filter((f) => factStatus(state, f.id) === 'proven').length;
  const preview = state.selectedIds.length === 2 ? previewClash(state, state.selectedIds[0], state.selectedIds[1]) : null;
  const usingCloud = serverInfo.hasServerApiKey || Boolean(userApiKey.trim());

  const renderMeters = (n: NpcState) => (
    <div className="meters">
      <div className="meter" title={`破绽：口供漏洞被戳穿的程度。达到 ${RULES.confessAt} 会吐露实情。`}>
        <span>破绽</span>
        <div className="bar crack"><i style={{ width: `${n.crack}%` }} /><b style={{ left: `${RULES.confessAt}%` }} /></div>
        <em>{n.crack}</em>
      </div>
      <div className="meter" title={`底气：对方料定你拿他没办法的把握。满 ${RULES.lockAt} 会闭口不言；被同伙当面指认后会骤失，跌至 ${RULES.secretUnlockAt} 以下会为自保交出藏着的东西。`}>
        <span>底气</span>
        <div className="bar guard"><i style={{ width: `${n.guard}%` }} /><b style={{ left: `${RULES.lockAt}%` }} /></div>
        <em>{n.guard}</em>
      </div>
    </div>
  );

  const renderSlip = (slip: TestimonySlip) => {
    const slot = state.caseDef.timeSlots[slip.timeIndex];
    const sel = state.selectedIds.includes(slip.id);
    return (
      <button
        type="button"
        key={slip.id}
        className={`slip ${sel ? 'sel' : ''} ${slip.version > 1 ? 'revised' : ''} ${slip.locked ? 'locked' : ''} ${flipIds.includes(slip.id) ? 'flip' : ''}`}
        style={{ backgroundImage: `url(${art(slot.artKey)})` }}
        onClick={() => pick(slip.id, slip.locked)}
        onMouseEnter={() => setState((s) => ({ ...s, focusedCardId: slip.id }))}
      >
        <div className="slip-shade" />
        <div className="slip-top">
          <span className="slip-time">{slot.label}</span>
          <span className="slip-loc">{slip.location}</span>
        </div>
        <div className="slip-body">
          {slip.history.map((h, i) => <s key={i}>{h}</s>)}
          <strong>{slip.locked ? '袖中藏着东西' : slip.summary}</strong>
        </div>
        {slip.lastReply && <p className="slip-reply">“{slip.lastReply.replace(/^.*?[：:]“?/, '').slice(0, 30)}…”</p>}
        {sel && <span className="slip-badge">{state.selectedIds.indexOf(slip.id) + 1}</span>}
      </button>
    );
  };

  const notesPanel = (
    <aside className={`notes ${notesOpen ? 'open' : ''}`}>
      <header>
        <h3>勘录笔记</h3>
        <span>已查实 {provenCount} / {state.caseDef.facts.length}</span>
        <button className="btn-ghost sm mobile-only" onClick={() => setNotesOpen(false)}>收起</button>
      </header>
      <ol className="facts">
        {state.caseDef.facts.map((f, i) => {
          const st = factStatus(state, f.id);
          const versions = f.versions.filter((v) => state.unlockedVersionIds.includes(v.id));
          return (
            <li key={f.id} className={`fact st-${st}`}>
              <div className="fact-q"><span>{CN_NUM[i] ?? String(i + 1)}</span>{f.question}</div>
              <ul>
                {versions.map((v) => <li key={v.id} className={v.isTruth ? 'truth' : ''}>{v.isTruth ? '✔ ' : '· '}{v.text}</li>)}
              </ul>
            </li>
          );
        })}
      </ol>
      {state.notes.length > 0 && (
        <div className="clues">
          <h4>问出来的事</h4>
          <ul>{state.notes.slice().reverse().map((n, i) => <li key={i}>{n}</li>)}</ul>
        </div>
      )}
    </aside>
  );

  const inGame = ['briefing', 'playing', 'verdict', 'ended'].includes(state.phase);

  return (
    <div className={`app phase-${state.phase}`}>
      {inGame && <div className="app-backdrop" style={{ backgroundImage: `url(${art('cover_desktop')})` }} />}

      {state.phase === 'home' && (
        <HomeCover
          onStart={() => {
            soundEngine.playSelect();
            setState((s) => ({ ...s, phase: 'opening' }));
          }}
          onHistory={() => setHistoryOpen(true)}
        />
      )}

      {state.phase === 'opening' && <OpeningCinematic caseDef={state.caseDef} onDone={finishOpening} />}

      {inGame && (
        <header className="topbar">
          <button className="brand" onClick={goHome} title="返回首页">
            <Emblem size={34} />
            <span className="brand-name">羅生門<em>{state.caseDef.orderLabel} · {state.caseDef.title}</em></span>
          </button>
          {state.phase === 'playing' && (
            <div className="candles" title="一夜烛火：每次对质烧一支；拿两件不相干的事去问，会白白多烧一支">
              {Array.from({ length: ZHUYING_CASE.candles }).map((_, i) => <i key={i} className={i < state.candles ? 'lit' : ''} />)}
              <span>余烛 {state.candles}</span>
            </div>
          )}
          <div className="top-tools">
            <button className="btn-ghost sm" onClick={() => setHistoryOpen(true)}>史料</button>
            <button className="btn-ghost sm" onClick={toggleMute}>{muted ? '无声' : '有声'}</button>
            <button className="btn-ghost sm icon" onClick={() => setSettingsOpen(true)} aria-label="设置">⚙</button>
          </div>
        </header>
      )}

      {state.phase === 'briefing' && (
        <section className="briefing">
          <div className="briefing-role">你是 · {state.caseDef.playerRole}</div>
          <h2>{state.caseDef.mission}</h2>
          <div className="briefing-cast">
            {state.npcs.map((n) => (
              <div className="cast" key={n.id}>
                <Portrait portraitKey={n.portraitKey} mood="calm" name={n.name} size="md" />
                <strong>{n.name}</strong>
                <span>{n.title}</span>
                <p>{n.shortDesc}</p>
              </div>
            ))}
          </div>
          <div className="briefing-rules">
            <div><b>怎么问</b>找出两处对不上的说法（证词与证词，或证词与物证），选中后按“对质”。抓住真破绽，对方只能改口。</div>
            <div><b>烛火</b>一夜 {state.caseDef.candles} 支，每次对质烧一支；拿不相干的两件事去问，会白白多烧一支。烛尽便要落笔。</div>
            <div><b>破绽</b>口供里的漏洞，满 {RULES.confessAt} 会彻底失守、吐露实情。</div>
            <div><b>底气</b>对方料定你拿他没办法的把握。问非所问会助长底气，满 {RULES.lockAt} 便敢闭口不言；被同伙当面指认会骤失，跌至 {RULES.secretUnlockAt} 以下会为自保交出藏着的东西。</div>
          </div>
          <button className="btn-primary btn-lg" onClick={() => setState((s) => ({ ...s, phase: 'playing' }))}>开始勘问</button>
        </section>
      )}

      {state.phase === 'playing' && (
        <div className="play">
          <main className="board">
            {!hintSeen && (
              <div className="hint">
                先试试：选 <b>贾琰 · 亥时二刻</b> 和物证 <b>雪地柱斧印痕</b>，再按“对质”。
                <button onClick={() => setHintSeen(true)}>知道了</button>
              </div>
            )}
            <div className="mobile-tabs" role="tablist" aria-label="切换人物与物证">
              {state.npcs.map((n) => {
                const slots = state.selectedIds
                  .map((id, idx) => (state.slips.some((s) => s.id === id && s.npcId === n.id) ? idx + 1 : 0))
                  .filter(Boolean);
                const changed = n.mood !== 'calm' || state.slips.some((s) => s.npcId === n.id && s.version > 1);
                return (
                  <button
                    key={n.id}
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === n.id}
                    className={`mobile-tab ${mobileTab === n.id ? 'on' : ''} ${changed ? 'alert' : ''}`}
                    onClick={() => setMobileTab(n.id)}
                  >
                    <span>{n.name}</span>
                    {slots.length > 0 && <em className="tab-badge">{slots.join('·')}</em>}
                  </button>
                );
              })}
              {(() => {
                const evSlots = state.selectedIds
                  .map((id, idx) => (state.caseDef.evidences.some((e) => e.id === id) ? idx + 1 : 0))
                  .filter(Boolean);
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === 'evidence'}
                    className={`mobile-tab ${mobileTab === 'evidence' ? 'on' : ''}`}
                    onClick={() => setMobileTab('evidence')}
                  >
                    <span>物证</span>
                    {evSlots.length > 0 && <em className="tab-badge">{evSlots.join('·')}</em>}
                  </button>
                );
              })()}
            </div>
            <div className={`grid ${mobileTab === 'evidence' ? 'mob-off' : ''}`}>
              <div className="grid-corner" />
              {state.caseDef.timeSlots.map((t) => (
                <div className="grid-time" key={t.label}>
                  <strong>{t.label}</strong>
                  <span>{t.clock} · {t.caption}</span>
                </div>
              ))}
              {state.npcs.map((n) => (
                <div className={`row ${mobileTab === n.id ? 'mob-on' : 'mob-off'}`} key={n.id}>
                  <div className={`npc mood-${n.mood} ${state.log.at(-1)?.speakerNpcId === n.id ? 'active' : ''}`}>
                    <Portrait portraitKey={n.portraitKey} mood={n.mood} name={n.name} size="md" />
                    <div className="npc-info">
                      <div className="npc-name"><strong>{n.name}</strong><span className={`mood-tag ${n.mood}`}>{MOOD_TEXT[n.mood]}</span></div>
                      <div className="npc-title">{n.title}</div>
                      {renderMeters(n)}
                    </div>
                  </div>
                  <div className="row-slips">{state.slips.filter((s) => s.npcId === n.id).map(renderSlip)}</div>
                </div>
              ))}
            </div>

            <div className="reader">
              {focused ? (
                <>
                  <span className="reader-label">{focused.label}</span>
                  {'slip' in focused && focused.slip ? (
                    <div className="reader-text">
                      <div className="reader-meta">地点：{focused.slip.location} · 在场：{focused.slip.present.join('、')}</div>
                      {focused.slip.version > 1 && <s className="reader-old"><GlossText text={focused.slip.originalText} glossary={glossary} /></s>}
                      <p><GlossText text={focused.slip.locked ? focused.slip.unlockHint ?? '' : focused.slip.currentText} glossary={glossary} /></p>
                      {focused.slip.lastReply && <p className="reader-reply">最近回应：<GlossText text={focused.slip.lastReply} glossary={glossary} /></p>}
                    </div>
                  ) : (
                    <p className="reader-text"><GlossText text={'ev' in focused && focused.ev ? focused.ev.detail : ''} glossary={glossary} /></p>
                  )}
                </>
              ) : (
                <span className="reader-empty">点任意卡片可看原话、地点与在场人物；带下划线的称谓可点看释义。</span>
              )}
            </div>

            <div className={`evidence ${mobileTab === 'evidence' ? 'mob-on' : 'mob-off'}`}>
              {state.caseDef.evidences.map((ev) => (
                <button
                  type="button"
                  key={ev.id}
                  className={`ev ${state.selectedIds.includes(ev.id) ? 'sel' : ''}`}
                  onClick={() => pick(ev.id)}
                  onMouseEnter={() => setState((s) => ({ ...s, focusedCardId: ev.id }))}
                >
                  <img src={art(ev.artKey)} alt="" draggable={false} onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />
                  <div className="ev-text"><strong>{ev.title}</strong><span>{ev.shortLabel}</span></div>
                  {state.selectedIds.includes(ev.id) && <span className="slip-badge">{state.selectedIds.indexOf(ev.id) + 1}</span>}
                </button>
              ))}
            </div>
          </main>

          {notesPanel}

          <div className="dock">
            <button className="btn-ghost sm mobile-only notes-toggle" onClick={() => setNotesOpen(true)}>笔记 {provenCount}/{state.caseDef.facts.length}</button>
            <div className="dock-slots">
              {[0, 1].map((slotIdx) => {
                const id = state.selectedIds[slotIdx];
                return (
                  <React.Fragment key={slotIdx}>
                    {slotIdx === 1 && <i>×</i>}
                    <button
                      type="button"
                      className={`dock-slot ${id ? 'on' : ''}`}
                      disabled={!id || state.busy}
                      title={id ? '点击取消选中' : undefined}
                      onClick={() => id && pick(id)}
                    >
                      <span>{id ? getCardLabel(state, id) : slotIdx === 0 ? '选第一张卡' : '选第二张卡'}</span>
                      {id && <b>×</b>}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
            <input className="dock-ask" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="附一句追问（选填）" onKeyDown={(e) => e.key === 'Enter' && void clash()} />
            <button className="btn-primary" disabled={state.selectedIds.length < 2 || state.busy} onClick={() => void clash()}>
              {state.busy ? '对方思索中…' : preview?.outcome === 'repeat' ? '再问一遍' : '对质'}
            </button>
            <button className="btn-ghost" onClick={() => setState((s) => ({ ...s, phase: 'verdict' }))}>落笔</button>
          </div>
        </div>
      )}

      {state.phase === 'verdict' && (
        <VerdictDesk
          state={state}
          onBack={() => setState((s) => ({ ...s, phase: 'playing' }))}
          onSubmit={(c) => {
            soundEngine.playStamp();
            setState((s) => resolveVerdict(s, c));
          }}
        />
      )}

      {state.phase === 'ended' && state.ending && (
        <EndingScreen state={state} onReplay={restart} onHome={goHome} onHistory={() => setHistoryOpen(true)} />
      )}

      {state.cutscene && <Cutscene state={state} cut={state.cutscene} onClose={closeCut} />}
      {historyOpen && <HistoryModal caseDef={state.caseDef} onClose={() => setHistoryOpen(false)} />}

      {settingsOpen && (
        <div className="modal" onClick={() => setSettingsOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3>设置</h3>
              <button className="btn-ghost sm" onClick={() => setSettingsOpen(false)}>关闭</button>
            </header>
            <p className="modal-intro">人物台词：{usingCloud ? `魔搭大模型（${serverInfo.modelName || 'Qwen'}）实时生成` : '本地台词（未配置模型密钥）'}。是否改口、数值变化由游戏规则决定，模型只决定人物怎么说。</p>
            <label className="field">
              <span>自带魔搭访问令牌（仅保存在本页内存）</span>
              <input type="password" value={userApiKey} onChange={(e) => setUserApiKey(e.target.value)} placeholder="ms-…" />
            </label>
            <h4 className="modal-sub">推演记录（技术）</h4>
            {state.log.length === 0 ? (
              <p className="muted">尚无记录。</p>
            ) : (
              <ul className="techlog">
                {state.log.map((l) => (
                  <li key={l.turn}>
                    第 {l.turn} 次 · {l.pairLabels.join(' × ')} · {l.outcome} · {l.engineSource === 'modelscope-api' ? l.modelName : '本地'} · 模型提议 {l.proposedAction} → 生效 {l.finalAction}
                    {!l.approved && l.rejectedReason ? `（规则驳回：${l.rejectedReason}）` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
