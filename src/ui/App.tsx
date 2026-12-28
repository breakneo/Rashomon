import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_CASE_CATALOG,
  DEFAULT_CASE_ID,
  PLAYABLE_CASE_IDS,
  getCachedCaseById,
  getCatalogCardById,
  isBuiltinCaseId,
  loadCaseById,
  prefetchCaseById,
} from '../cases/catalog';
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
  getReverseUnlockStatus,
  getStuckHint,
  getWatchInfo,
  isOnboardingAvailable,
  shouldAutoOpenTour,
  shouldShowSettingsGoHome,
  shouldShowStarterHintBar,
  type CandleBurnFxState,
} from '../engine/progression';
import type { CaseDefinition, GameState, NpcState, TestimonySlip } from '../engine/types';
import { fetchServerStatus, requestClashProposal, type ServerStatus, type UserLlmProvider } from '../services/aiClient';
import {
  deleteCustomCase,
  loadCustomCases,
  saveCustomCase,
  type StoredCustomCase,
} from '../services/customCaseStore';
import {
  loadCaseRecords,
  recordCaseCompletion,
  type CasePlayRecord,
} from '../services/caseRecordsStore';
import {
  computeDailyStreak,
  formatLocalDate,
  getDailyChallenge,
  loadDailyStore,
  markDailyRevealed,
  recordDailyCompletion,
  type DailyChallengeStore,
} from '../services/dailyChallenge';
import {
  buildSessionCheckpoint,
  clearReverseSession,
  hasMeaningfulProgress,
  loadAllCaseCheckpoints,
  loadReverseSession,
  removeCaseCheckpoint,
  restoreGameStateFromCheckpoint,
  saveCaseCheckpoint,
  type ActiveSessionCheckpoint,
  type ReverseSessionCheckpoint,
} from '../services/sessionCheckpointStore';
import {
  detectDevice,
  resolveDirectCaseId,
  trackMetricsEvent,
} from '../services/metricsClient';
import { buildCrosstalk, type CrosstalkEvent } from '../engine/crosstalk';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine, type VoiceRole } from '../audio/voiceEngine';
import { VoiceInputController } from '../audio/voiceInput';
import { Portrait, art } from './Portrait';
import { Emblem } from './Emblem';
import { GlossText } from './GlossText';
import { HomeCover, type HomeSelectedCaseSummary } from './HomeCover';
import { OpeningCinematic } from './OpeningCinematic';
import { HistoryModal } from './HistoryModal';
import { Cutscene } from './Cutscene';
import { OnboardingTour } from './OnboardingTour';
import { BriefingPanel } from './BriefingPanel';
import { CandleBar } from './CandleBar';

const VerdictDesk = lazy(() => import('./VerdictDesk').then((m) => ({ default: m.VerdictDesk })));
const EndingScreen = lazy(() => import('./EndingScreen').then((m) => ({ default: m.EndingScreen })));
const CustomCaseStudio = lazy(() => import('./CustomCaseStudio').then((m) => ({ default: m.CustomCaseStudio })));
const ReverseArena = lazy(() => import('./ReverseArena').then((m) => ({ default: m.ReverseArena })));

const MOOD_TEXT = { calm: '从容', guarded: '强硬', sweating: '心虚', broken: '动摇' } as const;
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];
const TOUR_DONE_KEY = 'rashomon_tour_done';
const getDirectCaseIdFromLocation = (): string | null =>
  typeof window !== 'undefined'
    ? resolveDirectCaseId(window.location.search, PLAYABLE_CASE_IDS)
    : null;

function isKnownCaseId(caseId: string, customs: StoredCustomCase[]): boolean {
  return customs.some((item) => item.id === caseId) || isBuiltinCaseId(caseId);
}

function buildInitialBootData(): {
  customCases: StoredCustomCase[];
  selectedCaseId: string;
  directCaseId: string | null;
  state: GameState | null;
  isDailyRun: boolean;
  caseCheckpoints: Record<string, ActiveSessionCheckpoint>;
  latestCheckpointId: string | null;
  reverseCheckpoint: ReverseSessionCheckpoint | null;
} {
  const customs = loadCustomCases();
  const directId = getDirectCaseIdFromLocation();
  const bucket = loadAllCaseCheckpoints();
  const validSessions: Record<string, ActiveSessionCheckpoint> = {};
  for (const [id, cp] of Object.entries(bucket.sessions)) {
    if (isKnownCaseId(id, customs)) {
      validSessions[id] = cp;
    }
  }
  let latestId: string | null =
    bucket.latestCaseId && validSessions[bucket.latestCaseId] ? bucket.latestCaseId : null;
  if (!latestId) {
    let bestAt = -1;
    for (const [id, cp] of Object.entries(validSessions)) {
      if ((cp.savedAt ?? 0) >= bestAt) {
        bestAt = cp.savedAt ?? 0;
        latestId = id;
      }
    }
  }
  const rawRev = loadReverseSession();
  const validRev = rawRev && isKnownCaseId(rawRev.caseId, customs) ? rawRev : null;

  if (directId) {
    const cached = getCachedCaseById(directId);
    return {
      customCases: customs,
      selectedCaseId: directId,
      directCaseId: directId,
      state: cached ? { ...createInitialGameState(cached), phase: 'opening' } : null,
      isDailyRun: false,
      caseCheckpoints: validSessions,
      latestCheckpointId: latestId,
      reverseCheckpoint: validRev,
    };
  }

  // 刷新浏览器、重新打开或退回首页后，停留在首页并高亮未完卷宗恢复入口，零阻塞同步加载全量卷宗
  const defaultSelectedId =
    latestId && isKnownCaseId(latestId, customs) ? latestId : DEFAULT_CASE_ID;

  return {
    customCases: customs,
    selectedCaseId: defaultSelectedId,
    directCaseId: null,
    state: null,
    isDailyRun: false,
    caseCheckpoints: validSessions,
    latestCheckpointId: latestId,
    reverseCheckpoint: validRev,
  };
}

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

