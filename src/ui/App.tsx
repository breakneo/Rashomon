import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_CASE_CATALOG, DEFAULT_CASE_ID, getCaseById } from '../cases';
import { applyClash, createInitialGameState, factStatus, getCardLabel, getRulesForTier, previewClash, resolveVerdict } from '../engine/gameReducer';
import {
  CASE_CATEGORIES,
  canApplyStarterDemo,
  getDifficultyMeta,
  getReverseUnlockStatus,
  getStuckHint,
  getWatchInfo,
  isOnboardingAvailable,
  shouldAutoOpenTour,
  shouldShowSettingsGoHome,
  shouldShowStarterHintBar,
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
import { buildCrosstalk, type CrosstalkEvent } from '../engine/crosstalk';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine, type VoiceRole } from '../audio/voiceEngine';
import { VoiceInputController } from '../audio/voiceInput';
import { Portrait, art } from './Portrait';
import { Emblem } from './Emblem';
import { GlossText } from './GlossText';
import { HomeCover } from './HomeCover';
import { OpeningCinematic } from './OpeningCinematic';
import { HistoryModal } from './HistoryModal';
import { Cutscene } from './Cutscene';
import { VerdictDesk } from './VerdictDesk';
import { EndingScreen } from './EndingScreen';
import { OnboardingTour } from './OnboardingTour';
import { CustomCaseStudio } from './CustomCaseStudio';
import { ReverseArena } from './ReverseArena';

