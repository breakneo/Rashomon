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
import { getReverseUnlockStatus, shouldShowSettingsGoHome } from '../engine/progression';
import type { CaseDefinition } from '../engine/types';
import type { ServerStatus, UserLlmProvider } from '../services/aiClient';
import {
  deleteCustomCase,
  loadCustomCases,
  saveCustomCase,
  type StoredCustomCase,
} from '../services/customCaseStorage';
import { loadCaseRecords, type CasePlayRecord } from '../services/caseRecordsStore';
import {
  computeDailyStreak,
  formatLocalDate,
  getDailyChallenge,
  loadDailyStore,
  markDailyRevealed,
  type DailyChallengeStore,
} from '../services/dailyChallenge';
import {
  clearReverseSession,
  loadAllCaseCheckpoints,
  loadReverseSession,
  removeCaseCheckpoint,
  saveCaseCheckpoint,
  type ActiveSessionCheckpoint,
  type ActiveSessionsBucket,
  type ReverseSessionCheckpoint,
} from '../services/sessionCheckpointStorage';
import { detectDevice, resolveDirectCaseId, trackMetricsEvent } from '../services/metricsClient';
import { art } from './art';
import { HomeCover, type HomeSelectedCaseSummary } from './HomeCover';
import type { GameSessionActions, GameShellMeta } from './GameSession';

const GameSession = lazy(() => import('./GameSession').then((m) => ({ default: m.GameSession })));
const HistoryModal = lazy(() => import('./HistoryModal').then((m) => ({ default: m.HistoryModal })));
const SettingsModal = lazy(() => import('./SettingsModal').then((m) => ({ default: m.SettingsModal })));
const CustomCaseStudio = lazy(() =>
  import('./CustomCaseStudio').then((m) => ({ default: m.CustomCaseStudio }))
);
const ReverseArena = lazy(() => import('./ReverseArena').then((m) => ({ default: m.ReverseArena })));

const DEFAULT_SERVER_INFO: ServerStatus = {
  hasServerApiKey: false,
  modelName: '',
  hasDashScopeKey: false,
  hasLocalTts: false,
  asrProvider: 'modelscope-qwen3-asr',
  ttsProvider: 'static-gemini-tts',
  supportsCustomCase: true,
  dailyFreeLimit: 1,
};

const DEFAULT_SHELL_META: GameShellMeta = {
  phase: 'home',
  lowCandleUrgent: false,
  stageUrgency: 'calm',
  stickyTopbarHeight: 0,
  canReplayTour: false,
};

const getDirectCaseIdFromLocation = (): string | null =>
  typeof window !== 'undefined' ? resolveDirectCaseId(window.location.search, PLAYABLE_CASE_IDS) : null;

function isKnownCaseId(caseId: string, customs: StoredCustomCase[]): boolean {
  return customs.some((item) => item.id === caseId) || isBuiltinCaseId(caseId);
}

function readInitialMasterVolume(): number {
  try {
    if (typeof localStorage === 'undefined') return 85;
    const raw = localStorage.getItem('rashomon_master_vol');
    if (raw === null) return 85;
    const n = Number(raw);
    if (!Number.isFinite(n)) return 85;
    return Math.round(Math.max(0, Math.min(1, n)) * 100);
  } catch {
    return 85;
  }
}

function readInitialVoiceEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const stored = localStorage.getItem('rashomon_voice_enabled_v3');
    return stored === null ? true : stored === '1';
  } catch {
    return true;
  }
}

interface ActiveCaseSession {
  key: number;
  caseDef: CaseDefinition;
  initialCheckpoint: ActiveSessionCheckpoint | null;
  isDailyRun: boolean;
}

function buildInitialBootData(): {
  customCases: StoredCustomCase[];
  selectedCaseId: string;
  directCaseId: string | null;
  initialSession: ActiveCaseSession | null;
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
      initialSession: cached
        ? { key: 1, caseDef: cached, initialCheckpoint: null, isDailyRun: false }
        : null,
      caseCheckpoints: validSessions,
      latestCheckpointId: latestId,
      reverseCheckpoint: validRev,
    };
  }

  const defaultSelectedId =
    latestId && isKnownCaseId(latestId, customs) ? latestId : DEFAULT_CASE_ID;

  return {
    customCases: customs,
    selectedCaseId: defaultSelectedId,
    directCaseId: null,
    initialSession: null,
    caseCheckpoints: validSessions,
    latestCheckpointId: latestId,
    reverseCheckpoint: validRev,
  };
}

