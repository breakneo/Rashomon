import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { CaseDefinition } from '../engine/types';
import { FIRST_CASE_ID } from '../engine/progression';
import {
  TACTIC_META,
  applyReverseTurn,
  buildContextualRhetoricChips,
  createReverseState,
  evaluateReverseTurnLocal,
  getAllyStance,
  getReverseMood,
  type ReverseGameState,
  type ReverseTactic,
} from '../engine/reverseMode';
import type { UserLlmProvider } from '../services/aiClient';
import {
  buildReverseCheckpoint,
  clearReverseSession,
  restoreReverseStateFromCheckpoint,
  saveReverseSession,
  type ReverseSessionCheckpoint,
} from '../services/sessionCheckpointStore';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine, type VoiceRole } from '../audio/voiceEngine';
import { VoiceInputController } from '../audio/voiceInput';
import { Portrait } from './Portrait';

interface Props {
  caseDef: CaseDefinition;
  userApiKey: string;
  userProvider: UserLlmProvider;
  userModel: string;
  userDashScopeKey: string;
  initialCheckpoint?: ReverseSessionCheckpoint | null;
  onCheckpointSync?: (cp: ReverseSessionCheckpoint | null) => void;
  onExit: () => void;
  onSwitchStandard: () => void;
}

const REVERSE_TOUR_KEY = 'rashomon_reverse_tour_done';

const REVERSE_TOUR_STEPS = [
  {
    title: '一、易位求生 · 金蝉脱壳',
    body: '此局你不再是秉笔史官，而是身陷旧案的涉案之人。顶住当堂主审 4 轮铁证拷问、守住「主审怀疑度」不破百，便能熬过五更、全身而退。',
  },
  {
    title: '二、同堂博弈 · 囚徒困境',
    body: '留神同堂另两人的同盟态势：双双「守盟」可压低主审怀疑；若对方心生猜忌抢先反水，你将独扛暗箭；抢先「甩锅」虽可立减重嫌，却会彻底激怒同伙下轮报复。',
  },
  {
    title: '三、读证寻隙 · 巧辞应对',
    body: '左侧为主审拍出的呈堂物证与你此前的原话（支持点击重听原声）。你可以点选快捷托词改写，也可以直接打字或点麦克风口述辩解。',
  },
  {
    title: '四、当堂执词 · 见招拆招',
    body: '紧扣时辰、地点、物证漏洞或同僚行迹作答，更容易蒙混过关；若敷衍重复、前言不搭后语，主审怀疑度会骤升。',
  },
];

function readReverseTourDone(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(REVERSE_TOUR_KEY) === '1';
  } catch {
    return false;
  }
}

function markReverseTourDone() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(REVERSE_TOUR_KEY, '1');
  } catch {
    // 忽略无痕模式写入受限
  }
}

/**
 * 易位自辩 · 金蝉脱壳（完全沉浸式公堂视角，零出戏术语，零新增预录配音）
 */