export const App: React.FC = () => {
  const bootRef = useRef<ReturnType<typeof buildInitialBootData> | null>(null);
  if (!bootRef.current) {
    bootRef.current = buildInitialBootData();
  }
  const boot = bootRef.current;

  const [customCases, setCustomCases] = useState<StoredCustomCase[]>(boot.customCases);
  const [caseRecords, setCaseRecords] = useState<Record<string, CasePlayRecord>>(() => loadCaseRecords());
  const [dailyStore, setDailyStore] = useState<DailyChallengeStore>(() => loadDailyStore());
  const dailySpec = useMemo(
    () => getDailyChallenge(formatLocalDate(), caseRecords, dailyStore),
    [caseRecords, dailyStore]
  );
  const [isDailyRun, setIsDailyRun] = useState(boot.isDailyRun);
  const [caseCheckpoints, setCaseCheckpoints] = useState<Record<string, ActiveSessionCheckpoint>>(boot.caseCheckpoints);
  const [latestCheckpointId, setLatestCheckpointId] = useState<string | null>(boot.latestCheckpointId);
  const [reverseCheckpoint, setReverseCheckpoint] = useState<ReverseSessionCheckpoint | null>(boot.reverseCheckpoint);
  const [resumeReverseOnOpen, setResumeReverseOnOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [dailyObjectiveOpen, setDailyObjectiveOpen] = useState(false);
  const [lastDailyBadge, setLastDailyBadge] = useState<{
    objectiveTitle: string;
    objectiveDesc: string;
    bonusCleared: boolean;
    streak: number;
  } | null>(null);
  const [reverseCaseId, setReverseCaseId] = useState<string | null>(null);
  const [reverseCaseDef, setReverseCaseDef] = useState<CaseDefinition | null>(null);
  const [historyCaseDef, setHistoryCaseDef] = useState<CaseDefinition | null>(null);
  const [caseLoading, setCaseLoading] = useState<boolean>(Boolean(boot.directCaseId && !boot.state));
  const [crosstalk, setCrosstalk] = useState<(CrosstalkEvent & { seq: number }) | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(boot.selectedCaseId);
  const [state, setState] = useState<GameState | null>(boot.state);
  const [question, setQuestion] = useState('');
  const [musicMuted, setMusicMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState(() => Math.round(soundEngine.getMasterVolume() * 100));
  const [fontScale, setFontScale] = useState<'std' | 'lg'>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('rashomon_font_scale') === 'lg' ? 'lg' : 'std';
    } catch {
      return 'std';
    }
  });
  const [voiceSnap, setVoiceSnap] = useState(() => voiceEngine.getSnapshot());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<'draft' | 'library'>('draft');
  const [notesOpen, setNotesOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<string>(() => boot.state?.caseDef.npcs[0]?.id ?? '');
  const [hintSeen, setHintSeen] = useState(false);
  const [stuckHintState, setStuckHintState] = useState<{ ruleId: string; stage: 1 | 2 } | null>(null);
  const [serverInfo, setServerInfo] = useState<ServerStatus>({
    hasServerApiKey: false,
    modelName: '',
    hasDashScopeKey: false,
    hasLocalTts: false,
    asrProvider: 'modelscope-qwen3-asr',
    ttsProvider: 'static-gemini-tts',
    supportsCustomCase: true,
    dailyFreeLimit: 1,
  });
  const [userProvider, setUserProvider] = useState<UserLlmProvider>('modelscope');
  const [userApiKey, setUserApiKey] = useState('');
  const [userModel, setUserModel] = useState('');
  const [userDashScopeKey, setUserDashScopeKey] = useState('');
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
  const glossary = state?.caseDef.glossary ?? [];
  const activePhase = state?.phase ?? 'home';
  const activeCaseId = state?.caseDef.id ?? selectedCaseId;
  const activeBgmTheme = state?.caseDef.bgmTheme;
  const activeTurn = state?.turn ?? 0;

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

  useEffect(() => {
    voiceCtrlRef.current = new VoiceInputController();
    const unsub = voiceEngine.subscribe(setVoiceSnap);
    void fetchServerStatus().then(setServerInfo);
    const directCaseId = getDirectCaseIdFromLocation();
    trackMetricsEvent('landing', {
      caseId: directCaseId || DEFAULT_CASE_ID,
      device: detectDevice(),
    });
    if (directCaseId && !boot.state) {
      setCaseLoading(true);
      void voiceEngine.ensureVoiceMapLoaded();
      void loadCaseById(directCaseId)
        .then((c) => {
          setMobileTab(c.npcs[0]?.id ?? '');
          setState({ ...createInitialGameState(c), phase: 'opening' });
        })
        .finally(() => setCaseLoading(false));
    }
    return () => {
      unsub();
      voiceCtrlRef.current?.cancel();
      voiceEngine.stop();
      soundEngine.stopBgm();
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
      if (candleFxTimerRef.current !== null) clearTimeout(candleFxTimerRef.current);
      if (crosstalkTimerRef.current !== null) clearTimeout(crosstalkTimerRef.current);
    };
  }, [boot.state]);

  // 首页后台轻量预取当前选中卷宗分包，确保点「启卷」即开无卡顿
  useEffect(() => {
    if (activePhase !== 'home' || reverseCaseId) return;
    const timer = window.setTimeout(() => {
      prefetchCaseById(selectedCaseId);
    }, 400);
    return () => clearTimeout(timer);
  }, [activePhase, reverseCaseId, selectedCaseId]);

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

  // 断点续审：对质/落笔任一关键进度推进实时持久化至 localStorage；结案时自动清理本案存档
  useEffect(() => {
    if (reverseCaseId || !state) return;
    if ((state.phase === 'playing' || state.phase === 'verdict') && hasMeaningfulProgress(state)) {
      const cp = buildSessionCheckpoint(state, {
        isDailyRun,
        dailyDateStr: isDailyRun ? dailySpec.dateStr : undefined,
        pausedAtHome: false,
        mobileTab,
        hintSeen,
      });
      if (cp) {
        const nextBucket = saveCaseCheckpoint(cp);
        setCaseCheckpoints(nextBucket.sessions);
        setLatestCheckpointId(nextBucket.latestCaseId);
      }
    } else if (state.phase === 'ended') {
      const nextBucket = removeCaseCheckpoint(state.caseDef.id);
      setCaseCheckpoints(nextBucket.sessions);
      setLatestCheckpointId(nextBucket.latestCaseId);
    }
  }, [state, reverseCaseId, isDailyRun, dailySpec.dateStr, mobileTab, hintSeen]);

  // P1-7：全局 Esc 键统一关闭顶层模态弹窗、抽屉与浮层（capture 阶段确保输入焦点内同样生效）
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (exitConfirmOpen) {
        ev.preventDefault();
        setExitConfirmOpen(false);
      } else if (dailyObjectiveOpen) {
        ev.preventDefault();
        setDailyObjectiveOpen(false);
      } else if (settingsOpen) {
        ev.preventDefault();
        setSettingsOpen(false);
      } else if (historyOpen) {
        ev.preventDefault();
        setHistoryOpen(false);
      } else if (studioOpen) {
        ev.preventDefault();
        setStudioOpen(false);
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
  }, [exitConfirmOpen, dailyObjectiveOpen, settingsOpen, historyOpen, studioOpen, tourOpen, notesOpen, openMeterTip]);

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

  const handleVolumeChange = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setMasterVolume(clamped);
    soundEngine.setMasterVolume(clamped / 100);
    if (clamped > 0 && musicMuted) {
      soundEngine.setMuted(false);
      setMusicMuted(false);
    }
  };

  const handleFontScaleChange = (next: 'std' | 'lg') => {
    setFontScale(next);
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('rashomon_font_scale', next);
    } catch {
      // 忽略无痕模式写入受限
    }
  };

  // 实时测量对质页固定顶栏高度，供侧边勘录笔记、移动端分签栏与更次浮条顺接对齐
  useEffect(() => {
    if (reverseCaseId || activePhase !== 'playing') {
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
  }, [reverseCaseId, activePhase, isDailyRun]);

  type ReaderEntry =
    | { id: string; label: string; speechId: string; locked: boolean; slip: TestimonySlip; ev?: undefined }
    | { id: string; label: string; speechId: string; locked: false; ev: GameState['caseDef']['evidences'][number]; slip?: undefined };

  const resolveReaderEntry = useCallback(
    (id: string): ReaderEntry | null => {
      if (!state) return null;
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

  // 对质区展示最后两次所选卡片（[倒数第二次, 最后一次]）；尚未选卡时回退展示悬停预览单卡
  const readerEntries = useMemo(() => {
    if (!state) return [];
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

  const toggleMusic = () => {
    setMusicMuted((m) => {
      const next = !m;
      soundEngine.setMuted(next);
      return next;
    });
  };

  const toggleVoice = () => {
    voiceEngine.setEnabled(!voiceSnap.enabled);
  };

  const loadResolvedCaseById = useCallback(
    async (caseId: string): Promise<CaseDefinition> => {
      const custom = customCases.find((item) => item.id === caseId);
      if (custom) return custom.caseDef;
      return loadCaseById(caseId);
    },
    [customCases]
  );

  const selectedCaseSummary: HomeSelectedCaseSummary = useMemo(() => {
    const custom = customCases.find((item) => item.id === selectedCaseId);
    if (custom) return custom.caseDef;
    return getCatalogCardById(selectedCaseId);
  }, [customCases, selectedCaseId]);

  const selectCase = (caseId: string) => {
    setSelectedCaseId(caseId);
    setHintSeen(false);
    setStuckHintState(null);
    clearCandleFx();
    prefetchCaseById(caseId);
  };

  const openHistoryForCase = async (caseId?: string) => {
    const targetId = caseId || activeCaseId;
    if (caseId && caseId !== selectedCaseId) {
      setSelectedCaseId(caseId);
    }
    if (state && state.caseDef.id === targetId) {
      setHistoryCaseDef(state.caseDef);
      setHistoryOpen(true);
      return;
    }
    setCaseLoading(true);
    try {
      const c = await loadResolvedCaseById(targetId);
      setHistoryCaseDef(c);
      setHistoryOpen(true);
    } finally {
      setCaseLoading(false);
    }
  };

  const startCaseById = async (caseId: string, dailyMode = false) => {
    voiceEngine.unlock();
    soundEngine.playSelect();
    setCaseLoading(true);
    try {
      const c = await loadResolvedCaseById(caseId);
      runMetricsRef.current.runSeq += 1;
      const nextBucket = removeCaseCheckpoint(c.id);
      setCaseCheckpoints(nextBucket.sessions);
      setLatestCheckpointId(nextBucket.latestCaseId);
      setExitConfirmOpen(false);
      setDailyObjectiveOpen(false);
      setReverseCaseId(null);
      setReverseCaseDef(null);
      setResumeReverseOnOpen(false);
      setSelectedCaseId(c.id);
      setMobileTab(c.npcs[0].id);
      setHintSeen(false);
      setStuckHintState(null);
      clearCandleFx();
      setIsDailyRun(dailyMode);
      setLastDailyBadge(null);
      setCrosstalk(null);
      setState({ ...createInitialGameState(c), phase: 'opening' });
    } finally {
      setCaseLoading(false);
    }
  };

  const handleResumeCheckpoint = async (caseId?: string) => {
    const targetId = caseId ?? latestCheckpointId;
    const cp = targetId ? caseCheckpoints[targetId] : null;
    if (!cp) return;
    if (!isKnownCaseId(cp.caseId, customCases)) {
      const nextBucket = removeCaseCheckpoint(cp.caseId);
      setCaseCheckpoints(nextBucket.sessions);
      setLatestCheckpointId(nextBucket.latestCaseId);
      return;
    }
    voiceEngine.unlock();
    soundEngine.playSelect();
    setCaseLoading(true);
    try {
      const targetCase = await loadResolvedCaseById(cp.caseId);
      const resumed = restoreGameStateFromCheckpoint(targetCase, cp);
      const activeCp: ActiveSessionCheckpoint = { ...cp, pausedAtHome: false, savedAt: Date.now() };
      const nextBucket = saveCaseCheckpoint(activeCp);
      setCaseCheckpoints(nextBucket.sessions);
      setLatestCheckpointId(nextBucket.latestCaseId);
      setReverseCaseId(null);
      setReverseCaseDef(null);
      setResumeReverseOnOpen(false);
      setSelectedCaseId(targetCase.id);
      const validTab =
        cp.mobileTab && (cp.mobileTab === 'evidence' || targetCase.npcs.some((n) => n.id === cp.mobileTab))
          ? cp.mobileTab
          : targetCase.npcs[0].id;
      setMobileTab(validTab);
      setIsDailyRun(Boolean(cp.isDailyRun && cp.dailyDateStr === dailySpec.dateStr));
      setHintSeen(cp.hintSeen ?? resumed.turn > 0);
      setStuckHintState(null);
      clearCandleFx();
      setCrosstalk(null);
      setState(resumed);
    } finally {
      setCaseLoading(false);
    }
  };

  const handleDiscardCheckpoint = (caseId?: string) => {
    const targetId = caseId ?? latestCheckpointId;
    if (!targetId) return;
    const nextBucket = removeCaseCheckpoint(targetId);
    setCaseCheckpoints(nextBucket.sessions);
    setLatestCheckpointId(nextBucket.latestCaseId);
  };

  const handleResumeReverseCheckpoint = async () => {
    if (!reverseCheckpoint) return;
    if (!isKnownCaseId(reverseCheckpoint.caseId, customCases)) {
      clearReverseSession();
      setReverseCheckpoint(null);
      return;
    }
    voiceEngine.unlock();
    soundEngine.playSelect();
    setCaseLoading(true);
    try {
      const targetCase = await loadResolvedCaseById(reverseCheckpoint.caseId);
      setSelectedCaseId(targetCase.id);
      setIsDailyRun(false);
      setLastDailyBadge(null);
      setCrosstalk(null);
      setResumeReverseOnOpen(true);
      setReverseCaseDef(targetCase);
      setReverseCaseId(targetCase.id);
    } finally {
      setCaseLoading(false);
    }
  };

  const handleDiscardReverseCheckpoint = () => {
    clearReverseSession();
    setReverseCheckpoint(null);
  };

  const handleRevealDaily = () => {
    soundEngine.playSelect();
    setDailyStore(markDailyRevealed(dailySpec.dateStr));
    selectCase(dailySpec.caseId);
  };

  const handleStartDaily = () => {
    setDailyStore(markDailyRevealed(dailySpec.dateStr));
    void startCaseById(dailySpec.caseId, true);
  };

  const handleStartReverse = async (caseId?: string) => {
    const targetId = caseId || selectedCaseId;
    const status = getReverseUnlockStatus(targetId, caseRecords, ALL_CASE_CATALOG);
    if (!status.unlocked) return;
    voiceEngine.unlock();
    soundEngine.playSelect();
    setCaseLoading(true);
    try {
      const c = await loadResolvedCaseById(targetId);
      setSelectedCaseId(c.id);
      setIsDailyRun(false);
      setLastDailyBadge(null);
      setCrosstalk(null);
      setResumeReverseOnOpen(Boolean(reverseCheckpoint && reverseCheckpoint.caseId === c.id));
      setReverseCaseDef(c);
      setReverseCaseId(c.id);
    } finally {
      setCaseLoading(false);
    }
  };

  const handleCaseCreated = (entry: StoredCustomCase) => {
    const next = saveCustomCase(entry);
    setCustomCases(next);
    setSelectedCaseId(entry.id);
    setMobileTab(entry.caseDef.npcs[0].id);
  };

  const handleDeleteCustomCase = (id: string) => {
    const next = deleteCustomCase(id);
    setCustomCases(next);
    const nextBucket = removeCaseCheckpoint(id);
    setCaseCheckpoints(nextBucket.sessions);
    setLatestCheckpointId(nextBucket.latestCaseId);
    if (selectedCaseId === id) {
      setSelectedCaseId(DEFAULT_CASE_ID);
    }
  };

  const speakFocusedItem = (id: string) => {
    if (!state) return;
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
    if (!state) return;
    setState((s) => (s ? { ...s, focusedCardId: id } : s));
    if (locked || state.busy) return;
    const alreadySelected = state.selectedIds.includes(id);

    // P1-3：口风 ≥ 80（闭口不言）拦截守卫与引导提示（不白耗烛火；若可配合他方证词指认旁人则仍放行）
    if (!alreadySelected) {
      const slip = state.slips.find((s) => s.id === id);
      const ownerNpc = slip ? state.npcs.find((n) => n.id === slip.npcId) : null;
      if (ownerNpc && isNpcSilentLocked(ownerNpc, state.caseDef.difficultyTier)) {
        const canBreakByAccuse = canBreakSilenceByAccuse(state, ownerNpc.id);
        const otherSelectedId = state.selectedIds.length === 1 ? state.selectedIds[0] : null;
        const crossRuleForOther = otherSelectedId ? findRule(state, otherSelectedId, id) : undefined;
        const isEvidenceAgainstOther = Boolean(crossRuleForOther && crossRuleForOther.speakerNpcId !== ownerNpc.id);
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
    // 仅在新增选中（成为最后一次所选卡片）时配音演绎该卡片；取消选中时静默不重读
    if (!silentVoice && !alreadySelected) speakFocusedItem(id);
    setState((s) => {
      if (!s) return s;
      if (s.selectedIds.includes(id)) return { ...s, selectedIds: s.selectedIds.filter((x) => x !== id) };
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
    if (!state || state.busy || voiceRecState === 'transcribing') return;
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
    if (!state || state.selectedIds.length < 2 || state.busy || state.candles <= 0) return;
    const [a, b] = state.selectedIds;
    const before = state;
    const pre = previewClash(before, a, b);
    // P1-3：闭口不言拦截——直接给出清晰引导，绝不白耗烛火
    if (pre.outcome === 'locked' && pre.speaker) {
      const canAccuse = canBreakSilenceByAccuse(before, pre.speaker.id);
      showVoiceToast(
        canAccuse
          ? `${pre.speaker.name}已闭口不言（口风 ${pre.speaker.guard}），须先质证他方、借同僚当面指认压低其口风（未耗烛火）`
          : `${pre.speaker.name}已闭口不言，请另寻确凿物证或矛盾铁证直破其口供（未耗烛火）`
      );
      setState((s) => (s ? { ...s, selectedIds: [] } : s));
      return;
    }
    if (voiceRecState === 'recording') {
      voiceCtrlRef.current?.cancel();
      setVoiceRecState('idle');
    }
    voiceEngine.unlock();
    setState((s) => (s ? { ...s, busy: true } : s));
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
      // 有对质过场遮罩时暂存扣烛反馈，待关闭过场回到对质舞台的瞬间立即燃断升烟与震颤，避免在过场遮挡期间静默过期
      if (next.cutscene) {
        pendingCandleFxRef.current = burnFx;
      } else {
        triggerCandleFx(burnFx);
      }
      const burnCost = burnFx.cost;
      const isFree = burnFx.kind === 'free';
      setTimeout(() => soundEngine.playCandleBurn(burnCost, next.candles, isFree), 180);
    }
    if (next.cutscene?.unlockedSecretNpcId || next.cutscene?.confessedNpcId) setTimeout(() => soundEngine.playUnlock(), 500);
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
    if (!state) return;
    voiceEngine.stop();
    const pendingFx = pendingCandleFxRef.current;
    pendingCandleFxRef.current = null;
    const willStayPlaying = state.candles > 0;
    setState((s) => (s ? { ...s, cutscene: null, phase: s.candles <= 0 ? 'verdict' : s.phase } : s));
    if (pendingFx && willStayPlaying) {
      triggerCandleFx(pendingFx);
    }
    setTimeout(() => setFlipIds([]), 900);
  };

  const handleCloseTour = (applyStarterDemo: boolean) => {
    if (!state) {
      setTourOpen(false);
      return;
    }
    if (canApplyStarterDemo(state.caseDef.id)) {
      markTourDone();
    }
    setTourOpen(false);
    const firstNpcId = state.caseDef.npcs[0].id;
    setMobileTab(firstNpcId);
    // 严格护栏：仅卷宗壹《烛影斧声》允许新手引导自动填入第一组矛盾卡片，后续章节绝不自动填卡剧透
    if (applyStarterDemo && canApplyStarterDemo(state.caseDef.id)) {
      const pair = state.caseDef.starterPair ?? [state.slips[0]?.id ?? '', state.caseDef.evidences[0]?.id ?? ''];
      voiceEngine.unlock();
      soundEngine.playSelect();
      setHintSeen(true);
      setState((s) => (s ? { ...s, selectedIds: [pair[0], pair[1]], focusedCardId: pair[1] } : s));
      speakFocusedItem(pair[1]);
      showVoiceToast('已选好第一组，点击「对质」即可试玩');
    }
  };

  const replayTour = () => {
    if (!state || !isOnboardingAvailable(state.caseDef.id)) return;
    voiceEngine.stop();
    setSettingsOpen(false);
    setMobileTab(state.caseDef.npcs[0].id);
    setTourOpen(true);
  };

  const finishOpening = useCallback(
    () => setState((s) => (s && s.phase === 'opening' ? { ...s, phase: 'briefing' } : s)),
    []
  );
  const restart = async () => {
    voiceEngine.stop();
    voiceCtrlRef.current?.cancel();
    setVoiceRecState('idle');
    const c = state?.caseDef ?? (await loadResolvedCaseById(selectedCaseId));
    const nextBucket = removeCaseCheckpoint(c.id);
    setCaseCheckpoints(nextBucket.sessions);
    setLatestCheckpointId(nextBucket.latestCaseId);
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
  const goHome = (preserveCheckpoint = false) => {
    voiceEngine.stop();
    voiceCtrlRef.current?.cancel();
    setVoiceRecState('idle');
    soundEngine.stopBgm();
    if (preserveCheckpoint && state && hasMeaningfulProgress(state)) {
      const cp = buildSessionCheckpoint(state, {
        isDailyRun,
        dailyDateStr: isDailyRun ? dailySpec.dateStr : undefined,
        pausedAtHome: true,
        mobileTab,
        hintSeen,
      });
      if (cp) {
        const nextBucket = saveCaseCheckpoint(cp);
        setCaseCheckpoints(nextBucket.sessions);
        setLatestCheckpointId(nextBucket.latestCaseId);
      }
    } else if (!preserveCheckpoint && state && state.phase === 'ended') {
      const nextBucket = removeCaseCheckpoint(state.caseDef.id);
      setCaseCheckpoints(nextBucket.sessions);
      setLatestCheckpointId(nextBucket.latestCaseId);
    }
    setSettingsOpen(false);
    setExitConfirmOpen(false);
    setDailyObjectiveOpen(false);
    setNotesOpen(false);
    setTourOpen(false);
    setHistoryOpen(false);
    setStuckHintState(null);
    clearCandleFx();
    setCrosstalk(null);
    setIsDailyRun(false);
    setLastDailyBadge(null);
    setReverseCaseId(null);
    setReverseCaseDef(null);
    setResumeReverseOnOpen(false);
    setState(null);
  };

  const requestGoHome = () => {
    if (!reverseCaseId && state && hasMeaningfulProgress(state)) {
      setSettingsOpen(false);
      setExitConfirmOpen(true);
      return;
    }
    goHome(false);
  };

  const provenCount = state ? state.caseDef.facts.filter((f) => factStatus(state, f.id) === 'proven').length : 0;
  const preview = state && state.selectedIds.length === 2 ? previewClash(state, state.selectedIds[0], state.selectedIds[1]) : null;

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

  const tierRules = getRulesForTier(state?.caseDef.difficultyTier);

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
          <div className="bar crack"><i style={{ width: `${n.crack}%` }} /><b style={{ left: `${tierRules.confessAt}%` }} /></div>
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
          <div className="bar guard"><i style={{ width: `${n.guard}%` }} /><b style={{ left: `${tierRules.lockAt}%` }} /></div>
          <em>{n.guard}</em>
        </div>
      </div>
    );
  };

  const hasLiveAi = Boolean(serverInfo.hasServerApiKey || userApiKey.trim().length >= 8);

  const renderSlip = (slip: TestimonySlip) => {
    if (!state) return null;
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
        onMouseEnter={() => setState((s) => (s ? { ...s, focusedCardId: slip.id } : s))}
      >
        <div className="slip-shade" />
        <div className="slip-top">
          <span className="slip-time">{slot.label}</span>
          <span className={`slip-loc ${slip.locked || guardLocked ? 'is-status' : ''}`}>
            {slip.locked ? '隐秘未吐' : guardLocked ? '闭口锁态' : slip.location}
          </span>
        </div>
        <div className="slip-body">
          {slip.history.map((h, i) => <s key={i}>{h}</s>)}
          <strong>{slip.summary}</strong>
        </div>
        {guardLocked && <span className="slip-silent-tip">已闭口 · 借他方指认松口</span>}
        {sel && <span className="slip-badge">{state.selectedIds.indexOf(slip.id) + 1}</span>}
      </button>
    );
  };

  const notesPanel = state ? (
    <>
      {notesOpen && (
        <div
          className="notes-backdrop mobile-only"
          onClick={() => setNotesOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside className={`notes ${notesOpen ? 'open' : ''}`} data-tour="notes">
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
    </>
  ) : null;

  const inGame = Boolean(!reverseCaseId && state && ['briefing', 'playing', 'verdict', 'ended'].includes(state.phase));
  const watchInfo = state
    ? getWatchInfo(state.candles, state.caseDef.candles, state.caseDef.difficultyTier)
    : getWatchInfo(10, 10, 1);
  const candleUrgency = state
    ? getCandleUrgencyMeta(state.candles, state.caseDef.candles)
    : getCandleUrgencyMeta(10, 10);
  const stageUrgency = !reverseCaseId && state && state.phase === 'playing' && state.candles > 0 ? candleUrgency.level : 'calm';
  const lowCandleUrgent = stageUrgency === 'critical';
  const dailyStreak = computeDailyStreak(dailyStore, dailySpec.dateStr);
  const todayDailyRecord = dailyStore.completions[dailySpec.dateStr];
  const reverseUnlock = useMemo(
    () => getReverseUnlockStatus(selectedCaseSummary.id, caseRecords, ALL_CASE_CATALOG),
    [selectedCaseSummary.id, caseRecords]
  );

  return (
    <div
      className={`app phase-${reverseCaseId ? 'reverse' : activePhase} ${fontScale === 'lg' ? 'font-scale-lg' : ''} ${lowCandleUrgent ? 'low-candle' : ''} ${
        !reverseCaseId && activePhase === 'playing' ? `candle-urgency-${stageUrgency}` : ''
      }`}
      style={
        !reverseCaseId && activePhase === 'playing' && stickyTopbarHeight > 0
          ? ({ '--sticky-topbar-h': `${stickyTopbarHeight}px` } as React.CSSProperties)
          : undefined
      }
    >
      {(inGame || reverseCaseDef) && (
        <div
          className="app-backdrop"
          style={{
            backgroundImage: `url(${art((reverseCaseDef ?? state?.caseDef)?.backdropKey || 'cover_desktop')})`,
          }}
        />
      )}
      {!reverseCaseId && state && state.phase === 'playing' && state.candles > 0 && stageUrgency !== 'calm' && (
        <div
          className={`stage-candle-vignette level-${stageUrgency} ${lowCandleUrgent ? 'low-candle-vignette' : ''} ${
            state.candles <= 1 ? 'final-candle' : ''
          }`}
          aria-hidden="true"
        />
      )}
      {!reverseCaseId && state && state.phase === 'playing' && candleFx?.heavyShock && !state.cutscene && (
        <div key={`shock-${candleFx.seq}`} className="candle-shock-edge" aria-hidden="true" />
      )}

      {caseLoading && (
        <div className="case-loading-veil" role="status" aria-live="polite">
          <span>正在启封卷宗…</span>
        </div>
      )}

      {reverseCaseDef && (
        <Suspense fallback={<div className="case-loading-veil" role="status"><span>正在展开公堂…</span></div>}>
          <ReverseArena
            caseDef={reverseCaseDef}
            userApiKey={userApiKey}
            userProvider={userProvider}
            userModel={userModel}
            userDashScopeKey={userDashScopeKey}
            initialCheckpoint={resumeReverseOnOpen ? reverseCheckpoint : null}
            onCheckpointSync={setReverseCheckpoint}
            onExit={() => goHome(false)}
            onSwitchStandard={() => void startCaseById(reverseCaseDef.id, false)}
          />
        </Suspense>
      )}

      {!reverseCaseDef && activePhase === 'home' && !caseLoading && (
        <HomeCover
          selectedCase={selectedCaseSummary}
          customCases={customCases}
          caseRecords={caseRecords}
          dailySpec={dailySpec}
          dailyRevealed={dailyStore.revealedDate === dailySpec.dateStr}
          dailyRecord={todayDailyRecord}
          dailyStreak={dailyStreak}
          reverseUnlock={reverseUnlock}
          caseCheckpoints={caseCheckpoints}
          latestCheckpointId={latestCheckpointId}
          reverseCheckpoint={reverseCheckpoint}
          onResumeCheckpoint={(id) => void handleResumeCheckpoint(id)}
          onRestartCase={(caseId) => void startCaseById(caseId, false)}
          onDiscardCheckpoint={handleDiscardCheckpoint}
          onResumeReverseCheckpoint={() => void handleResumeReverseCheckpoint()}
          onDiscardReverseCheckpoint={handleDiscardReverseCheckpoint}
          onRevealDaily={handleRevealDaily}
          onStartDaily={handleStartDaily}
          onSelectCase={selectCase}
          onStart={(caseId) => void startCaseById(caseId || selectedCaseId, false)}
          onStartReverse={(caseId) => void handleStartReverse(caseId || selectedCaseId)}
          onHistory={(caseId) => void openHistoryForCase(caseId)}
          onOpenStudio={(initialTab = 'draft') => {
            setStudioTab(initialTab);
            setStudioOpen(true);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {!reverseCaseDef && state && state.phase === 'opening' && (
        <OpeningCinematic caseDef={state.caseDef} onDone={finishOpening} />
      )}

      {inGame && state && (
        <header
          ref={topbarRef}
          className={`topbar ${state.phase === 'playing' ? 'topbar-sticky' : ''}`}
          data-sticky={state.phase === 'playing' ? 'true' : undefined}
        >
          {/* P0-1：非首页左上角品牌区域为纯静态展示，严禁误触直接跳回首页 */}
          <div className="brand brand-static" aria-label="羅生門">
            <Emblem size={34} />
            <span className="brand-name">
              羅生門
              <em>
                {state.caseDef.id.startsWith('custom-')
                  ? '案头自拟'
                  : (CASE_CATEGORIES.find((c) => c.id === state.caseDef.category)?.label ?? state.caseDef.orderLabel)}{' '}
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
          {!reverseCaseDef && state.phase === 'playing' && (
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
            <button className="btn-ghost sm" onClick={() => void openHistoryForCase(state.caseDef.id)}>史料</button>
            <button
              className={`btn-ghost sm ${voiceSnap.enabled ? 'active-tool' : 'dim-tool'}`}
              onClick={toggleVoice}
              title="开启或关闭 NPC 语音配音"
            >
              {voiceSnap.enabled ? '配音开' : '配音关'}
            </button>
            <button
              className={`btn-ghost sm ${!musicMuted ? 'active-tool' : 'dim-tool'}`}
              onClick={toggleMusic}
              title="开启或关闭背景音乐与音效"
            >
              {musicMuted ? '音乐关' : '音乐开'}
            </button>
            {state.phase === 'playing' && isOnboardingAvailable(state.caseDef.id) && (
              <button
                className="btn-ghost sm tour-trigger"
                onClick={replayTour}
                title="交互式新手引导"
              >
                <span className="pc-label">引导</span>
                <span className="mob-label">?</span>
              </button>
            )}
            <button className="btn-ghost sm icon" onClick={() => setSettingsOpen(true)} aria-label="设置">⚙</button>
          </div>
        </header>
      )}

      {state && state.phase === 'playing' && candleFx?.milestone && (
        <div key={`wm-${candleFx.seq}`} className={`watch-banner ${watchInfo.urgent ? 'urgent' : ''}`} role="status">
          <span>{watchInfo.label}</span>
          <strong>{candleFx.milestone}</strong>
        </div>
      )}

      {!reverseCaseDef && state && state.phase === 'briefing' && (
        <BriefingPanel
          caseDef={state.caseDef}
          npcs={state.npcs}
          onStart={() => {
            voiceEngine.unlock();
            setState((s) => (s ? { ...s, phase: 'playing' } : s));
          }}
        />
      )}

      {!reverseCaseDef && state && state.phase === 'playing' && (
        <div className="play">
          <main className="board">
            {!hintSeen && !tourOpen && shouldShowStarterHintBar(state.caseDef.id) && (
              <div className="hint">
                <span>{state.caseDef.starterHint || '先选出两张相互矛盾的卡片，再按“对质”。'}</span>
                <button type="button" onClick={replayTour}>看界面引导</button>
                <button type="button" onClick={() => setHintSeen(true)}>知道了</button>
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
                    {stage === 2 && stuck.exactText && <strong className="stuck-hint-exact">{stuck.exactText}</strong>}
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
                  <span>{t.clock} · {t.caption}</span>
                </div>
              ))}
              {state.npcs.map((n, idx) => {
                const npcSilent = isNpcSilentLocked(n, state.caseDef.difficultyTier);
                return (
                <div className={`row ${mobileTab === n.id ? 'mob-on' : 'mob-off'} ${npcSilent ? 'row-silent' : ''}`} key={n.id}>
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
                        ? voiceEngine.resolveStaticUrl({ npcId: entry.slip.npcId as VoiceRole, text: entry.slip.currentText })
                        : entry.ev
                          ? voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: `${entry.ev.title}。${entry.ev.detail}` })
                          : null
                    );
                    const slotTag = isPrev ? '上一选' : isSelectedCard ? (readerEntries.length >= 2 ? '当前选' : '已选中') : '预览';
                    return (
                      <div key={entry.id} className={`reader-item ${isPrev ? 'prev' : 'curr'} ${itemSpeaking ? 'speaking' : ''}`}>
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
                              <span className="voice-wave" aria-hidden="true"><i /><i /><i /></span>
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
                            {entry.slip.version > 1 && <s className="reader-old"><GlossText text={entry.slip.originalText} glossary={glossary} /></s>}
                            <p><GlossText text={entry.slip.locked ? entry.slip.unlockHint ?? '' : entry.slip.currentText} glossary={glossary} /></p>
                            {entry.slip.bluffed && (
                              <p className="reader-bluff-note">批注：其辞尚圆、神色未乱，似有避重就轻之处。</p>
                            )}
                          </div>
                        ) : (
                          <p className="reader-text"><GlossText text={entry.ev ? entry.ev.detail : ''} glossary={glossary} /></p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <span className="reader-empty">点任意两张卡片可同屏对照原话、地点与在场人物，自动配音演绎最新所选；带虚线的称谓可点看释义。</span>
              )}
            </div>

            <div className={`evidence ${mobileTab === 'evidence' ? 'mob-on' : 'mob-off'}`} data-tour="evidence">
              {state.caseDef.evidences.map((ev) => (
                <button
                  type="button"
                  key={ev.id}
                  className={`ev ${state.selectedIds.includes(ev.id) ? 'sel' : ''} ${voiceSnap.speakingId === `ev-${ev.id}` ? 'speaking' : ''}`}
                  onClick={() => pick(ev.id)}
                  onMouseEnter={() => setState((s) => (s ? { ...s, focusedCardId: ev.id } : s))}
                >
                  <img src={art(ev.artKey)} alt="" draggable={false} onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />
                  <div className="ev-text"><strong>{ev.title}</strong><span>{ev.shortLabel}</span></div>
                  {state.selectedIds.includes(ev.id) && <span className="slip-badge">{state.selectedIds.indexOf(ev.id) + 1}</span>}
                </button>
              ))}
            </div>
          </main>

          {notesPanel}

          <div className={`dock ${hasLiveAi ? '' : 'dock-compact'}`} data-tour="dock">
            {voiceToast && <div className="dock-voice-tip" role="status">{voiceToast}</div>}
            <button className="btn-ghost sm mobile-only notes-toggle" data-tour="notes-toggle" onClick={() => setNotesOpen(true)}>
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
            {/* P1-5：仅配置接口密钥（公用或自带）时展示自由追问框与麦标，离线模式不放安慰剂输入框 */}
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
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="22" />
                  </svg>
                </button>
              </div>
            )}
            <div className="dock-clash-wrap">
              <button className="btn-primary" disabled={state.selectedIds.length < 2 || state.busy} onClick={() => void clash()}>
                {state.busy ? '对方思索中…' : preview?.outcome === 'repeat' ? '再问一遍' : '对质'}
              </button>
              {state.selectedIds.length === 2 && !state.busy && (
                <span className={`dock-cost-hint ${watchInfo.urgent ? 'urgent' : ''}`}>
                  {preview?.outcome === 'locked' ? '闭口不言 · 不耗烛火' : '燃1烛'}
                </span>
              )}
            </div>
            <button className="btn-ghost" onClick={() => setState((s) => (s ? { ...s, phase: 'verdict' } : s))}>落笔</button>
          </div>
        </div>
      )}

      {!reverseCaseDef && state && state.phase === 'verdict' && (
        <Suspense fallback={<div className="case-loading-veil" role="status"><span>正在铺开史卷…</span></div>}>
          <VerdictDesk
            state={state}
            onBack={() => setState((s) => (s ? { ...s, phase: 'playing' } : s))}
            onSubmit={(c) => {
              soundEngine.playStamp();
              const ended = resolveVerdict(state, c);
              if (ended.ending) {
                trackMetricsEvent('case_finish', {
                  caseId: ended.caseDef.id,
                  endingId: ended.ending.id,
                  endingType: ended.ending.id,
                });
                setCaseRecords(recordCaseCompletion(ended.caseDef.id, ended.ending));
                if (isDailyRun && ended.caseDef.id === dailySpec.caseId) {
                  const { store: nextDaily, record } = recordDailyCompletion(dailySpec, ended);
                  setDailyStore(nextDaily);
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

      {!reverseCaseDef && state && state.phase === 'ended' && state.ending && (
        <Suspense fallback={<div className="case-loading-veil" role="status"><span>正在装订定稿卷宗…</span></div>}>
          <EndingScreen
            state={state}
            dailyBadge={lastDailyBadge}
            onReplay={() => void restart()}
            onHome={() => goHome(false)}
            onHistory={() => void openHistoryForCase(state.caseDef.id)}
          />
        </Suspense>
      )}

      {state && (
        <OnboardingTour
          open={tourOpen && isOnboardingAvailable(state.caseDef.id)}
          caseDef={state.caseDef}
          allowStarterDemo={canApplyStarterDemo(state.caseDef.id)}
          onClose={handleCloseTour}
          onSelectMobileTab={setMobileTab}
        />
      )}
      {!reverseCaseDef && state && state.cutscene && (
        <Cutscene state={state} cut={state.cutscene} crosstalk={crosstalk} onClose={closeCut} />
      )}
      {historyOpen && (historyCaseDef || state?.caseDef) && (
        <HistoryModal caseDef={(historyCaseDef || state!.caseDef)} onClose={() => setHistoryOpen(false)} />
      )}
      {studioOpen && (
        <Suspense fallback={null}>
          <CustomCaseStudio
            open={studioOpen}
            initialTab={studioTab}
            customCases={customCases}
            caseRecords={caseRecords}
            serverInfo={serverInfo}
            userApiKey={userApiKey}
            userProvider={userProvider}
            userModel={userModel}
            onChangeUserApiKey={setUserApiKey}
            onChangeUserProvider={setUserProvider}
            onChangeUserModel={setUserModel}
            onClose={() => setStudioOpen(false)}
            onCaseCreated={handleCaseCreated}
            onDeleteCase={handleDeleteCustomCase}
            onPlayCase={(id) => void startCaseById(id)}
          />
        </Suspense>
      )}

      {settingsOpen && (
        <div className="modal" onClick={() => setSettingsOpen(false)}>
          <div className="modal-box settings-modal-box" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3>设置</h3>
              <button className="btn-ghost sm" onClick={() => setSettingsOpen(false)}>关闭</button>
            </header>
            <div className="setting-switches">
              <button type="button" className={`btn-ghost sm ${!musicMuted ? 'active-tool' : ''}`} onClick={toggleMusic}>
                背景音乐与音效：{musicMuted ? '已关闭' : '开启中'}
              </button>
              <button type="button" className={`btn-ghost sm ${voiceSnap.enabled ? 'active-tool' : ''}`} onClick={toggleVoice}>
                人物配音：{voiceSnap.enabled ? '开启中' : '已关闭'}
              </button>
              {state && state.phase === 'playing' && isOnboardingAvailable(state.caseDef.id) && (
                <button type="button" className="btn-ghost sm" onClick={replayTour}>
                  重看新手引导
                </button>
              )}
              {shouldShowSettingsGoHome(activePhase) && (
                <button type="button" className="btn-ghost sm" onClick={requestGoHome}>
                  返回首页
                </button>
              )}
            </div>
            <div className="setting-controls">
              <label className="setting-row">
                <span>总音量</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={musicMuted ? 0 : masterVolume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="调节总音量"
                />
                <em>{musicMuted ? '0%' : `${masterVolume}%`}</em>
              </label>
              <div className="setting-row">
                <span>阅读字号</span>
                <div className="setting-seg">
                  <button
                    type="button"
                    className={`era-chip ${fontScale === 'std' ? 'on' : ''}`}
                    onClick={() => handleFontScaleChange('std')}
                  >
                    标准
                  </button>
                  <button
                    type="button"
                    className={`era-chip ${fontScale === 'lg' ? 'on' : ''}`}
                    onClick={() => handleFontScaleChange('lg')}
                  >
                    偏大
                  </button>
                </div>
              </div>
            </div>
            <details className="settings-advanced">
              <summary>自定义接口密钥（可选，用于不限次自拟公案）</summary>
              <div className="settings-advanced-body">
                <div className="byok-provider-row" style={{ marginBottom: '8px' }}>
                  <span>服务商</span>
                  <div className="byok-provider-btns">
                    <button
                      type="button"
                      className={`era-chip ${userProvider === 'modelscope' ? 'on' : ''}`}
                      onClick={() => setUserProvider('modelscope')}
                    >
                      魔搭社区
                    </button>
                    <button
                      type="button"
                      className={`era-chip ${userProvider === 'dashscope' ? 'on' : ''}`}
                      onClick={() => setUserProvider('dashscope')}
                    >
                      阿里云百炼
                    </button>
                  </div>
                </div>
                <label className="field">
                  <span>
                    {userProvider === 'dashscope'
                      ? '阿里云百炼 API Key（仅存本页内存）'
                      : '魔搭访问令牌（仅存本页内存）'}
                  </span>
                  <input
                    type="password"
                    value={userApiKey}
                    onChange={(e) => setUserApiKey(e.target.value)}
                    placeholder={userProvider === 'dashscope' ? 'sk-…' : 'ms-…'}
                  />
                </label>
                <label className="field" style={{ marginTop: '10px' }}>
                  <span>可选：指定模型名（留空使用默认）</span>
                  <input
                    type="text"
                    value={userModel}
                    onChange={(e) => setUserModel(e.target.value)}
                    placeholder={userProvider === 'dashscope' ? 'qwen-plus' : 'Qwen/Qwen3.8-Flash-Next'}
                  />
                </label>
                <label className="field" style={{ marginTop: '10px' }}>
                  <span>可选：语音输入增强 Key（仅存本页内存）</span>
                  <input type="password" value={userDashScopeKey} onChange={(e) => setUserDashScopeKey(e.target.value)} placeholder="sk-…" />
                </label>
                <p className="byok-note" style={{ marginTop: '8px' }}>
                  说明：配置接口密钥后，对质底栏将同步开启「附一句追问」自由问话与语音输入；未配置密钥时默认走确定性古风规则推演。
                </p>
              </div>
            </details>
          </div>
        </div>
      )}

      {exitConfirmOpen && state && (
        <div className="modal" onClick={() => setExitConfirmOpen(false)} role="dialog" aria-modal="true" aria-label="确认暂离本局">
          <div className="modal-box confirm-modal-box" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3>确认离开本局？</h3>
              <button type="button" className="btn-ghost sm" onClick={() => setExitConfirmOpen(false)}>关闭</button>
            </header>
            <p className="modal-intro">
              《{state.caseDef.title}》当前勘问进度（余烛 {state.candles}/{state.caseDef.candles} 支，已勘 {state.turn} 轮）已自动暂存于本机，返回首页后可随时一键续勘。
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
    </div>
  );
};
