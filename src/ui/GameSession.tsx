import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyClash,
  canBreakSilenceByAccuse,
  countCoreRulesCleared,
  createInitialGameState,
  factStatus,
  findRule,
  getCardLabel,
  getRulesForTier,
  isNpcSilentLocked,
  previewClash,
  resolveVerdict,
} from '../engine/gameReducer';
import {
  CASE_CATEGORIES,
  buildCandleBurnFx,
  canApplyStarterDemo,
  getCandleUrgencyMeta,
  getStuckHint,
  getWatchInfo,
  isOnboardingAvailable,
  shouldAutoOpenTour,
  shouldShowStarterHintBar,
  type CandleBurnFxState,
  type CandleUrgencyLevel,
} from '../engine/progression';
import type { CaseDefinition, GameState, NpcState, TestimonySlip } from '../engine/types';
import { requestClashProposal, type ServerStatus, type UserLlmProvider } from '../services/aiClient';
import { recordCaseCompletion, type CasePlayRecord } from '../services/caseRecordsStore';
import {
  computeDailyStreak,
  recordDailyCompletion,
  type DailyChallengeSpec,
  type DailyChallengeStore,
} from '../services/dailyChallenge';
import {
  buildSessionCheckpoint,
  hasMeaningfulProgress,
  removeCaseCheckpoint,
  restoreGameStateFromCheckpoint,
  saveCaseCheckpoint,
  type ActiveSessionCheckpoint,
  type ActiveSessionsBucket,
} from '../services/sessionCheckpointStore';
import { trackMetricsEvent } from '../services/metricsClient';
import { buildCrosstalk, type CrosstalkEvent } from '../engine/crosstalk';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine, type VoiceRole } from '../audio/voiceEngine';
import { VoiceInputController } from '../audio/voiceInput';
import { art } from './art';
import { Portrait } from './Portrait';
import { Emblem } from './Emblem';
import { GlossText } from './GlossText';
import { OpeningCinematic } from './OpeningCinematic';
import { Cutscene } from './Cutscene';
import { OnboardingTour } from './OnboardingTour';
import { BriefingPanel } from './BriefingPanel';
import { CandleBar } from './CandleBar';

const VerdictDesk = lazy(() => import('./VerdictDesk').then((m) => ({ default: m.VerdictDesk })));
const EndingScreen = lazy(() => import('./EndingScreen').then((m) => ({ default: m.EndingScreen })));

const MOOD_TEXT = { calm: '从容', guarded: '强硬', sweating: '心虚', broken: '动摇' } as const;
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];
const TOUR_DONE_KEY = 'rashomon_tour_done';

function readTourDone(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(TOUR_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

function markTourDone() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(TOUR_DONE_KEY, '1');
  } catch {
    // 忽略无痕模式写入受限
  }
}

export interface GameShellMeta {
  phase: GameState['phase'];
  lowCandleUrgent: boolean;
  stageUrgency: CandleUrgencyLevel;
  stickyTopbarHeight: number;
  canReplayTour: boolean;
}

export interface GameSessionActions {
  replayTour: () => void;
  requestGoHome: () => void;
}

export interface GameSessionProps {
  caseDef: CaseDefinition;
  initialCheckpoint?: ActiveSessionCheckpoint | null;
  isDailyRun: boolean;
  dailySpec: DailyChallengeSpec;
  serverInfo: ServerStatus;
  musicMuted: boolean;
  masterVolume: number;
  voiceEnabled: boolean;
  userProvider: UserLlmProvider;
  userApiKey: string;
  userModel: string;
  userDashScopeKey: string;
  hasExternalModalOpen: boolean;
  actionsRef: React.MutableRefObject<GameSessionActions | null>;
  onShellMetaChange: (meta: GameShellMeta) => void;
  onToggleMusic: () => void;
  onToggleVoice: () => void;
  onOpenSettings: () => void;
  onOpenHistory: (caseDef: CaseDefinition) => void;
  onCheckpointsSync: (bucket: ActiveSessionsBucket) => void;
  onCaseRecordsSync: (records: Record<string, CasePlayRecord>) => void;
  onDailyStoreSync: (store: DailyChallengeStore) => void;
  onExitHome: () => void;
}

function buildInitialSessionState(
  caseDef: CaseDefinition,
  initialCheckpoint?: ActiveSessionCheckpoint | null
): { state: GameState; mobileTab: string; hintSeen: boolean } {
  if (initialCheckpoint && initialCheckpoint.caseId === caseDef.id) {
    const resumed = restoreGameStateFromCheckpoint(caseDef, initialCheckpoint);
    const validTab =
      initialCheckpoint.mobileTab &&
      (initialCheckpoint.mobileTab === 'evidence' ||
        caseDef.npcs.some((n) => n.id === initialCheckpoint.mobileTab))
        ? initialCheckpoint.mobileTab
        : caseDef.npcs[0]?.id ?? '';
    return {
      state: resumed,
      mobileTab: validTab,
      hintSeen: initialCheckpoint.hintSeen ?? resumed.turn > 0,
    };
  }
  return {
    state: { ...createInitialGameState(caseDef), phase: 'opening' },
    mobileTab: caseDef.npcs[0]?.id ?? '',
    hintSeen: false,
  };
}