export const ReverseArena: React.FC<Props> = ({
  caseDef,
  userApiKey,
  userProvider,
  userModel,
  userDashScopeKey,
  initialCheckpoint,
  onCheckpointSync,
  onExit,
  onSwitchStandard,
}) => {
  const initialRestored =
    initialCheckpoint && initialCheckpoint.caseId === caseDef.id
      ? restoreReverseStateFromCheckpoint(caseDef, initialCheckpoint)
      : null;
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(() => initialRestored?.npc.id ?? null);
  const [rev, setRev] = useState<ReverseGameState | null>(() => initialRestored);
  const [tactic, setTactic] = useState<ReverseTactic>('excuse');
  const [targetNpcId, setTargetNpcId] = useState<string>(() => {
    if (!initialRestored) return '';
    return caseDef.npcs.find((n) => n.id !== initialRestored.npc.id)?.id ?? '';
  });
  const [defense, setDefense] = useState('');
  const [busy, setBusy] = useState(false);
  const [voiceSnap, setVoiceSnap] = useState(() => voiceEngine.getSnapshot());
  const [voiceRecState, setVoiceRecState] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [voiceToast, setVoiceToast] = useState('');
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [memoTab, setMemoTab] = useState<'slips' | 'spoken'>('slips');

  const voiceCtrlRef = useRef<VoiceInputController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const defenseAutoFilledRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setVoiceToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setVoiceToast(''), 3200);
  }, []);

  useEffect(() => {
    voiceCtrlRef.current = new VoiceInputController();
    const unsub = voiceEngine.subscribe(setVoiceSnap);
    return () => {
      unsub();
      voiceCtrlRef.current?.cancel();
      voiceEngine.stop();
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    voiceCtrlRef.current?.configure({ userDashScopeKey });
  }, [userDashScopeKey]);

  useEffect(() => {
    soundEngine.playCue('play', caseDef.bgmTheme);
  }, [caseDef.bgmTheme]);

  // 易位自辩进行中实时自动持久化；结案时自动清理
  useEffect(() => {
    if (!rev) return;
    if (rev.ending) {
      clearReverseSession();
      onCheckpointSync?.(null);
      return;
    }
    const cp = buildReverseCheckpoint(rev);
    if (cp) {
      saveReverseSession(cp);
      onCheckpointSync?.(cp);
    }
  }, [rev, onCheckpointSync]);

  const currentChallenge = rev && !rev.ending ? rev.challenges[rev.roundIndex] : null;

  const speakEvidence = useCallback(() => {
    if (!currentChallenge) return;
    const url = voiceEngine.resolveStaticUrl({
      npcId: currentChallenge.evidenceVoiceRole as VoiceRole,
      text: currentChallenge.evidenceVoiceText,
    });
    if (!url) return;
    void voiceEngine.speak({
      id: `rev-ev-${caseDef.id}-${currentChallenge.round}`,
      text: currentChallenge.evidenceVoiceText,
      npcId: currentChallenge.evidenceVoiceRole as VoiceRole,
    });
  }, [caseDef.id, currentChallenge]);

  // 每轮主审亮出呈堂铁证时，自动复播该证词/物证已有预录原声（零新增配音）
  useEffect(() => {
    if (!currentChallenge || tourOpen) return;
    speakEvidence();
  }, [currentChallenge, tourOpen, speakEvidence]);

  const startAsNpc = (npcId: string) => {
    voiceEngine.unlock();
    soundEngine.playClash(false);
    clearReverseSession();
    onCheckpointSync?.(null);
    const next = createReverseState(caseDef, npcId);
    const firstOther = caseDef.npcs.find((n) => n.id !== npcId)?.id ?? '';
    setSelectedNpcId(npcId);
    setTargetNpcId(firstOther);
    setRev(next);
    setTactic('excuse');
    setDefense('');
    // 分级引导：仅卷宗壹《烛影斧声》首次进入自动弹出引导，其余卷宗绝不自动弹出（仅可点右上角「引导」查看）
    if (caseDef.id === FIRST_CASE_ID && !readReverseTourDone()) {
      setTourStep(0);
      setTourOpen(true);
    }
  };

  const openTourManually = () => {
    setTourStep(0);
    setTourOpen(true);
  };

  const closeTour = useCallback(() => {
    if (caseDef.id === FIRST_CASE_ID) markReverseTourDone();
    setTourOpen(false);
  }, [caseDef.id]);

  // P1-7：Escape 键关闭易位自辩内全部弹层
  useEffect(() => {
    if (!tourOpen && !exitConfirmOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      if (exitConfirmOpen) setExitConfirmOpen(false);
      else if (tourOpen) closeTour();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [tourOpen, exitConfirmOpen, closeTour]);

  const requestExitReverse = () => {
    if (rev && !rev.ending && rev.history.length > 0) {
      setExitConfirmOpen(true);
      return;
    }
    onExit();
  };

  const handleSelectTactic = (nextTactic: ReverseTactic) => {
    setTactic(nextTactic);
    if (!rev || !currentChallenge) return;
    const otherNpcs = caseDef.npcs.filter((n) => n.id !== rev.npc.id);
    if (nextTactic === 'frame' && otherNpcs.length > 0) {
      const resolvedTarget = otherNpcs.find((o) => o.id === targetNpcId) ?? otherNpcs[0];
      if (resolvedTarget.id !== targetNpcId) {
        setTargetNpcId(resolvedTarget.id);
      }
      if (!defense.trim() || defenseAutoFilledRef.current) {
        const chips = buildContextualRhetoricChips(currentChallenge, 'frame', resolvedTarget.name);
        if (chips[0]) {
          setDefense(chips[0].text);
          defenseAutoFilledRef.current = true;
        }
      }
    } else if (defenseAutoFilledRef.current) {
      const chips = buildContextualRhetoricChips(currentChallenge, nextTactic);
      if (chips[0]) {
        setDefense(chips[0].text);
        defenseAutoFilledRef.current = true;
      }
    }
  };

  const handleSelectTargetNpc = (nextId: string) => {
    setTargetNpcId(nextId);
    if (!rev || !currentChallenge) return;
    const target = caseDef.npcs.find((n) => n.id === nextId);
    if (tactic === 'frame' && target && (!defense.trim() || defenseAutoFilledRef.current)) {
      const chips = buildContextualRhetoricChips(currentChallenge, 'frame', target.name);
      if (chips[0]) {
        setDefense(chips[0].text);
        defenseAutoFilledRef.current = true;
      }
    }
  };

  const stopVoiceCapture = useCallback(async () => {
    const ctrl = voiceCtrlRef.current;
    if (!ctrl || !ctrl.isActive()) return;
    setVoiceRecState('transcribing');
    const res = await ctrl.stop();
    setVoiceRecState('idle');
    if (res.ok && res.text) {
      const recognized = res.text;
      setDefense((prev) => (prev.trim() ? `${prev.trim()}，${recognized}` : recognized));
      showToast('已录入语音自辩');
    } else if (res.error) {
      showToast(res.error);
    }
  }, [showToast]);

  const toggleVoiceInput = async () => {
    if (busy || voiceRecState === 'transcribing') return;
    const ctrl = voiceCtrlRef.current;
    if (!ctrl) return;
    if (voiceRecState === 'recording') {
      await stopVoiceCapture();
      return;
    }
    setVoiceRecState('recording');
    const started = await ctrl.start(
      () => {
        void stopVoiceCapture();
      },
      (partial) => setDefense(partial)
    );
    if (!started.ok) {
      setVoiceRecState('idle');
      showToast(started.error || '无法开启语音输入');
    }
  };

  const submitDefense = async () => {
    if (!rev || !currentChallenge || busy || rev.ending) return;
    const text = defense.trim();
    if (!text) return;

    if (voiceRecState === 'recording') {
      voiceCtrlRef.current?.cancel();
      setVoiceRecState('idle');
    }

    voiceEngine.unlock();
    voiceEngine.stop();
    setBusy(true);

    const others = caseDef.npcs.filter((n) => n.id !== rev.npc.id);
    const targetNpc = others.find((n) => n.id === targetNpcId) ?? others[0];
    const allyStatusSummary = rev.allies
      .map((a) => `${a.name}（${getAllyStance(a.trust).label}，信任${a.trust}）`)
      .join('；');

    let turnResult = null;
    try {
      const resp = await fetch('/api/reverse-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseTitle: caseDef.title,
          eraSetting: caseDef.eraSetting || caseDef.eraLine,
          interrogatorRole: caseDef.interrogatorRole || caseDef.playerRole,
          playerNpcName: rev.npc.name,
          playerNpcTitle: rev.npc.title,
          playerNpcSecret: rev.npc.secretMotive,
          otherNpcNames: others.map((n) => n.name),
          allyStatusSummary,
          round: currentChallenge.round,
          maxRounds: rev.challenges.length,
          suspicion: rev.suspicion,
          poise: rev.poise,
          challengePairSummary: `你的证词「${currentChallenge.mySlipSummary}」 vs ${currentChallenge.evidenceLabel}（${currentChallenge.evidenceText.slice(0, 80)}）`,
          challengePrompt: currentChallenge.interrogatorPrompt,
          tactic,
          tacticLabel: TACTIC_META[tactic].label,
          targetNpcName: tactic === 'frame' ? targetNpc?.name : undefined,
          playerDefense: text,
          historySummary: rev.history.map((h) => `第${h.round}轮[${h.tacticLabel}/${h.dilemmaLabel}]:${h.verdictTag}`).join('；'),
          userApiKey,
          userProvider,
          userModel,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.ok) {
          turnResult = {
            verdictTag: data.verdictTag,
            coherence: data.coherence,
            suspicionDelta: data.suspicionDelta,
            poiseDelta: data.poiseDelta,
            interrogatorReply: data.interrogatorReply,
            accompliceNote: data.accompliceNote,
            engineSource: 'modelscope-api' as const,
            modelName: data.modelName,
          };
        }
      }
    } catch {
      // 无网络或超时无缝切回本地规则裁判
    }

    if (!turnResult) {
      turnResult = evaluateReverseTurnLocal(rev, tactic, text, targetNpc?.id);
    }

    const next = applyReverseTurn(rev, {
      tactic,
      playerDefense: text,
      targetNpcId: targetNpc?.id,
      result: turnResult,
    });

    const caught = turnResult.verdictTag === '露出马脚' || turnResult.verdictTag === '自相矛盾';
    const latestRec = next.history.at(-1);
    soundEngine.playClash(caught);
    if (latestRec?.accompliceNote) {
      const tone =
        latestRec.dilemmaOutcome === 'first_strike' || latestRec.dilemmaOutcome === 'mutual_bite'
          ? 'angry'
          : latestRec.dilemmaOutcome === 'betrayed' || caught
            ? 'panic'
            : 'scoff';
      setTimeout(() => soundEngine.playInterject(tone), 260);
    }
    if (next.ending) {
      setTimeout(() => soundEngine.playStamp(), 420);
    }

    setRev(next);
    setDefense('');
    defenseAutoFilledRef.current = false;
    setBusy(false);
  };

  const tourModal = tourOpen ? (
    <div className="modal" onClick={closeTour}>
      <div className="modal-box rev-tour-box" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h3>易位自辩 · 脱身指南（{tourStep + 1}/{REVERSE_TOUR_STEPS.length}）</h3>
          <button type="button" className="btn-ghost sm" onClick={closeTour}>跳过</button>
        </header>
        <div className="rev-tour-step">
          <h4>{REVERSE_TOUR_STEPS[tourStep].title}</h4>
          <p>{REVERSE_TOUR_STEPS[tourStep].body}</p>
        </div>
        <div className="rev-tour-dots">
          {REVERSE_TOUR_STEPS.map((st, idx) => (
            <i key={st.title} className={idx === tourStep ? 'on' : ''} />
          ))}
        </div>
        <div className="rev-tour-actions">
          {tourStep > 0 && (
            <button type="button" className="btn-ghost sm" onClick={() => setTourStep((s) => s - 1)}>
              上一步
            </button>
          )}
          {tourStep < REVERSE_TOUR_STEPS.length - 1 ? (
            <button type="button" className="btn-primary sm" onClick={() => setTourStep((s) => s + 1)}>
              下一步
            </button>
          ) : (
            <button type="button" className="btn-primary sm" onClick={closeTour}>
              明白了，开始周旋
            </button>
          )}
        </div>
      </div>
    </div>
  ) : null;

  // 选角入局界面
  if (!rev) {
    return (
      <section className="reverse-shell">
        <div className="reverse-head">
          <div>
            <span className="reverse-kicker">易位自辩 · 金蝉脱壳</span>
            <h2>择一身入局，于公堂之上全身而退</h2>
            <p className="reverse-sub">
              这一回，你不再执笔问案，而是身陷《{caseDef.title}》的涉案之人。面对主审官连环铁证与同僚暗中拆台，你须权衡囚徒博弈：是死守同盟、巧辞圆谎，还是抢先祸水东引——熬过五更、洗脱重嫌，方能金蝉脱壳！
            </p>
          </div>
          <div className="reverse-head-btns">
            <button type="button" className="btn-ghost sm" onClick={openTourManually}>引导</button>
            <button type="button" className="btn-ghost sm" onClick={onSwitchStandard}>切回史官勘问</button>
            <button type="button" className="btn-ghost sm" onClick={onExit}>返回首页</button>
          </div>
        </div>

        <div className="reverse-pick-grid">
          {caseDef.npcs.map((n) => (
            <div key={n.id} className="reverse-pick-card">
              <Portrait portraitKey={n.portraitKey} mood="calm" name={n.name} size="md" />
              <div className="reverse-pick-info">
                <strong>{n.name}</strong>
                <span>{n.title}</span>
                <p>{n.shortDesc}</p>
                <div className="reverse-secret-box">
                  <b>须极力遮掩的过失</b>
                  <em>{n.secretMotive}</em>
                </div>
              </div>
              <button type="button" className="btn-primary" onClick={() => startAsNpc(n.id)}>
                化身 {n.name} · 入堂自辩
              </button>
            </div>
          ))}
        </div>
        {tourModal}
      </section>
    );
  }

  const others = caseDef.npcs.filter((n) => n.id !== rev.npc.id);
  const activeTargetNpc = others.find((n) => n.id === targetNpcId) ?? others[0];
  const mySlips = caseDef.slips.filter((s) => s.npcId === rev.npc.id);
  const contextualChips = currentChallenge
    ? buildContextualRhetoricChips(currentChallenge, tactic, activeTargetNpc?.name)
    : [];
  const myMood = getReverseMood(rev.suspicion, rev.poise);
  const lastTurn = rev.history.at(-1);
  const hasEvidenceVoice = Boolean(
    currentChallenge &&
      voiceEngine.resolveStaticUrl({
        npcId: currentChallenge.evidenceVoiceRole as VoiceRole,
        text: currentChallenge.evidenceVoiceText,
      })
  );

  // 逆向结局界面
  if (rev.ending) {
    return (
      <section className="reverse-shell reverse-ended">
        <div className="reverse-end-card">
          <div className="reverse-end-stamp">{rev.ending.stamp}</div>
          <span className="reverse-kicker">{rev.ending.grade} · 化身 {rev.npc.name}</span>
          <h2>{rev.ending.title}</h2>
          <p className="reverse-end-body">{rev.ending.body}</p>
          <div className="reverse-end-stats">
            <span>终局主审怀疑度 <b>{rev.suspicion}/100</b></span>
            <span>终局神色镇定 <b>{rev.poise}/100</b></span>
            <span>历经交锋 <b>{rev.history.length} 轮</b></span>
          </div>
          <div className="reverse-log">
            <h4>公堂周旋录</h4>
            {rev.history.map((h) => (
              <div key={h.round} className="reverse-log-item">
                <div className="rli-head">
                  <b>第 {h.round} 轮 · {h.watchLabel} · {h.tacticLabel}（{h.dilemmaLabel}）</b>
                  <em className={`verdict-pill tag-${h.verdictTag}`}>{h.verdictTag}（自圆其说 {h.coherence}）</em>
                </div>
                <p className="rli-mine">你当堂辩称：「{h.playerDefense}」</p>
                <p className="rli-judge">{h.interrogatorReply}</p>
              </div>
            ))}
          </div>
          <div className="reverse-end-actions">
            <button type="button" className="btn-primary" onClick={() => setRev(null)}>换一身再周旋</button>
            <button type="button" className="btn-ghost" onClick={() => selectedNpcId && startAsNpc(selectedNpcId)}>再以{rev.npc.name}重辩</button>
            <button type="button" className="btn-ghost" onClick={onSwitchStandard}>切回史官勘问</button>
            <button type="button" className="btn-ghost" onClick={onExit}>返回首页</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="reverse-shell">
      <div className="reverse-topbar">
        <div className="reverse-status-left">
          <span className="reverse-kicker">易位自辩 · 《{caseDef.title}》</span>
          <strong>第 {currentChallenge!.round} / {rev.challenges.length} 轮 · {currentChallenge!.watchLabel}</strong>
        </div>
        <div className="reverse-meters">
          <div className={`rev-meter ${rev.suspicion >= 75 ? 'danger' : ''}`}>
            <span>主审怀疑度</span>
            <div className="bar crack"><i style={{ width: `${rev.suspicion}%` }} /></div>
            <em>{rev.suspicion}/100</em>
          </div>
          <div className="rev-meter">
            <span>神色镇定</span>
            <div className="bar guard"><i style={{ width: `${rev.poise}%` }} /></div>
            <em>{rev.poise}</em>
          </div>
        </div>
        <div className="reverse-top-btns">
          <button type="button" className="btn-ghost sm" onClick={openTourManually} title="查看易位自辩玩法引导">引导</button>
          <button type="button" className="btn-ghost sm" onClick={requestExitReverse}>离席</button>
        </div>
      </div>

      {/* 囚徒困境：同堂其余涉案人同盟态势条 */}
      <div className="rev-allies-bar">
        <span className="rev-allies-label">同堂博弈态势</span>
        <div className="rev-allies-list">
          {rev.allies.map((ally) => {
            const st = getAllyStance(ally.trust);
            return (
              <div key={ally.npcId} className={`rev-ally-pill stance-${st.tone}`}>
                <Portrait portraitKey={ally.portraitKey} mood={st.tone === 'hostile' ? 'guarded' : 'calm'} name={ally.name} size="sm" />
                <div>
                  <strong>{ally.name}</strong>
                  <span>{st.label} · 信任 {ally.trust}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {lastTurn && (
        <div className="reverse-prev-verdict">
          <div className="rpv-head">
            <div className="rpv-pills">
              <em className={`verdict-pill tag-${lastTurn.verdictTag}`}>上轮评断 · {lastTurn.verdictTag}</em>
              <em className={`dilemma-pill out-${lastTurn.dilemmaOutcome}`}>博弈结算 · {lastTurn.dilemmaLabel}</em>
            </div>
            <span>
              怀疑 {lastTurn.suspicionDelta >= 0 ? `+${lastTurn.suspicionDelta}` : lastTurn.suspicionDelta} · 镇定{' '}
              {lastTurn.poiseDelta >= 0 ? `+${lastTurn.poiseDelta}` : lastTurn.poiseDelta}
            </span>
          </div>
          <p>{lastTurn.interrogatorReply}</p>
          <div className="rpv-dilemma">{lastTurn.dilemmaSummary}</div>
          {lastTurn.accompliceNote && lastTurn.accompliceNpcName && (
            <div className="rpv-accomplice">
              <b>{lastTurn.accompliceNpcName} 当堂反应：</b>「{lastTurn.accompliceNote}」
            </div>
          )}
        </div>
      )}

      <div className="reverse-arena-grid">
        {/* 左：当堂主审官呈堂发难 */}
        <div className="reverse-judge-card">
          <div className="rjc-head">
            <span className="rjc-badge">当堂主审 · {caseDef.interrogatorRole || caseDef.playerRole}</span>
            {voiceSnap.enabled && hasEvidenceVoice && (
              <button type="button" className="voice-btn sm" onClick={speakEvidence}>
                <span className="voice-wave" aria-hidden="true"><i /><i /><i /></span>
                <span>重听呈证原声</span>
              </button>
            )}
          </div>
          <p className="rjc-question">{currentChallenge!.interrogatorPrompt}</p>
          <div className="rjc-evidence">
            <b>{currentChallenge!.evidenceLabel}</b>
            <p>{currentChallenge!.evidenceText}</p>
          </div>
          <div className="rjc-my-old">
            <b>本轮被质询的原话（{currentChallenge!.mySlipTimeLabel}）</b>
            <p>{currentChallenge!.mySlipText}</p>
          </div>

          {/* 自辩人卷宗备忘：查看自己全部 4 条原供与本局已发辩词，防止前后穿帮 */}
          <div className="rev-memo-box">
            <div className="rev-memo-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={memoTab === 'slips'}
                className={`rev-memo-tab ${memoTab === 'slips' ? 'on' : ''}`}
                onClick={() => setMemoTab('slips')}
              >
                我的全部原供（{mySlips.length}）
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={memoTab === 'spoken'}
                className={`rev-memo-tab ${memoTab === 'spoken' ? 'on' : ''}`}
                onClick={() => setMemoTab('spoken')}
              >
                本局已发辩词（{rev.history.length}）
              </button>
            </div>
            {memoTab === 'slips' ? (
              <ul className="rev-memo-list">
                {mySlips.map((sl) => {
                  const slot = caseDef.timeSlots[sl.timeIndex];
                  const isFocus = sl.id === currentChallenge!.mySlipId;
                  return (
                    <li key={sl.id} className={`rev-memo-slip ${isFocus ? 'focus' : ''} ${sl.locked ? 'secret' : ''}`}>
                      <div className="rms-head">
                        <strong>{slot?.label ?? `时辰${sl.timeIndex + 1}`} · {sl.location}</strong>
                        {isFocus && <em className="rms-tag focus">本轮焦点</em>}
                        {sl.locked && <em className="rms-tag secret">袖中暗藏 · 切忌说漏</em>}
                      </div>
                      <p>{sl.originalText}</p>
                    </li>
                  );
                })}
              </ul>
            ) : rev.history.length === 0 ? (
              <p className="rev-memo-empty">尚未发声辩解；自辩提交后，你立下的每一句托词都将归档于此，便于后续自圆其说。</p>
            ) : (
              <ul className="rev-memo-list">
                {rev.history.map((h) => (
                  <li key={h.round} className="rev-memo-spoken">
                    <div className="rms-head">
                      <strong>
                        第 {h.round} 轮 · {h.watchLabel} · {h.tacticLabel}
                        {h.targetNpcName ? `→${h.targetNpcName}` : ''}
                      </strong>
                      <em className={`verdict-pill tag-${h.verdictTag}`}>{h.verdictTag}</em>
                    </div>
                    <p>「{h.playerDefense}」</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* 右：涉案人当堂自辩 */}
        <div className="reverse-player-card">
          <div className="rpc-actor">
            <Portrait portraitKey={rev.npc.portraitKey} mood={myMood} name={rev.npc.name} size="md" reacting={busy} />
            <div>
              <strong>你正化身 · {rev.npc.name}</strong>
              <span>{rev.npc.title}</span>
              <p className="rpc-secret">须遮掩的过失：{rev.npc.secretMotive}</p>
            </div>
          </div>

          <div className="rpc-tactics">
            {(['deny', 'excuse', 'frame'] as ReverseTactic[]).map((tk) => (
              <button
                key={tk}
                type="button"
                className={`tactic-btn ${tactic === tk ? 'on' : ''}`}
                onClick={() => handleSelectTactic(tk)}
                title={TACTIC_META[tk].hint}
              >
                <strong>{TACTIC_META[tk].label}</strong>
                <span>{TACTIC_META[tk].badge}</span>
              </button>
            ))}
          </div>

          {tactic === 'frame' && others.length > 0 && (
            <div className="rpc-target-row">
              <span>抢先将矛头引向：</span>
              {others.map((o) => {
                const bond = rev.allies.find((a) => a.npcId === o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={`era-chip ${targetNpcId === o.id ? 'on' : ''}`}
                    onClick={() => handleSelectTargetNpc(o.id)}
                  >
                    {o.name}{bond ? `（${getAllyStance(bond.trust).label}）` : ''}
                  </button>
                );
              })}
            </div>
          )}

          <div className="rpc-quick-chips">
            <span>
              参考托词（已按「{TACTIC_META[tactic].label}
              {tactic === 'frame' && activeTargetNpc ? ` → ${activeTargetNpc.name}` : ''}」联动生成，点选可改写）：
            </span>
            <div className="rpc-chip-row">
              {contextualChips.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  className="preset-chip"
                  onClick={() => {
                    setDefense(q.text);
                    defenseAutoFilledRef.current = true;
                  }}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`rpc-textarea-wrap ${voiceRecState}`}>
            <textarea
              className="rpc-textarea"
              rows={4}
              maxLength={240}
              value={defense}
              onChange={(e) => {
                defenseAutoFilledRef.current = false;
                setDefense(e.target.value);
              }}
              placeholder={
                voiceRecState === 'recording'
                  ? '正在聆听你的公堂自辩，点击麦克风结束…'
                  : voiceRecState === 'transcribing'
                    ? '正在记言入卷…'
                    : `以${rev.npc.name}口吻当堂辩解……可用文字或右侧麦克风口述`
              }
              disabled={busy || voiceRecState === 'transcribing'}
            />
            <button
              type="button"
              className={`dock-mic rpc-mic ${voiceRecState}`}
              disabled={busy || voiceRecState === 'transcribing'}
              onClick={() => void toggleVoiceInput()}
              aria-label={voiceRecState === 'recording' ? '结束录音并识别' : '语音输入辩解'}
              title={voiceRecState === 'recording' ? '点击结束录音' : '点击语音输入辩解'}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="22" />
              </svg>
            </button>
          </div>
          {voiceToast && <div className="rpc-voice-toast" role="status">{voiceToast}</div>}

          <div className="rpc-footer">
            <span className="rpc-tip">{TACTIC_META[tactic].hint}</span>
            <button
              type="button"
              className="btn-primary"
              disabled={busy || defense.trim().length < 2}
              onClick={() => void submitDefense()}
            >
              {busy ? '主审权衡中…' : '当堂执词'}
            </button>
          </div>
        </div>
      </div>
      {tourModal}
      {exitConfirmOpen && (
        <div className="modal" onClick={() => setExitConfirmOpen(false)} role="dialog" aria-modal="true" aria-label="确认离席">
          <div className="modal-box confirm-modal-box" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3>确认离开本局自辩？</h3>
              <button type="button" className="btn-ghost sm" onClick={() => setExitConfirmOpen(false)}>关闭</button>
            </header>
            <p className="modal-intro">
              当前已周旋至第 {rev.roundIndex + 1} 轮，本局易位自辩进度已自动暂存于本机，返回首页后可随时续辩。
            </p>
            <div className="confirm-modal-actions">
              <button type="button" className="btn-ghost" onClick={() => setExitConfirmOpen(false)}>继续自辩</button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setExitConfirmOpen(false);
                  onExit();
                }}
              >
                暂存并返回首页
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