const MOOD_TEXT = { calm: '从容', guarded: '强硬', sweating: '心虚', broken: '动摇' } as const;
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];
const TOUR_DONE_KEY = 'rashomon_tour_done';
const fresh = (caseId = DEFAULT_CASE_ID) => createInitialGameState(getCaseById(caseId));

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
  const [customCases, setCustomCases] = useState<StoredCustomCase[]>(() => loadCustomCases());
  const [caseRecords, setCaseRecords] = useState<Record<string, CasePlayRecord>>(() => loadCaseRecords());
  const [dailyStore, setDailyStore] = useState<DailyChallengeStore>(() => loadDailyStore());
  const dailySpec = useMemo(
    () => getDailyChallenge(formatLocalDate(), caseRecords, dailyStore),
    [caseRecords, dailyStore]
  );
  const [isDailyRun, setIsDailyRun] = useState(false);
  const [lastDailyBadge, setLastDailyBadge] = useState<{
    objectiveTitle: string;
    objectiveDesc: string;
    bonusCleared: boolean;
    streak: number;
  } | null>(null);
  const [reverseCaseId, setReverseCaseId] = useState<string | null>(null);
  const [crosstalk, setCrosstalk] = useState<(CrosstalkEvent & { seq: number }) | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(DEFAULT_CASE_ID);
  const [state, setState] = useState<GameState>(() => fresh(DEFAULT_CASE_ID));
  const [question, setQuestion] = useState('');
  const [musicMuted, setMusicMuted] = useState(false);
  const [voiceSnap, setVoiceSnap] = useState(() => voiceEngine.getSnapshot());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<'draft' | 'library'>('draft');
  const [notesOpen, setNotesOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<string>(() => getCaseById(DEFAULT_CASE_ID).npcs[0].id);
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
  const [candleFx, setCandleFx] = useState<{
    seq: number;
    kind: 'burn' | 'miss' | 'free';
    label: string;
    extinguishedIndices: number[];
    milestone?: string;
  } | null>(null);

  const voiceCtrlRef = useRef<VoiceInputController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const candleFxTimerRef = useRef<number | null>(null);
  const crosstalkTimerRef = useRef<number | null>(null);
  const glossary = state.caseDef.glossary;

  const showVoiceToast = useCallback((msg: string) => {
    setVoiceToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setVoiceToast(''), 3400);
  }, []);

  useEffect(() => {
    voiceCtrlRef.current = new VoiceInputController();
    const unsub = voiceEngine.subscribe(setVoiceSnap);
    void fetchServerStatus().then(setServerInfo);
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
    const theme = state.caseDef.bgmTheme;
    if (state.phase === 'opening') soundEngine.playCue('opening', theme);
    if (state.phase === 'playing' || state.phase === 'briefing') soundEngine.playCue('play', theme);
    if (state.phase === 'ended') soundEngine.playCue('ending', theme);
    if (state.phase === 'playing' && state.turn === 0 && shouldAutoOpenTour(state.caseDef.id, readTourDone())) {
      setTourOpen(true);
    }
    if (state.phase !== 'playing') {
      setTourOpen(false);
      voiceCtrlRef.current?.cancel();
      setVoiceRecState('idle');
    }
    if (state.phase === 'home' || state.phase === 'briefing' || state.phase === 'verdict') {
      voiceEngine.stop();
    }
  }, [state.phase, state.turn, state.caseDef.id, state.caseDef.bgmTheme]);

  type ReaderEntry =
    | { id: string; label: string; speechId: string; locked: boolean; slip: TestimonySlip; ev?: undefined }
    | { id: string; label: string; speechId: string; locked: false; ev: GameState['caseDef']['evidences'][number]; slip?: undefined };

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

  // 对质区展示最后两次所选卡片（[倒数第二次, 最后一次]）；尚未选卡时回退展示悬停预览单卡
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
  }, [state.selectedIds, state.focusedCardId, resolveReaderEntry]);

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

  const resolveCaseById = useCallback(
    (caseId: string): CaseDefinition => {
      const custom = customCases.find((item) => item.id === caseId);
      return custom ? custom.caseDef : getCaseById(caseId);
    },
    [customCases]
  );

  const selectedCase = useMemo(() => resolveCaseById(selectedCaseId), [resolveCaseById, selectedCaseId]);

  const selectCase = (caseId: string) => {
    const c = resolveCaseById(caseId);
    setSelectedCaseId(c.id);
    setMobileTab(c.npcs[0].id);
    setHintSeen(false);
    setStuckHintState(null);
    setState(createInitialGameState(c));
  };

  const startCaseById = (caseId: string, dailyMode = false) => {
    const c = resolveCaseById(caseId);
    setReverseCaseId(null);
    setSelectedCaseId(c.id);
    setMobileTab(c.npcs[0].id);
    setHintSeen(false);
    setStuckHintState(null);
    setIsDailyRun(dailyMode);
    setLastDailyBadge(null);
    setCrosstalk(null);
    voiceEngine.unlock();
    soundEngine.playSelect();
    setState({ ...createInitialGameState(c), phase: 'opening' });
  };

  const handleRevealDaily = () => {
    soundEngine.playSelect();
    setDailyStore(markDailyRevealed(dailySpec.dateStr));
    selectCase(dailySpec.caseId);
  };

  const handleStartDaily = () => {
    setDailyStore(markDailyRevealed(dailySpec.dateStr));
    startCaseById(dailySpec.caseId, true);
  };

  const handleStartReverse = (caseId?: string) => {
    const targetId = caseId || selectedCaseId;
    const status = getReverseUnlockStatus(targetId, caseRecords, ALL_CASE_CATALOG);
    if (!status.unlocked) return;
    const c = resolveCaseById(targetId);
    setSelectedCaseId(c.id);
    setIsDailyRun(false);
    setLastDailyBadge(null);
    setCrosstalk(null);
    voiceEngine.unlock();
    soundEngine.playSelect();
    setReverseCaseId(c.id);
  };

  const handleCaseCreated = (entry: StoredCustomCase) => {
    const next = saveCustomCase(entry);
    setCustomCases(next);
    setSelectedCaseId(entry.id);
    setMobileTab(entry.caseDef.npcs[0].id);
    setState(createInitialGameState(entry.caseDef));
  };

  const handleDeleteCustomCase = (id: string) => {
    const next = deleteCustomCase(id);
    setCustomCases(next);
    if (selectedCaseId === id) {
      const fallback = getCaseById(DEFAULT_CASE_ID);
      setSelectedCaseId(fallback.id);
      setMobileTab(fallback.npcs[0].id);
      setState(createInitialGameState(fallback));
    }
  };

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
    voiceEngine.unlock();
    soundEngine.playSelect();
    // 仅在新增选中（成为最后一次所选卡片）时配音演绎该卡片；取消选中时静默不重读
    if (!silentVoice && !alreadySelected) speakFocusedItem(id);
    setState((s) => {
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
    if (voiceRecState === 'recording') {
      voiceCtrlRef.current?.cancel();
      setVoiceRecState('idle');
    }
    voiceEngine.unlock();
    const [a, b] = state.selectedIds;
    const before = state;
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
    soundEngine.playClash(hit);
    const candleCost = Math.max(0, before.candles - next.candles);
    const piercedBluff = Boolean(next.cutscene?.piercedBluff);
    if (candleCost > 0 || piercedBluff) {
      const beforeWatch = getWatchInfo(before.candles, before.caseDef.candles, before.caseDef.difficultyTier);
      const nextWatch = getWatchInfo(next.candles, next.caseDef.candles, next.caseDef.difficultyTier);
      const extinguishedIndices: number[] = [];
      for (let idx = next.candles; idx < before.candles; idx++) extinguishedIndices.push(idx);
      const isMiss = next.cutscene?.outcome === 'miss';
      const kind: 'burn' | 'miss' | 'free' =
        piercedBluff && candleCost === 0 ? 'free' : isMiss || candleCost >= 2 ? 'miss' : 'burn';
      const label =
        kind === 'free'
          ? '乘胜追击 · 免耗烛火'
          : kind === 'miss'
            ? candleCost >= 2
              ? `问非所问 · 骤燃 -${candleCost} 烛`
              : `问非所问 · -${candleCost} 烛`
            : `-${candleCost} 烛`;
      const milestone =
        nextWatch.watchIndex > beforeWatch.watchIndex && nextWatch.milestoneBanner
          ? nextWatch.milestoneBanner
          : undefined;
      setCandleFx((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        kind,
        label,
        extinguishedIndices,
        milestone,
      }));
      if (candleFxTimerRef.current !== null) clearTimeout(candleFxTimerRef.current);
      candleFxTimerRef.current = window.setTimeout(() => setCandleFx(null), milestone ? 4200 : 2600);
      setTimeout(() => soundEngine.playCandleBurn(candleCost, next.candles, piercedBluff), 180);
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
    voiceEngine.stop();
    setState((s) => ({ ...s, cutscene: null, phase: s.candles <= 0 ? 'verdict' : s.phase }));
    setTimeout(() => setFlipIds([]), 900);
  };

  const handleCloseTour = (applyStarterDemo: boolean) => {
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
      setState((s) => ({ ...s, selectedIds: [pair[0], pair[1]], focusedCardId: pair[1] }));
      speakFocusedItem(pair[1]);
      showVoiceToast('已选好第一组，点击「对质」即可试玩');
    }
  };

  const replayTour = () => {
    if (!isOnboardingAvailable(state.caseDef.id)) return;
    voiceEngine.stop();
    setSettingsOpen(false);
    setMobileTab(state.caseDef.npcs[0].id);
    setTourOpen(true);
  };

  const finishOpening = useCallback(() => setState((s) => (s.phase === 'opening' ? { ...s, phase: 'briefing' } : s)), []);
  const restart = () => {
    voiceEngine.stop();
    voiceCtrlRef.current?.cancel();
    setVoiceRecState('idle');
    const c = resolveCaseById(selectedCaseId);
    setMobileTab(c.npcs[0].id);
    setHintSeen(false);
    setStuckHintState(null);
    setCandleFx(null);
    setCrosstalk(null);
    setLastDailyBadge(null);
    setState({ ...createInitialGameState(c), phase: 'playing' });
  };
  const goHome = () => {
    voiceEngine.stop();
    voiceCtrlRef.current?.cancel();
    setVoiceRecState('idle');
    soundEngine.stopBgm();
    setSettingsOpen(false);
    setNotesOpen(false);
    setTourOpen(false);
    setHistoryOpen(false);
    setStuckHintState(null);
    setCandleFx(null);
    setCrosstalk(null);
    setIsDailyRun(false);
    setLastDailyBadge(null);
    setReverseCaseId(null);
    const c = resolveCaseById(selectedCaseId);
    setMobileTab(c.npcs[0].id);
    setState(createInitialGameState(c));
  };

  const provenCount = state.caseDef.facts.filter((f) => factStatus(state, f.id) === 'proven').length;
  const preview = state.selectedIds.length === 2 ? previewClash(state, state.selectedIds[0], state.selectedIds[1]) : null;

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

  const tierRules = getRulesForTier(state.caseDef.difficultyTier);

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

  const renderSlip = (slip: TestimonySlip) => {
    const slot = state.caseDef.timeSlots[slip.timeIndex];
    const sel = state.selectedIds.includes(slip.id);
    const activeVoice = voiceSnap.speakingId === `slip-${slip.id}-v${slip.version}`;
    return (
      <button
        type="button"
        key={slip.id}
        className={`slip ${sel ? 'sel' : ''} ${slip.version > 1 ? 'revised' : ''} ${slip.bluffed ? 'bluffed' : ''} ${slip.locked ? 'locked' : ''} ${flipIds.includes(slip.id) ? 'flip' : ''} ${activeVoice ? 'speaking' : ''}`}
        style={{ backgroundImage: `url(${art(slot.artKey)})` }}
        onClick={() => pick(slip.id, slip.locked)}
        onMouseEnter={() => setState((s) => ({ ...s, focusedCardId: slip.id }))}
      >
        <div className="slip-shade" />
        <div className="slip-top">
          <span className="slip-time">{slot.label}</span>
          <span className="slip-loc">{slip.locked ? '隐秘未吐' : slip.location}</span>
        </div>
        <div className="slip-body">
          {slip.history.map((h, i) => <s key={i}>{h}</s>)}
          <strong>{slip.summary}</strong>
        </div>
        {slip.lastReply && <p className="slip-reply">“{slip.lastReply.replace(/^.*?[：:]“?/, '').slice(0, 30)}…”</p>}
        {sel && <span className="slip-badge">{state.selectedIds.indexOf(slip.id) + 1}</span>}
      </button>
    );
  };

  const notesPanel = (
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
  );

  const inGame = !reverseCaseId && ['briefing', 'playing', 'verdict', 'ended'].includes(state.phase);
  const watchInfo = getWatchInfo(state.candles, state.caseDef.candles, state.caseDef.difficultyTier);
  const lowCandleUrgent = !reverseCaseId && state.phase === 'playing' && watchInfo.urgent && state.candles > 0;
  const diffMeta = getDifficultyMeta(state.caseDef.difficultyTier);
  const dailyStreak = computeDailyStreak(dailyStore, dailySpec.dateStr);
  const todayDailyRecord = dailyStore.completions[dailySpec.dateStr];
  const reverseUnlock = useMemo(
    () => getReverseUnlockStatus(selectedCase.id, caseRecords, ALL_CASE_CATALOG),
    [selectedCase.id, caseRecords]
  );
  const reverseCaseDef = reverseCaseId ? resolveCaseById(reverseCaseId) : null;

  return (
    <div className={`app phase-${reverseCaseId ? 'reverse' : state.phase} ${lowCandleUrgent ? 'low-candle' : ''}`}>
      {(inGame || reverseCaseDef) && (
        <div
          className="app-backdrop"
          style={{ backgroundImage: `url(${art((reverseCaseDef ?? state.caseDef).backdropKey || 'cover_desktop')})` }}
        />
      )}
      {lowCandleUrgent && <div className="low-candle-vignette" aria-hidden="true" />}

      {reverseCaseDef && (
        <ReverseArena
          caseDef={reverseCaseDef}
          userApiKey={userApiKey}
          userProvider={userProvider}
          userModel={userModel}
          userDashScopeKey={userDashScopeKey}
          onExit={goHome}
          onSwitchStandard={() => startCaseById(reverseCaseDef.id, false)}
        />
      )}

      {!reverseCaseDef && state.phase === 'home' && (
        <HomeCover
          selectedCase={selectedCase}
          customCases={customCases}
          caseRecords={caseRecords}
          dailySpec={dailySpec}
          dailyRevealed={dailyStore.revealedDate === dailySpec.dateStr}
          dailyRecord={todayDailyRecord}
          dailyStreak={dailyStreak}
          reverseUnlock={reverseUnlock}
          onRevealDaily={handleRevealDaily}
          onStartDaily={handleStartDaily}
          onSelectCase={selectCase}
          onStart={(caseId) => startCaseById(caseId || selectedCaseId, false)}
          onStartReverse={(caseId) => handleStartReverse(caseId || selectedCaseId)}
          onHistory={(caseId) => {
            if (caseId && caseId !== selectedCaseId) selectCase(caseId);
            setHistoryOpen(true);
          }}
          onOpenStudio={(initialTab = 'draft') => {
            setStudioTab(initialTab);
            setStudioOpen(true);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {!reverseCaseDef && state.phase === 'opening' && <OpeningCinematic caseDef={state.caseDef} onDone={finishOpening} />}

      {inGame && (
        <header className="topbar">
          <button className="brand" onClick={goHome} title="返回首页">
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
          </button>
          {isDailyRun && (
            <span className="daily-run-pill" title={`附带挑战「${dailySpec.objective.title}」：${dailySpec.objective.desc}`}>
              今日盲盒 · {dailySpec.objective.title}
            </span>
          )}
          {!reverseCaseDef && state.phase === 'playing' && (
            <div
              className={`candles ${watchInfo.urgent ? 'urgent' : ''} ${candleFx?.kind === 'miss' ? 'shake' : ''}`}
              data-tour="candles"
              title={
                tierRules.missCandleCost > 1
                  ? `一夜五更十烛（${watchInfo.phaseText}）：每次对质烧一支；拿两件不相干的事去问会白白多烧一支；回头击穿假口供免耗烛火`
                  : `一夜五更十烛（${watchInfo.phaseText}）：每次对质烧一支；本卷为一阶入门档，问非所问仅烧一支且找对矛盾即直接击穿`
              }
            >
              {Array.from({ length: state.caseDef.candles }).map((_, i) => {
                const isLit = i < state.candles;
                const isExt = Boolean(candleFx?.extinguishedIndices.includes(i));
                return <i key={i} className={`${isLit ? 'lit' : ''} ${isExt ? 'extinguishing' : ''}`} />;
              })}
              <b className={`watch-tag ${watchInfo.urgent ? 'urgent' : ''}`}>{watchInfo.label}</b>
              <span>余烛 {state.candles}</span>
              {candleFx && (
                <em key={candleFx.seq} className={`candle-delta kind-${candleFx.kind}`} role="status">
                  {candleFx.label}
                </em>
              )}
            </div>
          )}
          <div className="top-tools">
            <button className="btn-ghost sm" onClick={() => setHistoryOpen(true)}>史料</button>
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

      {state.phase === 'playing' && candleFx?.milestone && (
        <div key={`wm-${candleFx.seq}`} className={`watch-banner ${watchInfo.urgent ? 'urgent' : ''}`} role="status">
          <span>{watchInfo.label}</span>
          <strong>{candleFx.milestone}</strong>
        </div>
      )}

      {!reverseCaseDef && state.phase === 'briefing' && (
        <section className="briefing">
          <div className="briefing-meta-row">
            <div className="briefing-role">你是 · {state.caseDef.playerRole}</div>
            {!state.caseDef.id.startsWith('custom-') && (
              <span className={`briefing-tier-badge tier-${diffMeta.tier}`} title={diffMeta.desc}>
                {diffMeta.title}
              </span>
            )}
          </div>
          <h2>{state.caseDef.mission}</h2>
          {state.caseDef.briefingSummary && (
            <div className="briefing-summary-wrap">
              <p className="briefing-summary">{state.caseDef.briefingSummary}</p>
            </div>
          )}
          <div className="briefing-section-title">当堂受审证人 · 可当面对质</div>
          <div className="briefing-cast">
            {state.npcs.map((n) => (
              <div className="cast" key={n.id}>
                <Portrait portraitKey={n.portraitKey} mood="calm" name={n.name} size="md" />
                <div className="cast-meta">
                  <strong>{n.name}</strong>
                  <span>{n.title}</span>
                  <p>{n.shortDesc}</p>
                </div>
              </div>
            ))}
          </div>
          {state.caseDef.relatedFigures && state.caseDef.relatedFigures.length > 0 && (
            <>
              <div className="briefing-section-title">案中关联人物</div>
              <div className={`briefing-related count-${state.caseDef.relatedFigures.length}`}>
                {state.caseDef.relatedFigures.map((fig) => (
                  <div className="rel-card" key={fig.id}>
                    <div className="rel-portrait">
                      <img src={art(fig.portraitKey)} alt={fig.name} draggable={false} />
                    </div>
                    <div className="rel-meta">
                      <div className="rel-head">
                        <strong>{fig.name}</strong>
                        <em className="rel-tag">{fig.relationTag}</em>
                      </div>
                      <span className="rel-title">{fig.title}</span>
                      <p className="rel-bio">{fig.bio}</p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="briefing-rules">
            <div><b>怎么问</b>找出两处对不上的说法（证词与证词，或证词与物证），选中后按“对质”。抓住真破绽，对方只能改口。</div>
            <div>
              <b>烛火</b>
              {tierRules.missCandleCost > 1
                ? `一夜 ${state.caseDef.candles} 支，每次对质烧一支；拿不相干的两件事去问，会白白多烧一支。烛尽便要落笔。`
                : `一夜 ${state.caseDef.candles} 支，每次对质烧一支（一阶入门档问偏亦仅烧一支，容错宽松）。烛尽便要落笔。`}
            </div>
            <div><b>破绽</b>口供里的漏洞，满 {tierRules.confessAt} 会彻底失守、吐露实情。</div>
            <div>
              <b>口风</b>
              对方捂嘴不松的程度。问非所问会让口风{tierRules.missGuardGain <= 6 ? '微升' : '更紧'}，满 {tierRules.lockAt} 便闭口不言；被同伙当面指认会骤松，跌至 {tierRules.secretUnlockAt} 以下会为自保交出藏着的东西。
            </div>
          </div>
          <button
            className="btn-primary btn-lg"
            onClick={() => {
              voiceEngine.unlock();
              setState((s) => ({ ...s, phase: 'playing' }));
            }}
          >
            开始勘问
          </button>
        </section>
      )}

      {!reverseCaseDef && state.phase === 'playing' && (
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
                          ? '一时难以决断？本卷配有两段式防卡关「史官锦囊」，可先看涉事方向再定夺。'
                          : '二阶轻度点拨：若遇瓶颈，可点击查看涉事方向提示。'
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
                        {stuck.level === 'two-step' ? '打开史官锦囊' : '查看方向点拨'}
                      </button>
                    )}
                    {stage === 1 && stuck.exactText && (
                      <button
                        type="button"
                        onClick={() => setStuckHintState({ ruleId: stuck.ruleId, stage: 2 })}
                      >
                        仍无头绪？查看具体对质组合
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
              {state.npcs.map((n, idx) => (
                <div className={`row ${mobileTab === n.id ? 'mob-on' : 'mob-off'}`} key={n.id}>
                  <div
                    className={`npc mood-${n.mood} ${state.log.at(-1)?.speakerNpcId === n.id ? 'active' : ''}`}
                    data-tour={idx === 0 ? 'npc-status' : undefined}
                  >
                    <Portrait portraitKey={n.portraitKey} mood={n.mood} name={n.name} size="md" />
                    <div className="npc-info">
                      <div className="npc-name"><strong>{n.name}</strong><span className={`mood-tag ${n.mood}`}>{MOOD_TEXT[n.mood]}</span></div>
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
              ))}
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
                            {entry.slip.lastReply && <p className="reader-reply">最近回应：<GlossText text={entry.slip.lastReply} glossary={glossary} /></p>}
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

          <div className="dock" data-tour="dock">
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
            <div className="dock-clash-wrap">
              <button className="btn-primary" disabled={state.selectedIds.length < 2 || state.busy} onClick={() => void clash()}>
                {state.busy ? '对方思索中…' : preview?.outcome === 'repeat' ? '再问一遍' : '对质'}
              </button>
              {state.selectedIds.length === 2 && !state.busy && (
                <span className={`dock-cost-hint ${watchInfo.urgent ? 'urgent' : ''}`}>
                  {preview?.outcome === 'repeat' ? '免耗烛火' : '燃1烛 · 问偏燃2烛'}
                </span>
              )}
            </div>
            <button className="btn-ghost" onClick={() => setState((s) => ({ ...s, phase: 'verdict' }))}>落笔</button>
          </div>
        </div>
      )}

      {!reverseCaseDef && state.phase === 'verdict' && (
        <VerdictDesk
          state={state}
          onBack={() => setState((s) => ({ ...s, phase: 'playing' }))}
          onSubmit={(c) => {
            soundEngine.playStamp();
            const ended = resolveVerdict(state, c);
            if (ended.ending) {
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
      )}

      {!reverseCaseDef && state.phase === 'ended' && state.ending && (
        <EndingScreen
          state={state}
          dailyBadge={lastDailyBadge}
          onReplay={restart}
          onHome={goHome}
          onHistory={() => setHistoryOpen(true)}
        />
      )}

      <OnboardingTour
        open={tourOpen && isOnboardingAvailable(state.caseDef.id)}
        caseDef={state.caseDef}
        allowStarterDemo={canApplyStarterDemo(state.caseDef.id)}
        onClose={handleCloseTour}
        onSelectMobileTab={setMobileTab}
      />
      {!reverseCaseDef && state.cutscene && (
        <Cutscene state={state} cut={state.cutscene} crosstalk={crosstalk} onClose={closeCut} />
      )}
      {historyOpen && <HistoryModal caseDef={state.caseDef} onClose={() => setHistoryOpen(false)} />}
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
        onPlayCase={(id) => startCaseById(id)}
      />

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
              {state.phase === 'playing' && isOnboardingAvailable(state.caseDef.id) && (
                <button type="button" className="btn-ghost sm" onClick={replayTour}>
                  重看新手引导
                </button>
              )}
              {shouldShowSettingsGoHome(state.phase) && (
                <button type="button" className="btn-ghost sm" onClick={goHome}>
                  返回首页
                </button>
              )}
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
              </div>
            </details>
          </div>
        </div>
      )}
    </div>
  );
};