export const GameSession: React.FC<GameSessionProps> = ({
  caseDef,
  initialCheckpoint,
  isDailyRun,
  dailySpec,
  serverInfo,
  musicMuted,
  masterVolume,
  voiceEnabled,
  userProvider,
  userApiKey,
  userModel,
  userDashScopeKey,
  hasExternalModalOpen,
  actionsRef,
  onShellMetaChange,
  onToggleMusic,
  onToggleVoice,
  onOpenSettings,
  onOpenHistory,
  onCheckpointsSync,
  onCaseRecordsSync,
  onDailyStoreSync,
  onExitHome,
}) => {
  const initData = useMemo(
    () => buildInitialSessionState(caseDef, initialCheckpoint),
    // 仅在会话实例首次挂载时初始化（外层以 sessionKey 控制重开与换卷）
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [state, setState] = useState<GameState>(initData.state);
  const [question, setQuestion] = useState('');
  const [voiceSnap, setVoiceSnap] = useState(() => voiceEngine.getSnapshot());
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [dailyObjectiveOpen, setDailyObjectiveOpen] = useState(false);
  const [lastDailyBadge, setLastDailyBadge] = useState<{
    objectiveTitle: string;
    objectiveDesc: string;
    bonusCleared: boolean;
    streak: number;
  } | null>(null);
  const [crosstalk, setCrosstalk] = useState<(CrosstalkEvent & { seq: number }) | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<string>(initData.mobileTab);
  const [hintSeen, setHintSeen] = useState<boolean>(initData.hintSeen);
  const [stuckHintState, setStuckHintState] = useState<{ ruleId: string; stage: 1 | 2 } | null>(null);
  const [flipIds, setFlipIds] = useState<string[]>([]);
  const [openMeterTip, setOpenMeterTip] = useState<string | null>(null);
  const [voiceRecState, setVoiceRecState] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [voiceToast, setVoiceToast] = useState('');
  const [candleFx, setCandleFx] = useState<(CandleBurnFxState & { seq: number }) | null>(null);
  const [stickyTopbarHeight, setStickyTopbarHeight] = useState(0);

  const topbarRef = useRef<HTMLElement | null>(null);
  const voiceCtrlRef = useRef<VoiceInputController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const candleFxTimerRef = useRef<number | null>(null);
  const candleFxSeqRef = useRef(0);
  const pendingCandleFxRef = useRef<CandleBurnFxState | null>(null);
  const crosstalkTimerRef = useRef<number | null>(null);
  const runMetricsRef = useRef({
    runSeq: 1,
    startedRunSeq: 0,
    startedAtMs: 0,
    firstClashSentRunSeq: 0,
  });

  const glossary = state.caseDef.glossary ?? [];
  const activePhase = state.phase;
  const activeCaseId = state.caseDef.id;
  const activeBgmTheme = state.caseDef.bgmTheme;
  const activeTurn = state.turn;

  const triggerCandleFx = useCallback((fx: CandleBurnFxState) => {
    candleFxSeqRef.current += 1;
    const seq = candleFxSeqRef.current;
    setCandleFx({ ...fx, seq });
    if (candleFxTimerRef.current !== null) clearTimeout(candleFxTimerRef.current);
    candleFxTimerRef.current = window.setTimeout(() => setCandleFx(null), fx.durationMs);
  }, []);

  const clearCandleFx = useCallback(() => {
    pendingCandleFxRef.current = null;
    if (candleFxTimerRef.current !== null) clearTimeout(candleFxTimerRef.current);
    setCandleFx(null);
  }, []);

  const showVoiceToast = useCallback((msg: string) => {
    setVoiceToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setVoiceToast(''), 3400);
  }, []);

  // 同步音频与配音设置
  useEffect(() => {
    soundEngine.setMuted(musicMuted);
  }, [musicMuted]);

  useEffect(() => {
    soundEngine.setMasterVolume(masterVolume / 100);
  }, [masterVolume]);

  useEffect(() => {
    if (voiceEngine.isEnabled() !== voiceEnabled) {
      voiceEngine.setEnabled(voiceEnabled);
    }
  }, [voiceEnabled]);

  useEffect(() => {
    voiceCtrlRef.current = new VoiceInputController();
    const unsub = voiceEngine.subscribe(setVoiceSnap);
    void voiceEngine.ensureVoiceMapLoaded();
    return () => {
      unsub();
      voiceCtrlRef.current?.cancel();
      voiceEngine.stop();
      soundEngine.stopBgm();
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
      if (candleFxTimerRef.current !== null) clearTimeout(candleFxTimerRef.current);
      if (crosstalkTimerRef.current !== null) clearTimeout(crosstalkTimerRef.current);
    };
  }, []);

  useEffect(() => {
    voiceEngine.configure({
      serverHasLocalTts: serverInfo.hasLocalTts,
      serverHasDashScope: serverInfo.hasDashScopeKey,
      userDashScopeKey,
    });
    voiceCtrlRef.current?.configure({ userDashScopeKey });
  }, [serverInfo.hasLocalTts, serverInfo.hasDashScopeKey, userDashScopeKey]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    const theme = activeBgmTheme;
    if (activePhase === 'opening') soundEngine.playCue('opening', theme);
    if (activePhase === 'playing' || activePhase === 'briefing') soundEngine.playCue('play', theme);
    if (activePhase === 'ended') soundEngine.playCue('ending', theme);
    if (activePhase === 'playing') {
      if (runMetricsRef.current.startedRunSeq !== runMetricsRef.current.runSeq) {
        runMetricsRef.current.startedRunSeq = runMetricsRef.current.runSeq;
        runMetricsRef.current.startedAtMs = Date.now();
        trackMetricsEvent('case_start', { caseId: activeCaseId });
      }
    }
    if (activePhase === 'playing' && activeTurn === 0 && shouldAutoOpenTour(activeCaseId, readTourDone())) {
      setTourOpen(true);
    }
    if (activePhase !== 'playing') {
      setTourOpen(false);
      voiceCtrlRef.current?.cancel();
      setVoiceRecState('idle');
    }
    if (activePhase === 'home' || activePhase === 'briefing' || activePhase === 'verdict') {
      voiceEngine.stop();
    }
  }, [activePhase, activeTurn, activeCaseId, activeBgmTheme]);

  // 断点续审实时落盘
  useEffect(() => {
    if ((state.phase === 'playing' || state.phase === 'verdict') && hasMeaningfulProgress(state)) {
      const cp = buildSessionCheckpoint(state, {
        isDailyRun,
        dailyDateStr: isDailyRun ? dailySpec.dateStr : undefined,
        pausedAtHome: false,
        mobileTab,
        hintSeen,
      });
      if (cp) {
        onCheckpointsSync(saveCaseCheckpoint(cp));
      }
    } else if (state.phase === 'ended') {
      onCheckpointsSync(removeCaseCheckpoint(state.caseDef.id));
    }
  }, [state, isDailyRun, dailySpec.dateStr, mobileTab, hintSeen, onCheckpointsSync]);

  // Esc 键关闭局内浮层与模态框
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || hasExternalModalOpen) return;
      if (exitConfirmOpen) {
        ev.preventDefault();
        setExitConfirmOpen(false);
      } else if (dailyObjectiveOpen) {
        ev.preventDefault();
        setDailyObjectiveOpen(false);
      } else if (tourOpen) {
        ev.preventDefault();
        markTourDone();
        setTourOpen(false);
      } else if (notesOpen) {
        ev.preventDefault();
        setNotesOpen(false);
      } else if (openMeterTip) {
        ev.preventDefault();
        setOpenMeterTip(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [hasExternalModalOpen, exitConfirmOpen, dailyObjectiveOpen, tourOpen, notesOpen, openMeterTip]);

  useEffect(() => {
    if (!dailyObjectiveOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement | null)?.closest?.('.daily-pill-wrap')) {
        setDailyObjectiveOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [dailyObjectiveOpen]);

  useEffect(() => {
    if (!openMeterTip) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement | null)?.closest?.('.meter-help-wrap')) {
        setOpenMeterTip(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [openMeterTip]);

  useEffect(() => {
    if (activePhase !== 'playing') {
      setStickyTopbarHeight(0);
      return;
    }
    const el = topbarRef.current;
    if (!el) return;
    const syncHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) setStickyTopbarHeight(h);
    };
    syncHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncHeight);
    return () => window.removeEventListener('resize', syncHeight);
  }, [activePhase, isDailyRun]);

  const watchInfo = getWatchInfo(state.candles, state.caseDef.candles, state.caseDef.difficultyTier);
  const candleUrgency = getCandleUrgencyMeta(state.candles, state.caseDef.candles);
  const stageUrgency: CandleUrgencyLevel =
    state.phase === 'playing' && state.candles > 0 ? candleUrgency.level : 'calm';
  const lowCandleUrgent = stageUrgency === 'critical';

  useEffect(() => {
    onShellMetaChange({
      phase: state.phase,
      lowCandleUrgent,
      stageUrgency,
      stickyTopbarHeight,
      canReplayTour: state.phase === 'playing' && isOnboardingAvailable(state.caseDef.id),
    });
  }, [
    state.phase,
    state.caseDef.id,
    lowCandleUrgent,
    stageUrgency,
    stickyTopbarHeight,
    onShellMetaChange,
  ]);

  const goHome = useCallback(
    (preserveCheckpoint = false) => {
      voiceEngine.stop();
      voiceCtrlRef.current?.cancel();
      setVoiceRecState('idle');
      soundEngine.stopBgm();
      if (preserveCheckpoint && hasMeaningfulProgress(state)) {
        const cp = buildSessionCheckpoint(state, {
          isDailyRun,
          dailyDateStr: isDailyRun ? dailySpec.dateStr : undefined,
          pausedAtHome: true,
          mobileTab,
          hintSeen,
        });
        if (cp) {
          onCheckpointsSync(saveCaseCheckpoint(cp));
        }
      } else if (!preserveCheckpoint && state.phase === 'ended') {
        onCheckpointsSync(removeCaseCheckpoint(state.caseDef.id));
      }
      setExitConfirmOpen(false);
      setDailyObjectiveOpen(false);
      setNotesOpen(false);
      setTourOpen(false);
      setStuckHintState(null);
      clearCandleFx();
      setCrosstalk(null);
      onExitHome();
    },
    [state, isDailyRun, dailySpec.dateStr, mobileTab, hintSeen, onCheckpointsSync, clearCandleFx, onExitHome]
  );

  const requestGoHome = useCallback(() => {
    if (hasMeaningfulProgress(state)) {
      setExitConfirmOpen(true);
      return;
    }
    goHome(false);
  }, [state, goHome]);

  const replayTour = useCallback(() => {
    if (!isOnboardingAvailable(state.caseDef.id)) return;
    voiceEngine.stop();
    setMobileTab(state.caseDef.npcs[0].id);
    setTourOpen(true);
  }, [state.caseDef.id, state.caseDef.npcs]);

  useEffect(() => {
    actionsRef.current = { replayTour, requestGoHome };
    return () => {
      actionsRef.current = null;
    };
  }, [actionsRef, replayTour, requestGoHome]);

  type ReaderEntry =
    | { id: string; label: string; speechId: string; locked: boolean; slip: TestimonySlip; ev?: undefined }
    | {
        id: string;
        label: string;
        speechId: string;
        locked: false;
        ev: GameState['caseDef']['evidences'][number];
        slip?: undefined;
      };

  const resolveReaderEntry = useCallback(
    (id: string): ReaderEntry | null => {
      const slip = state.slips.find((s) => s.id === id);
      if (slip) {
        return {
          id: slip.id,
          label: getCardLabel(state, id),
          speechId: `slip-${slip.id}-v${slip.version}`,
          locked: Boolean(slip.locked),
          slip,
        };
      }
      const ev = state.caseDef.evidences.find((e) => e.id === id);
      if (ev) {
        return {
          id: ev.id,
          label: `物证 · ${ev.title}`,
          speechId: `ev-${ev.id}`,
          locked: false,
          ev,
        };
      }
      return null;
    },
    [state]
  );

  const readerEntries = useMemo(() => {
    if (state.selectedIds.length > 0) {
      return state.selectedIds
        .slice(-2)
        .map((id) => resolveReaderEntry(id))
        .filter((x): x is ReaderEntry => x !== null);
    }
    if (state.focusedCardId) {
      const one = resolveReaderEntry(state.focusedCardId);
      return one ? [one] : [];
    }
    return [];
  }, [state, resolveReaderEntry]);

  const speakFocusedItem = (id: string) => {
    const slip = state.slips.find((s) => s.id === id);
    if (slip && !slip.locked) {
      const npc = state.npcs.find((n) => n.id === slip.npcId);
      void voiceEngine.speak({
        id: `slip-${slip.id}-v${slip.version}`,
        text: slip.currentText,
        npcId: slip.npcId as VoiceRole,
        mood: npc?.mood,
      });
      return;
    }
    const ev = state.caseDef.evidences.find((e) => e.id === id);
    if (ev) {
      void voiceEngine.speak({
        id: `ev-${ev.id}`,
        text: `${ev.title}。${ev.detail}`,
        npcId: 'narrator',
      });
    }
  };

  const pick = (id: string, locked?: boolean, silentVoice = false) => {
    setState((s) => ({ ...s, focusedCardId: id }));
    if (locked || state.busy) return;
    const alreadySelected = state.selectedIds.includes(id);

    if (!alreadySelected) {
      const slip = state.slips.find((s) => s.id === id);
      const ownerNpc = slip ? state.npcs.find((n) => n.id === slip.npcId) : null;
      if (ownerNpc && isNpcSilentLocked(ownerNpc, state.caseDef.difficultyTier)) {
        const canBreakByAccuse = canBreakSilenceByAccuse(state, ownerNpc.id);
        const otherSelectedId = state.selectedIds.length === 1 ? state.selectedIds[0] : null;
        const crossRuleForOther = otherSelectedId ? findRule(state, otherSelectedId, id) : undefined;
        const isEvidenceAgainstOther = Boolean(
          crossRuleForOther && crossRuleForOther.speakerNpcId !== ownerNpc.id
        );
        if (canBreakByAccuse && !isEvidenceAgainstOther) {
          showVoiceToast(
            `${ownerNpc.name}已闭口不言（口风 ${ownerNpc.guard}），须先质证他方、借同僚当面指认压低其口风`
          );
          return;
        }
        if (!canBreakByAccuse && !isEvidenceAgainstOther) {
          showVoiceToast(`${ownerNpc.name}已闭口不言，唯以铁证直指破绽方可逼其松口（问偏不耗烛火）`);
        }
      }
    }

    voiceEngine.unlock();
    soundEngine.playSelect();
    if (!silentVoice && !alreadySelected) speakFocusedItem(id);
    setState((s) => {
      if (s.selectedIds.includes(id)) {
        return { ...s, selectedIds: s.selectedIds.filter((x) => x !== id) };
      }
      return { ...s, selectedIds: s.selectedIds.length >= 2 ? [s.selectedIds[1], id] : [...s.selectedIds, id] };
    });
  };

  const stopVoiceCapture = useCallback(async () => {
    const ctrl = voiceCtrlRef.current;
    if (!ctrl || !ctrl.isActive()) return;
    setVoiceRecState('transcribing');
    const res = await ctrl.stop();
    setVoiceRecState('idle');
    if (res.ok && res.text) {
      const recognized = res.text;
      setQuestion((prev) => (prev.trim() ? `${prev.trim()}，${recognized}` : recognized));
      showVoiceToast('已录入语音追问');
    } else if (res.error) {
      showVoiceToast(res.error);
    }
  }, [showVoiceToast]);

  const toggleVoiceInput = async () => {
    if (state.busy || voiceRecState === 'transcribing') return;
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
      (partial) => setQuestion(partial)
    );
    if (!started.ok) {
      setVoiceRecState('idle');
      showVoiceToast(started.error || '无法开启语音输入');
    }
  };

  const clash = async () => {
    if (state.selectedIds.length < 2 || state.busy || state.candles <= 0) return;
    const [a, b] = state.selectedIds;
    const before = state;
    const pre = previewClash(before, a, b);
    if (pre.outcome === 'locked' && pre.speaker) {
      const canAccuse = canBreakSilenceByAccuse(before, pre.speaker.id);
      showVoiceToast(
        canAccuse
          ? `${pre.speaker.name}已闭口不言（口风 ${pre.speaker.guard}），须先质证他方、借同僚当面指认压低其口风（未耗烛火）`
          : `${pre.speaker.name}已闭口不言，请另寻确凿物证或矛盾铁证直破其口供（未耗烛火）`
      );
      setState((s) => ({ ...s, selectedIds: [] }));
      return;
    }
    if (voiceRecState === 'recording') {
      voiceCtrlRef.current?.cancel();
      setVoiceRecState('idle');
    }
    voiceEngine.unlock();
    setState((s) => ({ ...s, busy: true }));
    const proposal = await requestClashProposal({
      state: before,
      idA: a,
      idB: b,
      question,
      userApiKey,
      userProvider,
      userModel,
    });
    const next = applyClash(before, a, b, proposal, question);
    const hit = next.cutscene?.outcome === 'hit' || next.cutscene?.outcome === 'bluff';
    if (hit && runMetricsRef.current.firstClashSentRunSeq !== runMetricsRef.current.runSeq) {
      runMetricsRef.current.firstClashSentRunSeq = runMetricsRef.current.runSeq;
      const elapsedSec =
        runMetricsRef.current.startedAtMs > 0
          ? Math.max(0, Math.round((Date.now() - runMetricsRef.current.startedAtMs) / 1000))
          : 0;
      trackMetricsEvent('first_clash_hit', { caseId: next.caseDef.id, elapsedSec });
    }
    soundEngine.playClash(hit);
    const burnFx = buildCandleBurnFx({
      beforeCandles: before.candles,
      afterCandles: next.candles,
      maxCandles: before.caseDef.candles,
      tier: before.caseDef.difficultyTier,
      outcome: next.cutscene?.outcome,
      piercedBluff: Boolean(next.cutscene?.piercedBluff),
    });
    if (burnFx) {
      if (next.cutscene) {
        pendingCandleFxRef.current = burnFx;
      } else {
        triggerCandleFx(burnFx);
      }
      const burnCost = burnFx.cost;
      const isFree = burnFx.kind === 'free';
      setTimeout(() => soundEngine.playCandleBurn(burnCost, next.candles, isFree), 180);
    }
    if (next.cutscene?.unlockedSecretNpcId || next.cutscene?.confessedNpcId) {
      setTimeout(() => soundEngine.playUnlock(), 500);
    }
    const ct = buildCrosstalk(next, next.cutscene);
    if (ct) {
      setCrosstalk((prev) => ({ ...ct, seq: (prev?.seq ?? 0) + 1 }));
      setTimeout(() => soundEngine.playInterject(ct.tone), 280);
      if (crosstalkTimerRef.current !== null) clearTimeout(crosstalkTimerRef.current);
      crosstalkTimerRef.current = window.setTimeout(() => setCrosstalk(null), 9000);
    } else {
      setCrosstalk(null);
    }
    const changed = next.slips.filter((s, i) => s.version !== before.slips[i].version).map((s) => s.id);
    setFlipIds(changed);
    setQuestion('');
    setHintSeen(true);
    setStuckHintState(null);
    setState(next);
  };

  const closeCut = () => {
    voiceEngine.stop();
    const pendingFx = pendingCandleFxRef.current;
    pendingCandleFxRef.current = null;
    const willStayPlaying = state.candles > 0;
    setState((s) => ({ ...s, cutscene: null, phase: s.candles <= 0 ? 'verdict' : s.phase }));
    if (pendingFx && willStayPlaying) {
      triggerCandleFx(pendingFx);
    }
    setTimeout(() => setFlipIds([]), 900);
  };

  const handleCloseTour = (applyStarterDemo: boolean) => {
    if (canApplyStarterDemo(state.caseDef.id)) {
      markTourDone();
    }
    setTourOpen(false);
    const firstNpcId = state.caseDef.npcs[0].id;
    setMobileTab(firstNpcId);
    if (applyStarterDemo && canApplyStarterDemo(state.caseDef.id)) {
      const pair = state.caseDef.starterPair ?? [state.slips[0]?.id ?? '', state.caseDef.evidences[0]?.id ?? ''];
      voiceEngine.unlock();
      soundEngine.playSelect();
      setHintSeen(true);
      setState((s) => ({ ...s, selectedIds: [pair[0], pair[1]], focusedCardId: pair[1] }));
      speakFocusedItem(pair[1]);
      showVoiceToast('已选好第一组，点击「对质」即可试玩');
    }
  };

  const finishOpening = useCallback(
    () => setState((s) => (s.phase === 'opening' ? { ...s, phase: 'briefing' } : s)),
    []
  );

  const restart = () => {
    voiceEngine.stop();
    voiceCtrlRef.current?.cancel();
    setVoiceRecState('idle');
    const c = state.caseDef;
    onCheckpointsSync(removeCaseCheckpoint(c.id));
    setExitConfirmOpen(false);
    setDailyObjectiveOpen(false);
    runMetricsRef.current.runSeq += 1;
    setMobileTab(c.npcs[0].id);
    setHintSeen(false);
    setStuckHintState(null);
    clearCandleFx();
    setCrosstalk(null);
    setLastDailyBadge(null);
    setState({ ...createInitialGameState(c), phase: 'playing' });
  };

  const provenCount = state.caseDef.facts.filter((f) => factStatus(state, f.id) === 'proven').length;
  const preview =
    state.selectedIds.length === 2 ? previewClash(state, state.selectedIds[0], state.selectedIds[1]) : null;
  const tierRules = getRulesForTier(state.caseDef.difficultyTier);
  const hasLiveAi = Boolean(serverInfo.hasServerApiKey || userApiKey.trim().length >= 8);
  const inGame = ['briefing', 'playing', 'verdict', 'ended'].includes(state.phase);

  const renderMeters = (n: NpcState) => {
    const crackKey = `${n.id}:crack`;
    const guardKey = `${n.id}:guard`;
    const crackTip = `口供漏洞被戳穿的程度。达到 ${tierRules.confessAt} 会彻底失守、吐露实情。`;
    const guardTip = tierRules.allowBluff
      ? `对方捂嘴不松的程度。问非所问会升紧，满 ${tierRules.lockAt} 会闭口不言；口风紧时，老练之人即便改口也未必吐实；被同伙当面指认后会骤松，跌至 ${tierRules.secretUnlockAt} 以下会为自保交出藏着的密档。`
      : `对方捂嘴不松的程度。问非所问会微升，满 ${tierRules.lockAt} 会闭口不言；被同伙当面指认后会骤松，跌至 ${tierRules.secretUnlockAt} 以下会为自保交出藏着的密档。`;
    return (
      <div className="meters">
        <div className="meter">
          <span className={`meter-help-wrap ${openMeterTip === crackKey ? 'open' : ''}`}>
            <span>破绽</span>
            <button
              type="button"
              className="meter-q"
              aria-label="破绽说明"
              aria-expanded={openMeterTip === crackKey}
              title={`破绽：${crackTip}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpenMeterTip((cur) => (cur === crackKey ? null : crackKey));
              }}
            >
              ?
            </button>
            <div className="meter-pop" role="tooltip">
              <b>破绽</b>
              <span>{crackTip}</span>
            </div>
          </span>
          <div className="bar crack">
            <i style={{ width: `${n.crack}%` }} />
            <b style={{ left: `${tierRules.confessAt}%` }} />
          </div>
          <em>{n.crack}</em>
        </div>
        <div className="meter">
          <span className={`meter-help-wrap ${openMeterTip === guardKey ? 'open' : ''}`}>
            <span>口风</span>
            <button
              type="button"
              className="meter-q"
              aria-label="口风说明"
              aria-expanded={openMeterTip === guardKey}
              title={`口风：${guardTip}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpenMeterTip((cur) => (cur === guardKey ? null : guardKey));
              }}
            >
              ?
            </button>
            <div className="meter-pop" role="tooltip">
              <b>口风</b>
              <span>{guardTip}</span>
            </div>
          </span>
          <div className="bar guard">
            <i style={{ width: `${n.guard}%` }} />
            <b style={{ left: `${tierRules.lockAt}%` }} />
          </div>
          <em>{n.guard}</em>
        </div>
      </div>
    );
  };

  const renderSlip = (slip: TestimonySlip) => {
    const slot = state.caseDef.timeSlots[slip.timeIndex];
    const sel = state.selectedIds.includes(slip.id);
    const ownerNpc = state.npcs.find((n) => n.id === slip.npcId);
    const npcSilent = Boolean(ownerNpc && isNpcSilentLocked(ownerNpc, state.caseDef.difficultyTier));
    const guardLocked = npcSilent && !slip.locked;
    const activeVoice = voiceSnap.speakingId === `slip-${slip.id}-v${slip.version}`;
    return (
      <button
        type="button"
        key={slip.id}
        className={`slip ${sel ? 'sel' : ''} ${slip.version > 1 ? 'revised' : ''} ${slip.bluffed ? 'bluffed' : ''} ${slip.locked ? 'locked' : ''} ${guardLocked ? 'guard-locked' : ''} ${flipIds.includes(slip.id) ? 'flip' : ''} ${activeVoice ? 'speaking' : ''}`}
        style={{ backgroundImage: `url(${art(slot.artKey)})` }}
        title={guardLocked && ownerNpc ? `${ownerNpc.name}已闭口不言，须先质证他方压低其口风` : undefined}
        onClick={() => pick(slip.id, slip.locked)}
        onMouseEnter={() => setState((s) => ({ ...s, focusedCardId: slip.id }))}
      >
        <div className="slip-shade" />
        <div className="slip-top">
          <span className="slip-time">{slot.label}</span>
          <span className={`slip-loc ${slip.locked || guardLocked ? 'is-status' : ''}`}>
            {slip.locked ? '隐秘未吐' : guardLocked ? '闭口锁态' : slip.location}
          </span>
        </div>
        <div className="slip-body">
          {slip.history.map((h, i) => (
            <s key={i}>{h}</s>
          ))}
          <strong>{slip.summary}</strong>
        </div>
        {guardLocked && <span className="slip-silent-tip">已闭口 · 借他方指认松口</span>}
        {sel && <span className="slip-badge">{state.selectedIds.indexOf(slip.id) + 1}</span>}
      </button>
    );
  };

  const notesPanel = (
    <>
      {notesOpen && (
        <div className="notes-backdrop mobile-only" onClick={() => setNotesOpen(false)} aria-hidden="true" />
      )}
      <aside className={`notes ${notesOpen ? 'open' : ''}`} data-tour="notes">
        <header>
          <h3>勘录笔记</h3>
          <span>
            已查实 {provenCount} / {state.caseDef.facts.length}
          </span>
          <button className="btn-ghost sm mobile-only" onClick={() => setNotesOpen(false)}>
            收起
          </button>
        </header>
        <ol className="facts">
          {state.caseDef.facts.map((f, i) => {
            const st = factStatus(state, f.id);
            const versions = f.versions.filter((v) => state.unlockedVersionIds.includes(v.id));
            return (
              <li key={f.id} className={`fact st-${st}`}>
                <div className="fact-q">
                  <span>{CN_NUM[i] ?? String(i + 1)}</span>
                  {f.question}
                </div>
                <ul>
                  {versions.map((v) => (
                    <li key={v.id} className={v.isTruth ? 'truth' : ''}>
                      {v.isTruth ? '✔ ' : '· '}
                      {v.text}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
        {state.notes.length > 0 && (
          <div className="clues">
            <h4>问出来的事</h4>
            <ul>
              {state.notes
                .slice()
                .reverse()
                .map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
            </ul>
          </div>
        )}
      </aside>
    </>
  );

  return (
    <>
      {inGame && (
        <div
          className="app-backdrop"
          style={{
            backgroundImage: `url(${art(state.caseDef.backdropKey || 'cover_desktop')})`,
          }}
        />
      )}
      {state.phase === 'playing' && state.candles > 0 && stageUrgency !== 'calm' && (
        <div
          className={`stage-candle-vignette level-${stageUrgency} ${lowCandleUrgent ? 'low-candle-vignette' : ''} ${
            state.candles <= 1 ? 'final-candle' : ''
          }`}
          aria-hidden="true"
        />
      )}
      {state.phase === 'playing' && candleFx?.heavyShock && !state.cutscene && (
        <div key={`shock-${candleFx.seq}`} className="candle-shock-edge" aria-hidden="true" />
      )}

      {state.phase === 'opening' && <OpeningCinematic caseDef={state.caseDef} onDone={finishOpening} />}

      {inGame && (
        <header
          ref={topbarRef}
          className={`topbar ${state.phase === 'playing' ? 'topbar-sticky' : ''}`}
          data-sticky={state.phase === 'playing' ? 'true' : undefined}
        >
          <div className="brand brand-static" aria-label="羅生門">
            <Emblem size={34} />
            <span className="brand-name">
              羅生門
              <em>
                {state.caseDef.id.startsWith('custom-')
                  ? '案头自拟'
                  : (CASE_CATEGORIES.find((c) => c.id === state.caseDef.category)?.label ??
                    state.caseDef.orderLabel)}{' '}
                · {state.caseDef.title}
              </em>
            </span>
          </div>
          {isDailyRun && (
            <div className={`daily-pill-wrap ${dailyObjectiveOpen ? 'open' : ''}`}>
              <button
                type="button"
                className="daily-run-pill"
                aria-expanded={dailyObjectiveOpen}
                title={`附带挑战「${dailySpec.objective.title}」：${dailySpec.objective.desc}`}
                onClick={() => setDailyObjectiveOpen((v) => !v)}
              >
                今日盲盒 · {dailySpec.objective.title} ▾
              </button>
              <div className="daily-objective-pop" role="tooltip">
                <strong>今日盲盒挑战 · {dailySpec.objective.title}</strong>
                <p>{dailySpec.objective.desc}</p>
                <span>
                  当前进度：查实 {provenCount}/{state.caseDef.facts.length} · 勘破 {countCoreRulesCleared(state)}/
                  {state.caseDef.contradictions.length} · 余烛 {state.candles} 支
                </span>
              </div>
            </div>
          )}
          {state.phase === 'playing' && (
            <CandleBar
              candles={state.candles}
              maxCandles={state.caseDef.candles}
              watchInfo={watchInfo}
              urgency={candleUrgency}
              missCandleCost={tierRules.missCandleCost}
              fx={candleFx}
            />
          )}
          <div className="top-tools">
            <button className="btn-ghost sm" onClick={() => onOpenHistory(state.caseDef)}>
              史料
            </button>
            <button
              className={`btn-ghost sm ${voiceSnap.enabled ? 'active-tool' : 'dim-tool'}`}
              onClick={onToggleVoice}
              title="开启或关闭 NPC 语音配音"
            >
              {voiceSnap.enabled ? '配音开' : '配音关'}
            </button>
            <button
              className={`btn-ghost sm ${!musicMuted ? 'active-tool' : 'dim-tool'}`}
              onClick={onToggleMusic}
              title="开启或关闭背景音乐与音效"
            >
              {musicMuted ? '音乐关' : '音乐开'}
            </button>
            {state.phase === 'playing' && isOnboardingAvailable(state.caseDef.id) && (
              <button className="btn-ghost sm tour-trigger" onClick={replayTour} title="交互式新手引导">
                <span className="pc-label">引导</span>
                <span className="mob-label">?</span>
              </button>
            )}
            <button className="btn-ghost sm icon" onClick={onOpenSettings} aria-label="设置">
              ⚙
            </button>
          </div>
        </header>
      )}

      {state.phase === 'playing' && candleFx?.milestone && (
        <div key={`wm-${candleFx.seq}`} className={`watch-banner ${watchInfo.urgent ? 'urgent' : ''}`} role="status">
          <span>{watchInfo.label}</span>
          <strong>{candleFx.milestone}</strong>
        </div>
      )}

      {state.phase === 'briefing' && (
        <BriefingPanel
          caseDef={state.caseDef}
          npcs={state.npcs}
          onStart={() => {
            voiceEngine.unlock();
            setState((s) => ({ ...s, phase: 'playing' }));
          }}
        />
      )}

      {state.phase === 'playing' && (
        <div className="play">
          <main className="board">
            {!hintSeen && !tourOpen && shouldShowStarterHintBar(state.caseDef.id) && (
              <div className="hint">
                <span>{state.caseDef.starterHint || '先选出两张相互矛盾的卡片，再按“对质”。'}</span>
                <button type="button" onClick={replayTour}>
                  看界面引导
                </button>
                <button type="button" onClick={() => setHintSeen(true)}>
                  知道了
                </button>
              </div>
            )}
            {(() => {
              const stuck = getStuckHint(state);
              if (!stuck || (!hintSeen && shouldShowStarterHintBar(state.caseDef.id))) return null;
              const stage = stuckHintState?.ruleId === stuck.ruleId ? stuckHintState.stage : 0;
              return (
                <div className="hint stuck-hint-bar">
                  <div className="stuck-hint-copy">
                    <span>
                      {stage === 0
                        ? stuck.level === 'two-step'
                          ? '旧档卷边似有同僚留墨，隐约点出几分疑窦。'
                          : '卷边似有同僚微注，若一时难决或可参详。'
                        : stuck.directionText}
                    </span>
                    {stage === 2 && stuck.exactText && (
                      <strong className="stuck-hint-exact">{stuck.exactText}</strong>
                    )}
                  </div>
                  <div className="stuck-hint-actions">
                    {stage === 0 && (
                      <button
                        type="button"
                        onClick={() => setStuckHintState({ ruleId: stuck.ruleId, stage: 1 })}
                      >
                        {stuck.level === 'two-step' ? '案头眉批 · 轻启参详' : '卷边微注 · 启阅'}
                      </button>
                    )}
                    {stage === 1 && stuck.exactText && (
                      <button
                        type="button"
                        onClick={() => setStuckHintState({ ruleId: stuck.ruleId, stage: 2 })}
                      >
                        续阅卷边细注
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
            <div className="mobile-tabs" data-tour="mobile-tabs" role="tablist" aria-label="切换人物与物证">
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
                  <span>
                    {t.clock} · {t.caption}
                  </span>
                </div>
              ))}
              {state.npcs.map((n, idx) => {
                const npcSilent = isNpcSilentLocked(n, state.caseDef.difficultyTier);
                return (
                  <div
                    className={`row ${mobileTab === n.id ? 'mob-on' : 'mob-off'} ${npcSilent ? 'row-silent' : ''}`}
                    key={n.id}
                  >
                    <div
                      className={`npc mood-${n.mood} ${npcSilent ? 'npc-silent' : ''} ${state.log.at(-1)?.speakerNpcId === n.id ? 'active' : ''}`}
                      data-tour={idx === 0 ? 'npc-status' : undefined}
                    >
                      <Portrait portraitKey={n.portraitKey} mood={n.mood} name={n.name} size="md" />
                      <div className="npc-info">
                        <div className="npc-name">
                          <strong>{n.name}</strong>
                          <span className={`mood-tag ${npcSilent ? 'silent' : n.mood}`}>
                            {npcSilent ? '闭口不言' : MOOD_TEXT[n.mood]}
                          </span>
                        </div>
                        <div className="npc-title">{n.title}</div>
                        {renderMeters(n)}
                        {crosstalk && crosstalk.npcId === n.id && !state.cutscene && (
                          <div key={crosstalk.seq} className={`npc-interject-bubble tone-${crosstalk.tone}`}>
                            「{crosstalk.line}」
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="row-slips" data-tour={idx === 0 ? 'slips-row' : undefined}>
                      {state.slips.filter((s) => s.npcId === n.id).map(renderSlip)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={`reader ${readerEntries.length >= 2 ? 'dual' : ''}`} data-tour="reader">
              {readerEntries.length > 0 ? (
                <div className="reader-stack">
                  {readerEntries.map((entry, idx) => {
                    const isLatest = idx === readerEntries.length - 1;
                    const isPrev = readerEntries.length >= 2 && idx === 0;
                    const isSelectedCard = state.selectedIds.includes(entry.id);
                    const itemSpeaking = Boolean(entry.speechId && voiceSnap.speakingId === entry.speechId);
                    const hasEntryVoice = Boolean(
                      entry.slip
                        ? voiceEngine.resolveStaticUrl({
                            npcId: entry.slip.npcId as VoiceRole,
                            text: entry.slip.currentText,
                          })
                        : entry.ev
                          ? voiceEngine.resolveStaticUrl({
                              npcId: 'narrator',
                              text: `${entry.ev.title}。${entry.ev.detail}`,
                            })
                          : null
                    );
                    const slotTag = isPrev
                      ? '上一选'
                      : isSelectedCard
                        ? readerEntries.length >= 2
                          ? '当前选'
                          : '已选中'
                        : '预览';
                    return (
                      <div
                        key={entry.id}
                        className={`reader-item ${isPrev ? 'prev' : 'curr'} ${itemSpeaking ? 'speaking' : ''}`}
                      >
                        <div className="reader-head">
                          <span className={`reader-slot-tag ${isPrev ? 'prev' : 'curr'}`}>{slotTag}</span>
                          <span className="reader-label">{entry.label}</span>
                          {isLatest && voiceSnap.enabled && !entry.locked && hasEntryVoice && (
                            <button
                              type="button"
                              className={`voice-btn sm ${itemSpeaking ? 'on' : ''}`}
                              onClick={() => {
                                if (itemSpeaking) {
                                  voiceEngine.stop();
                                } else {
                                  speakFocusedItem(entry.id);
                                }
                              }}
                              aria-label={itemSpeaking ? '停止语音' : '朗读这段话'}
                            >
                              <span className="voice-wave" aria-hidden="true">
                                <i />
                                <i />
                                <i />
                              </span>
                              <span>{itemSpeaking ? '朗读中' : '朗读'}</span>
                            </button>
                          )}
                        </div>
                        {entry.slip ? (
                          <div className="reader-text">
                            <div className="reader-meta">
                              {entry.slip.locked
                                ? '状态：隐秘未吐（尚未解锁）'
                                : `地点：${entry.slip.location} · 在场：${entry.slip.present.join('、')}`}
                            </div>
                            {entry.slip.version > 1 && (
                              <s className="reader-old">
                                <GlossText text={entry.slip.originalText} glossary={glossary} />
                              </s>
                            )}
                            <p>
                              <GlossText
                                text={entry.slip.locked ? entry.slip.unlockHint ?? '' : entry.slip.currentText}
                                glossary={glossary}
                              />
                            </p>
                            {entry.slip.bluffed && (
                              <p className="reader-bluff-note">批注：其辞尚圆、神色未乱，似有避重就轻之处。</p>
                            )}
                          </div>
                        ) : (
                          <p className="reader-text">
                            <GlossText text={entry.ev ? entry.ev.detail : ''} glossary={glossary} />
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <span className="reader-empty">
                  点任意两张卡片可同屏对照原话、地点与在场人物，自动配音演绎最新所选；带虚线的称谓可点看释义。
                </span>
              )}
            </div>

            <div className={`evidence ${mobileTab === 'evidence' ? 'mob-on' : 'mob-off'}`} data-tour="evidence">
              {state.caseDef.evidences.map((ev) => (
                <button
                  type="button"
                  key={ev.id}
                  className={`ev ${state.selectedIds.includes(ev.id) ? 'sel' : ''} ${voiceSnap.speakingId === `ev-${ev.id}` ? 'speaking' : ''}`}
                  onClick={() => pick(ev.id)}
                  onMouseEnter={() => setState((s) => ({ ...s, focusedCardId: ev.id }))}
                >
                  <img
                    src={art(ev.artKey)}
                    alt=""
                    draggable={false}
                    onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')}
                  />
                  <div className="ev-text">
                    <strong>{ev.title}</strong>
                    <span>{ev.shortLabel}</span>
                  </div>
                  {state.selectedIds.includes(ev.id) && (
                    <span className="slip-badge">{state.selectedIds.indexOf(ev.id) + 1}</span>
                  )}
                </button>
              ))}
            </div>
          </main>

          {notesPanel}

          <div className={`dock ${hasLiveAi ? '' : 'dock-compact'}`} data-tour="dock">
            {voiceToast && (
              <div className="dock-voice-tip" role="status">
                {voiceToast}
              </div>
            )}
            <button
              className="btn-ghost sm mobile-only notes-toggle"
              data-tour="notes-toggle"
              onClick={() => setNotesOpen(true)}
            >
              笔记 {provenCount}/{state.caseDef.facts.length}
            </button>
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
                      onClick={() => id && pick(id, false, true)}
                    >
                      <span>{id ? getCardLabel(state, id) : slotIdx === 0 ? '选第一张卡' : '选第二张卡'}</span>
                      {id && <b>×</b>}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
            {hasLiveAi && (
              <div className={`dock-ask-wrap ${voiceRecState}`}>
                <input
                  className="dock-ask"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    voiceRecState === 'recording'
                      ? '正在聆听，点麦标结束'
                      : voiceRecState === 'transcribing'
                        ? '正在记言…'
                        : '附一句追问'
                  }
                  disabled={voiceRecState === 'transcribing'}
                  onKeyDown={(e) => e.key === 'Enter' && void clash()}
                />
                <button
                  type="button"
                  className={`dock-mic ${voiceRecState}`}
                  disabled={state.busy || voiceRecState === 'transcribing'}
                  onClick={() => void toggleVoiceInput()}
                  aria-label={voiceRecState === 'recording' ? '结束录音并识别' : '语音输入追问'}
                  title={voiceRecState === 'recording' ? '点击结束录音' : '点击语音输入追问'}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="22" />
                  </svg>
                </button>
              </div>
            )}
            <div className="dock-clash-wrap">
              <button
                className="btn-primary"
                disabled={state.selectedIds.length < 2 || state.busy}
                onClick={() => void clash()}
              >
                {state.busy ? '对方思索中…' : preview?.outcome === 'repeat' ? '再问一遍' : '对质'}
              </button>
              {state.selectedIds.length === 2 && !state.busy && (
                <span className={`dock-cost-hint ${watchInfo.urgent ? 'urgent' : ''}`}>
                  {preview?.outcome === 'locked' ? '闭口不言 · 不耗烛火' : '燃1烛'}
                </span>
              )}
            </div>
            <button className="btn-ghost" onClick={() => setState((s) => ({ ...s, phase: 'verdict' }))}>
              落笔
            </button>
          </div>
        </div>
      )}

      {state.phase === 'verdict' && (
        <Suspense
          fallback={
            <div className="case-loading-veil" role="status">
              <span>正在铺开史卷…</span>
            </div>
          }
        >
          <VerdictDesk
            state={state}
            onBack={() => setState((s) => ({ ...s, phase: 'playing' }))}
            onSubmit={(c) => {
              soundEngine.playStamp();
              const ended = resolveVerdict(state, c);
              if (ended.ending) {
                trackMetricsEvent('case_finish', {
                  caseId: ended.caseDef.id,
                  endingId: ended.ending.id,
                  endingType: ended.ending.id,
                });
                onCaseRecordsSync(recordCaseCompletion(ended.caseDef.id, ended.ending));
                if (isDailyRun && ended.caseDef.id === dailySpec.caseId) {
                  const { store: nextDaily, record } = recordDailyCompletion(dailySpec, ended);
                  onDailyStoreSync(nextDaily);
                  setLastDailyBadge({
                    objectiveTitle: dailySpec.objective.title,
                    objectiveDesc: dailySpec.objective.desc,
                    bonusCleared: record.bonusCleared,
                    streak: computeDailyStreak(nextDaily, dailySpec.dateStr),
                  });
                }
              }
              setState(ended);
            }}
          />
        </Suspense>
      )}

      {state.phase === 'ended' && state.ending && (
        <Suspense
          fallback={
            <div className="case-loading-veil" role="status">
              <span>正在装订定稿卷宗…</span>
            </div>
          }
        >
          <EndingScreen
            state={state}
            dailyBadge={lastDailyBadge}
            onReplay={restart}
            onHome={() => goHome(false)}
            onHistory={() => onOpenHistory(state.caseDef)}
          />
        </Suspense>
      )}

      <OnboardingTour
        open={tourOpen && isOnboardingAvailable(state.caseDef.id)}
        caseDef={state.caseDef}
        allowStarterDemo={canApplyStarterDemo(state.caseDef.id)}
        onClose={handleCloseTour}
        onSelectMobileTab={setMobileTab}
      />

      {state.cutscene && (
        <Cutscene state={state} cut={state.cutscene} crosstalk={crosstalk} onClose={closeCut} />
      )}

      {exitConfirmOpen && (
        <div
          className="modal"
          onClick={() => setExitConfirmOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="确认暂离本局"
        >
          <div className="modal-box confirm-modal-box" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3>确认离开本局？</h3>
              <button type="button" className="btn-ghost sm" onClick={() => setExitConfirmOpen(false)}>
                关闭
              </button>
            </header>
            <p className="modal-intro">
              《{state.caseDef.title}》当前勘问进度（余烛 {state.candles}/{state.caseDef.candles} 支，已勘{' '}
              {state.turn} 轮）已自动暂存于本机，返回首页后可随时一键续勘。
            </p>
            <div className="confirm-modal-actions">
              <button type="button" className="btn-ghost" onClick={() => setExitConfirmOpen(false)}>
                留在公堂
              </button>
              <button type="button" className="btn-primary" onClick={() => goHome(true)}>
                暂存并返回首页
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