export const App: React.FC = () => {
  const bootRef = useRef<ReturnType<typeof buildInitialBootData> | null>(null);
  if (!bootRef.current) {
    bootRef.current = buildInitialBootData();
  }
  const boot = bootRef.current;

  const sessionSeqRef = useRef(boot.initialSession ? 1 : 0);
  const serverFetchedRef = useRef(false);
  const sessionActionsRef = useRef<GameSessionActions | null>(null);

  const [customCases, setCustomCases] = useState<StoredCustomCase[]>(boot.customCases);
  const [caseRecords, setCaseRecords] = useState<Record<string, CasePlayRecord>>(() => loadCaseRecords());
  const [dailyStore, setDailyStore] = useState<DailyChallengeStore>(() => loadDailyStore());
  const dailySpec = useMemo(
    () => getDailyChallenge(formatLocalDate(), caseRecords, dailyStore),
    [caseRecords, dailyStore]
  );
  const [caseCheckpoints, setCaseCheckpoints] = useState<Record<string, ActiveSessionCheckpoint>>(
    boot.caseCheckpoints
  );
  const [latestCheckpointId, setLatestCheckpointId] = useState<string | null>(boot.latestCheckpointId);
  const [reverseCheckpoint, setReverseCheckpoint] = useState<ReverseSessionCheckpoint | null>(
    boot.reverseCheckpoint
  );
  const [resumeReverseOnOpen, setResumeReverseOnOpen] = useState(false);
  const [reverseCaseId, setReverseCaseId] = useState<string | null>(null);
  const [reverseCaseDef, setReverseCaseDef] = useState<CaseDefinition | null>(null);
  const [activeSession, setActiveSession] = useState<ActiveCaseSession | null>(boot.initialSession);
  const [shellMeta, setShellMeta] = useState<GameShellMeta>(DEFAULT_SHELL_META);
  const [historyCaseDef, setHistoryCaseDef] = useState<CaseDefinition | null>(null);
  const [caseLoading, setCaseLoading] = useState<boolean>(Boolean(boot.directCaseId && !boot.initialSession));
  const [selectedCaseId, setSelectedCaseId] = useState<string>(boot.selectedCaseId);
  const [musicMuted, setMusicMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState<number>(readInitialMasterVolume);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(readInitialVoiceEnabled);
  const [fontScale, setFontScale] = useState<'std' | 'lg'>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('rashomon_font_scale') === 'lg'
        ? 'lg'
        : 'std';
    } catch {
      return 'std';
    }
  });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<'draft' | 'library'>('draft');
  const [serverInfo, setServerInfo] = useState<ServerStatus>(DEFAULT_SERVER_INFO);
  const [userProvider, setUserProvider] = useState<UserLlmProvider>('modelscope');
  const [userApiKey, setUserApiKey] = useState('');
  const [userModel, setUserModel] = useState('');
  const [userDashScopeKey, setUserDashScopeKey] = useState('');

  const syncCheckpointsBucket = useCallback((bucket: ActiveSessionsBucket) => {
    setCaseCheckpoints(bucket.sessions);
    setLatestCheckpointId(bucket.latestCaseId);
  }, []);

  const ensureServerStatus = useCallback(() => {
    if (serverFetchedRef.current) return;
    serverFetchedRef.current = true;
    void import('../services/aiClient').then((m) => m.fetchServerStatus().then(setServerInfo));
  }, []);

  // 首屏归因埋点 & ?case= 直达并行预热
  useEffect(() => {
    const directCaseId = getDirectCaseIdFromLocation();
    trackMetricsEvent('landing', {
      caseId: directCaseId || DEFAULT_CASE_ID,
      device: detectDevice(),
    });
    if (directCaseId && !boot.initialSession) {
      setCaseLoading(true);
      ensureServerStatus();
      void Promise.all([loadCaseById(directCaseId), import('./GameSession')])
        .then(([c]) => {
          sessionSeqRef.current += 1;
          setActiveSession({
            key: sessionSeqRef.current,
            caseDef: c,
            initialCheckpoint: null,
            isDailyRun: false,
          });
        })
        .finally(() => setCaseLoading(false));
    }
  }, [boot.initialSession, ensureServerStatus]);

  // 仅当进入局内 / 易位自辩 / 设置 / 自拟工坊时按需拉取服务端状态
  useEffect(() => {
    if (activeSession || reverseCaseDef || settingsOpen || studioOpen) {
      ensureServerStatus();
    }
  }, [activeSession, reverseCaseDef, settingsOpen, studioOpen, ensureServerStatus]);

  // 首页首屏 LCP 稳定后，空闲静默预取当前选中卷宗与 GameSession 分包，点「启卷」零感知秒开
  useEffect(() => {
    if (activeSession || reverseCaseId || caseLoading) return;
    let idleId: number | null = null;
    const timer = window.setTimeout(() => {
      const warmup = () => {
        prefetchCaseById(selectedCaseId);
        void import('./GameSession');
      };
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
        .requestIdleCallback;
      if (typeof ric === 'function') {
        idleId = ric(warmup, { timeout: 2000 });
      } else {
        warmup();
      }
    }, 1500);
    return () => {
      clearTimeout(timer);
      const cancelRic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (idleId !== null && typeof cancelRic === 'function') {
        cancelRic(idleId);
      }
    };
  }, [activeSession, reverseCaseId, caseLoading, selectedCaseId]);

  // 顶层弹窗（设置 / 史料 / 自拟工坊）统一 Esc 关闭
  useEffect(() => {
    if (!settingsOpen && !historyOpen && !studioOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (settingsOpen) {
        ev.preventDefault();
        setSettingsOpen(false);
      } else if (historyOpen) {
        ev.preventDefault();
        setHistoryOpen(false);
      } else if (studioOpen) {
        ev.preventDefault();
        setStudioOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [settingsOpen, historyOpen, studioOpen]);

  const handleVolumeChange = useCallback(
    (pct: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      setMasterVolume(clamped);
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem('rashomon_master_vol', String(clamped / 100));
      } catch {
        // 忽略受限存储
      }
      if (clamped > 0 && musicMuted) {
        setMusicMuted(false);
      }
    },
    [musicMuted]
  );

  const handleToggleMusic = useCallback(() => {
    setMusicMuted((m) => !m);
  }, []);

  const handleToggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('rashomon_voice_enabled_v3', next ? '1' : '0');
        }
      } catch {
        // 忽略受限存储
      }
      return next;
    });
  }, []);

  const handleFontScaleChange = useCallback((next: 'std' | 'lg') => {
    setFontScale(next);
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('rashomon_font_scale', next);
    } catch {
      // 忽略无痕模式写入受限
    }
  }, []);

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
    prefetchCaseById(caseId);
  };

  const openHistoryForCase = async (caseId?: string) => {
    const targetId = caseId || activeSession?.caseDef.id || selectedCaseId;
    if (caseId && caseId !== selectedCaseId) {
      setSelectedCaseId(caseId);
    }
    if (activeSession && activeSession.caseDef.id === targetId) {
      setHistoryCaseDef(activeSession.caseDef);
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
    void import('../audio/voiceEngine').then((m) => m.voiceEngine.unlock());
    void import('../audio/soundEngine').then((m) => m.soundEngine.playSelect());
    setCaseLoading(true);
    try {
      const [c] = await Promise.all([loadResolvedCaseById(caseId), import('./GameSession')]);
      syncCheckpointsBucket(removeCaseCheckpoint(c.id));
      setReverseCaseId(null);
      setReverseCaseDef(null);
      setResumeReverseOnOpen(false);
      setSelectedCaseId(c.id);
      sessionSeqRef.current += 1;
      setShellMeta({ ...DEFAULT_SHELL_META, phase: 'opening' });
      setActiveSession({
        key: sessionSeqRef.current,
        caseDef: c,
        initialCheckpoint: null,
        isDailyRun: dailyMode,
      });
    } finally {
      setCaseLoading(false);
    }
  };

  const handleResumeCheckpoint = async (caseId?: string) => {
    const targetId = caseId ?? latestCheckpointId;
    const cp = targetId ? caseCheckpoints[targetId] : null;
    if (!cp) return;
    if (!isKnownCaseId(cp.caseId, customCases)) {
      syncCheckpointsBucket(removeCaseCheckpoint(cp.caseId));
      return;
    }
    void import('../audio/voiceEngine').then((m) => m.voiceEngine.unlock());
    void import('../audio/soundEngine').then((m) => m.soundEngine.playSelect());
    setCaseLoading(true);
    try {
      const [targetCase] = await Promise.all([loadResolvedCaseById(cp.caseId), import('./GameSession')]);
      const activeCp: ActiveSessionCheckpoint = { ...cp, pausedAtHome: false, savedAt: Date.now() };
      syncCheckpointsBucket(saveCaseCheckpoint(activeCp));
      setReverseCaseId(null);
      setReverseCaseDef(null);
      setResumeReverseOnOpen(false);
      setSelectedCaseId(targetCase.id);
      sessionSeqRef.current += 1;
      setShellMeta({ ...DEFAULT_SHELL_META, phase: cp.phase });
      setActiveSession({
        key: sessionSeqRef.current,
        caseDef: targetCase,
        initialCheckpoint: activeCp,
        isDailyRun: Boolean(cp.isDailyRun && cp.dailyDateStr === dailySpec.dateStr),
      });
    } finally {
      setCaseLoading(false);
    }
  };

  const handleDiscardCheckpoint = (caseId?: string) => {
    const targetId = caseId ?? latestCheckpointId;
    if (!targetId) return;
    syncCheckpointsBucket(removeCaseCheckpoint(targetId));
  };

  const handleResumeReverseCheckpoint = async () => {
    if (!reverseCheckpoint) return;
    if (!isKnownCaseId(reverseCheckpoint.caseId, customCases)) {
      clearReverseSession();
      setReverseCheckpoint(null);
      return;
    }
    void import('../audio/voiceEngine').then((m) => m.voiceEngine.unlock());
    void import('../audio/soundEngine').then((m) => m.soundEngine.playSelect());
    setCaseLoading(true);
    try {
      const targetCase = await loadResolvedCaseById(reverseCheckpoint.caseId);
      setSelectedCaseId(targetCase.id);
      setActiveSession(null);
      setShellMeta(DEFAULT_SHELL_META);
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
    void import('../audio/soundEngine').then((m) => m.soundEngine.playSelect());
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
    void import('../audio/voiceEngine').then((m) => m.voiceEngine.unlock());
    void import('../audio/soundEngine').then((m) => m.soundEngine.playSelect());
    setCaseLoading(true);
    try {
      const c = await loadResolvedCaseById(targetId);
      setSelectedCaseId(c.id);
      setActiveSession(null);
      setShellMeta(DEFAULT_SHELL_META);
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
  };

  const handleDeleteCustomCase = (id: string) => {
    const next = deleteCustomCase(id);
    setCustomCases(next);
    syncCheckpointsBucket(removeCaseCheckpoint(id));
    if (selectedCaseId === id) {
      setSelectedCaseId(DEFAULT_CASE_ID);
    }
  };

  const handleExitToHome = useCallback(() => {
    setSettingsOpen(false);
    setHistoryOpen(false);
    setReverseCaseId(null);
    setReverseCaseDef(null);
    setResumeReverseOnOpen(false);
    setActiveSession(null);
    setShellMeta(DEFAULT_SHELL_META);
  }, []);

  const dailyStreak = computeDailyStreak(dailyStore, dailySpec.dateStr);
  const todayDailyRecord = dailyStore.completions[dailySpec.dateStr];
  const reverseUnlock = useMemo(
    () => getReverseUnlockStatus(selectedCaseSummary.id, caseRecords, ALL_CASE_CATALOG),
    [selectedCaseSummary.id, caseRecords]
  );

  const activePhase = reverseCaseId ? 'reverse' : activeSession ? shellMeta.phase : 'home';
  const isPlaying = !reverseCaseId && Boolean(activeSession) && shellMeta.phase === 'playing';

  return (
    <div
      className={`app phase-${activePhase} ${fontScale === 'lg' ? 'font-scale-lg' : ''} ${
        isPlaying && shellMeta.lowCandleUrgent ? 'low-candle' : ''
      } ${isPlaying ? `candle-urgency-${shellMeta.stageUrgency}` : ''}`}
      style={
        isPlaying && shellMeta.stickyTopbarHeight > 0
          ? ({ '--sticky-topbar-h': `${shellMeta.stickyTopbarHeight}px` } as React.CSSProperties)
          : undefined
      }
    >
      {reverseCaseDef && (
        <div
          className="app-backdrop"
          style={{
            backgroundImage: `url(${art(reverseCaseDef.backdropKey || 'cover_desktop')})`,
          }}
        />
      )}

      {caseLoading && (
        <div className="case-loading-veil" role="status" aria-live="polite">
          <span>正在启封卷宗…</span>
        </div>
      )}

      {reverseCaseDef && (
        <Suspense
          fallback={
            <div className="case-loading-veil" role="status">
              <span>正在展开公堂…</span>
            </div>
          }
        >
          <ReverseArena
            caseDef={reverseCaseDef}
            userApiKey={userApiKey}
            userProvider={userProvider}
            userModel={userModel}
            userDashScopeKey={userDashScopeKey}
            initialCheckpoint={resumeReverseOnOpen ? reverseCheckpoint : null}
            onCheckpointSync={setReverseCheckpoint}
            onExit={handleExitToHome}
            onSwitchStandard={() => void startCaseById(reverseCaseDef.id, false)}
          />
        </Suspense>
      )}

      {!reverseCaseDef && !activeSession && !caseLoading && (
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

      {!reverseCaseDef && activeSession && (
        <Suspense
          fallback={
            <div className="case-loading-veil" role="status">
              <span>正在启封卷宗…</span>
            </div>
          }
        >
          <GameSession
            key={activeSession.key}
            caseDef={activeSession.caseDef}
            initialCheckpoint={activeSession.initialCheckpoint}
            isDailyRun={activeSession.isDailyRun}
            dailySpec={dailySpec}
            serverInfo={serverInfo}
            musicMuted={musicMuted}
            masterVolume={masterVolume}
            voiceEnabled={voiceEnabled}
            userProvider={userProvider}
            userApiKey={userApiKey}
            userModel={userModel}
            userDashScopeKey={userDashScopeKey}
            hasExternalModalOpen={settingsOpen || historyOpen || studioOpen}
            actionsRef={sessionActionsRef}
            onShellMetaChange={setShellMeta}
            onToggleMusic={handleToggleMusic}
            onToggleVoice={handleToggleVoice}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenHistory={(c) => {
              setHistoryCaseDef(c);
              setHistoryOpen(true);
            }}
            onCheckpointsSync={syncCheckpointsBucket}
            onCaseRecordsSync={setCaseRecords}
            onDailyStoreSync={setDailyStore}
            onExitHome={handleExitToHome}
          />
        </Suspense>
      )}

      {historyOpen && (historyCaseDef || activeSession?.caseDef) && (
        <Suspense fallback={null}>
          <HistoryModal
            caseDef={(historyCaseDef || activeSession!.caseDef)}
            onClose={() => setHistoryOpen(false)}
          />
        </Suspense>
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
        <Suspense fallback={null}>
          <SettingsModal
            musicMuted={musicMuted}
            voiceEnabled={voiceEnabled}
            masterVolume={masterVolume}
            fontScale={fontScale}
            canReplayTour={Boolean(activeSession) && shellMeta.canReplayTour}
            showGoHome={Boolean(activeSession) && shouldShowSettingsGoHome(shellMeta.phase)}
            userProvider={userProvider}
            userApiKey={userApiKey}
            userModel={userModel}
            userDashScopeKey={userDashScopeKey}
            onToggleMusic={handleToggleMusic}
            onToggleVoice={handleToggleVoice}
            onVolumeChange={handleVolumeChange}
            onFontScaleChange={handleFontScaleChange}
            onReplayTour={() => {
              setSettingsOpen(false);
              sessionActionsRef.current?.replayTour();
            }}
            onRequestGoHome={() => {
              setSettingsOpen(false);
              sessionActionsRef.current?.requestGoHome();
            }}
            onChangeUserProvider={setUserProvider}
            onChangeUserApiKey={setUserApiKey}
            onChangeUserModel={setUserModel}
            onChangeUserDashScopeKey={setUserDashScopeKey}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
