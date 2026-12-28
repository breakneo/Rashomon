import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_CASE_CATALOG, loadAllCases } from '../cases/catalog';
import { DIFFICULTY_LADDER, getPlayerStageProgress } from '../engine/progression';
import type { DifficultyTier } from '../engine/types';
import { buildAssetPoolFromCases, type DynamicAssetPool } from '../../server/assetPoolCore.mjs';
import { ANCIENT_CHINA_GENRE, checkDuplicateCasePrompt, checkPromptGenreCompliance } from '../../server/genreConfig.mjs';
import { requestGenerateCase, type ServerStatus, type UserLlmProvider } from '../services/aiClient';
import {
  exportCustomCaseJson,
  importCustomCaseJson,
  type StoredCustomCase,
} from '../services/customCaseStore';
import type { CasePlayRecord } from '../services/caseRecordsStore';
import { Portrait } from './Portrait';

interface Props {
  open: boolean;
  initialTab?: 'draft' | 'library';
  customCases: StoredCustomCase[];
  caseRecords: Record<string, CasePlayRecord>;
  serverInfo: ServerStatus;
  userApiKey: string;
  userProvider: UserLlmProvider;
  userModel: string;
  onChangeUserApiKey: (val: string) => void;
  onChangeUserProvider: (val: UserLlmProvider) => void;
  onChangeUserModel: (val: string) => void;
  onClose: () => void;
  onCaseCreated: (entry: StoredCustomCase) => void;
  onDeleteCase: (id: string) => void;
  onPlayCase: (caseId: string) => void;
}

const PROGRESS_STEPS = [
  '一、拟定案情与人物脉络…',
  '二、编排三方证词与暗线…',
  '三、核验逻辑矛盾与多结局…',
  '四、装订成卷、匹配画乐…',
];

function formatDate(ts: number): string {
  try {
    const d = new Date(ts);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

/** 案头自拟工坊：去技术化玩家界面 + 古风进度条 + 可折叠自带魔搭/百炼密钥 + 本地卷宗库 */
export const CustomCaseStudio: React.FC<Props> = ({
  open,
  initialTab = 'draft',
  customCases,
  caseRecords,
  serverInfo,
  userApiKey,
  userProvider,
  userModel,
  onChangeUserApiKey,
  onChangeUserProvider,
  onChangeUserModel,
  onClose,
  onCaseCreated,
  onDeleteCase,
  onPlayCase,
}) => {
  const genre = ANCIENT_CHINA_GENRE;
  const [tab, setTab] = useState<'draft' | 'library'>(initialTab);
  const [prompt, setPrompt] = useState('');
  const [extraContext, setExtraContext] = useState('');
  const [eraId, setEraId] = useState('any');
  const stageProgress = useMemo(() => getPlayerStageProgress(caseRecords, ALL_CASE_CATALOG), [caseRecords]);
  const [difficultyTier, setDifficultyTier] = useState<DifficultyTier>(1);
  const [keyPanelOpen, setKeyPanelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [createdPreview, setCreatedPreview] = useState<{
    entry: StoredCustomCase;
    elapsedMs: number;
  } | null>(null);
  const [importMsg, setImportMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keyInputRef = useRef<HTMLInputElement | null>(null);
  const byokSectionRef = useRef<HTMLDivElement | null>(null);

  const [assetPool, setAssetPool] = useState<DynamicAssetPool>(() => buildAssetPoolFromCases([]));

  useEffect(() => {
    if (!open || assetPool.sourceCaseIds.length > 0) return;
    let alive = true;
    void loadAllCases().then((cases) => {
      if (alive) setAssetPool(buildAssetPoolFromCases(cases));
    });
    return () => {
      alive = false;
    };
  }, [open, assetPool.sourceCaseIds.length]);
  const hasUserKey = userApiKey.trim().length >= 8;
  const hasAnyKey = hasUserKey || serverInfo.hasServerApiKey;
  const dailyLimit = serverInfo.dailyFreeLimit ?? 1;

  const openAndFocusKeyPanel = () => {
    setKeyPanelOpen(true);
    window.setTimeout(() => {
      byokSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      keyInputRef.current?.focus();
    }, 60);
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  // P1-7：确保在弹窗内任意输入控件聚焦时，按 Escape 均可稳定关闭「案头自拟」
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !busy) {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, busy, onClose]);

  useEffect(() => {
    if (!busy) {
      setStepIdx(0);
      return;
    }
    setStepIdx(0);
    const t1 = window.setTimeout(() => setStepIdx(1), 5000);
    const t2 = window.setTimeout(() => setStepIdx(2), 14000);
    const t3 = window.setTimeout(() => setStepIdx(3), 24000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [busy]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setCooldownSec((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownSec]);

  if (!open) return null;

  const handleGenerate = async () => {
    if (busy) return;
    setErrorMsg('');
    setCreatedPreview(null);
    const check = checkPromptGenreCompliance(prompt, genre);
    if (!check.ok) {
      setErrorMsg(check.reason || '请调整公案设想后再试。');
      return;
    }
    const existingCustomTitles = customCases.map((c) => c.caseDef.title);
    const dup = checkDuplicateCasePrompt(`${prompt} ${extraContext}`, existingCustomTitles);
    if (!dup.ok) {
      setErrorMsg(dup.reason || '游戏中已收录该公案，请更换尚未收录的新案件。');
      return;
    }
    if (!hasAnyKey) {
      setKeyPanelOpen(true);
      setErrorMsg('当前未配置公用额度，请先在下方填入个人魔搭或阿里云百炼 API Key 后再起草。');
      return;
    }
    const safeTier: DifficultyTier = difficultyTier <= stageProgress.unlockedTier ? difficultyTier : stageProgress.unlockedTier;
    setBusy(true);
    const res = await requestGenerateCase({
      prompt,
      extraContext,
      eraId,
      genreId: genre.id,
      difficultyTier: safeTier,
      existingTitles: existingCustomTitles,
      userApiKey: hasUserKey ? userApiKey : undefined,
      userProvider,
      userModel: hasUserKey ? userModel : undefined,
    });
    setBusy(false);

    if (!res.ok || !res.caseDef) {
      if (res.code === 'DAILY_LIMIT_REACHED' || res.code === 'NO_API_KEY') {
        setKeyPanelOpen(true);
      }
      if (res.retryAfterSec && res.retryAfterSec > 0 && res.retryAfterSec <= 120 && !hasUserKey) {
        setCooldownSec(res.retryAfterSec);
      }
      setErrorMsg(res.reason || '本次起草未能成卷，请微调设想或稍后再试。');
      return;
    }

    const entry: StoredCustomCase = {
      id: res.caseDef.id,
      createdAt: Date.now(),
      minSteps: res.validation?.metrics.minStepsToAllTruths ?? null,
      modelName: res.meta?.modelName,
      caseDef: res.caseDef,
    };
    onCaseCreated(entry);
    setCreatedPreview({
      entry,
      elapsedMs: res.meta?.elapsedMs ?? 0,
    });
  };

  const handleDownloadJson = (entry: StoredCustomCase) => {
    const content = exportCustomCaseJson(entry);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rashomon-${entry.caseDef.title.replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]/g, '') || entry.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportMsg('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 300_000) {
      setImportMsg('文件过大（上限 300KB），无法导入。');
      return;
    }
    try {
      const text = await file.text();
      const res = importCustomCaseJson(text, assetPool);
      if (!res.ok) {
        setImportMsg(res.reason);
        return;
      }
      onCaseCreated(res.entry);
      setImportMsg(`已装订入库：《${res.entry.caseDef.title}》，可立即启卷勘问。`);
    } catch {
      setImportMsg('读取卷宗文件失败，请确认文件未损坏。');
    }
  };

  return (
    <div className="modal" onClick={() => !busy && onClose()} role="dialog" aria-modal="true" aria-label="案头自拟公案工坊">
      <div className="modal-box studio-box" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div className="studio-title-wrap">
            <h3>案头自拟 · 执笔造案</h3>
            <span className="studio-badge">{genre.badge}</span>
          </div>
          <button type="button" className="btn-ghost sm" disabled={busy} onClick={onClose}>关闭</button>
        </header>

        <div className="studio-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'draft'}
            className={`studio-tab ${tab === 'draft' ? 'on' : ''}`}
            onClick={() => setTab('draft')}
          >
            新拟公案
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'library'}
            className={`studio-tab ${tab === 'library' ? 'on' : ''}`}
            onClick={() => setTab('library')}
          >
            我的自拟卷宗（{customCases.length}）
          </button>
        </div>

        {tab === 'draft' && (
          <div className="studio-body">
            <div className="studio-status-bar">
              <div>
                <strong>极速古风成卷 · 预计 25–45 秒</strong>
                <span>
                  写下你想审的古代奇案，案卷将自行补全三方口供、证物线索与五种结局，并匹配内置古风插画与器乐（自拟卷宗默认静默无配音，自动存入本机浏览器）。
                </span>
              </div>
              <div className="studio-quota">
                {hasUserKey ? (
                  <em className="quota-ok">
                    已启用个人{userProvider === 'dashscope' ? '阿里云百炼' : '魔搭'}密钥 · 不限每日卷数
                  </em>
                ) : serverInfo.hasServerApiKey ? (
                  <em className="quota-pub">
                    今日公用免费额度：每人每日 {dailyLimit} 卷
                    <button type="button" className="link-btn" onClick={() => setKeyPanelOpen((v) => !v)}>
                      {keyPanelOpen ? '收起密钥设置' : '自带密钥不限次'}
                    </button>
                  </em>
                ) : (
                  <em className="quota-warn">
                    当前需填写个人密钥
                    <button type="button" className="link-btn" onClick={openAndFocusKeyPanel}>
                      展开填写
                    </button>
                  </em>
                )}
              </div>
            </div>

            <div className="studio-section">
              <div className="studio-label">1. 想审什么案子（可点选灵感，也可自由发挥）</div>
              <div className="studio-presets">
                {genre.presetIdeas.map((idea) => (
                  <button
                    key={idea.id}
                    type="button"
                    disabled={busy}
                    className={`preset-chip ${prompt === idea.prompt ? 'on' : ''}`}
                    onClick={() => {
                      setPrompt(idea.prompt);
                      setEraId(idea.eraId);
                      setErrorMsg('');
                    }}
                  >
                    {idea.label}
                  </button>
                ))}
              </div>
              <div className="studio-field" style={{ marginTop: '8px' }}>
                <div className="studio-label-row">
                  <span className="studio-sub-hint">一句话或几行案情构思即可（仅限中国古代历史或公案）</span>
                  <span className="studio-count">{prompt.trim().length} / 320</span>
                </div>
                <textarea
                  rows={3}
                  maxLength={320}
                  disabled={busy}
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={genre.placeholder}
                />
              </div>
            </div>

            <div className="studio-section">
              <div className="studio-label-row">
                <span className="studio-label">2. 卷宗难度（可选你当前已达阶段）</span>
                <span className="studio-sub-hint">
                  当前已达：{DIFFICULTY_LADDER[stageProgress.unlockedTier].title}
                </span>
              </div>
              <div className="studio-tier-grid">
                {([1, 2, 3, 4, 5] as DifficultyTier[]).map((t) => {
                  const meta = DIFFICULTY_LADDER[t];
                  const unlocked = t <= stageProgress.unlockedTier;
                  const lockHint =
                    t === 2
                      ? `玩过 ${stageProgress.tier1Required} 卷一阶正卷解锁（${stageProgress.tier1Cleared}/${stageProgress.tier1Required}）`
                      : t === 3
                        ? stageProgress.tier2Required > 0
                          ? `玩过 ${stageProgress.tier2Required} 卷二阶正卷解锁（${stageProgress.tier2Cleared}/${stageProgress.tier2Required}）`
                          : '待二阶正卷开放后解锁'
                        : t === 4
                          ? stageProgress.tier3Required > 0
                            ? `玩过 ${stageProgress.tier3Required} 卷三阶正卷解锁（${stageProgress.tier3Cleared}/${stageProgress.tier3Required}）`
                            : '待三阶正卷开放后解锁'
                          : stageProgress.tier4Required > 0
                            ? `玩过 ${stageProgress.tier4Required} 卷四阶正卷解锁（${stageProgress.tier4Cleared}/${stageProgress.tier4Required}）`
                            : '待四阶正卷开放后解锁';
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={busy || !unlocked}
                      className={`studio-tier-btn ${difficultyTier === t && unlocked ? 'on' : ''} ${!unlocked ? 'locked' : ''}`}
                      title={unlocked ? meta.desc : lockHint}
                      onClick={() => unlocked && setDifficultyTier(t)}
                    >
                      <strong>{!unlocked ? '🔒 ' : ''}{meta.title}</strong>
                      <span>{unlocked ? meta.desc : lockHint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="studio-section">
              <div className="studio-label">3. 朝代与氛围</div>
              <div className="studio-eras">
                {genre.eraOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={busy}
                    title={opt.hint}
                    className={`era-chip ${eraId === opt.id ? 'on' : ''}`}
                    onClick={() => setEraId(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="studio-section studio-field">
              <div className="studio-label-row">
                <span className="studio-label">4. 补充背景或想藏的反转（可选，留空则由案卷自行补全）</span>
                <span className="studio-count">{extraContext.trim().length} / 260</span>
              </div>
              <textarea
                rows={2}
                maxLength={260}
                disabled={busy}
                value={extraContext}
                onChange={(e) => setExtraContext(e.target.value)}
                placeholder="例如：希望表面最老实的书吏才是幕后黑手，且牵出一桩十年前旧案……（可不填）"
              />
            </label>

            <div className="studio-byok" ref={byokSectionRef}>
              <button
                type="button"
                className="studio-byok-toggle"
                onClick={() => setKeyPanelOpen((v) => !v)}
              >
                <span>{keyPanelOpen ? '▾' : '▸'} 自定义模型与密钥（可选 · 支持魔搭 / 阿里云百炼，解锁不限次创作）</span>
                {hasUserKey && <b>已填入</b>}
              </button>
              {keyPanelOpen && (
                <div className="studio-byok-body">
                  <div className="byok-provider-row">
                    <span>服务商</span>
                    <div className="byok-provider-btns">
                      <button
                        type="button"
                        className={`era-chip ${userProvider === 'modelscope' ? 'on' : ''}`}
                        onClick={() => onChangeUserProvider('modelscope')}
                      >
                        魔搭社区 (ModelScope)
                      </button>
                      <button
                        type="button"
                        className={`era-chip ${userProvider === 'dashscope' ? 'on' : ''}`}
                        onClick={() => onChangeUserProvider('dashscope')}
                      >
                        阿里云百炼 (DashScope)
                      </button>
                    </div>
                  </div>
                  <label className="field">
                    <span>
                      {userProvider === 'dashscope'
                        ? '阿里云百炼 API Key（仅保存在当前页面内存，刷新即清）'
                        : '魔搭社区访问令牌（仅保存在当前页面内存，刷新即清）'}
                    </span>
                    <input
                      ref={keyInputRef}
                      type="password"
                      value={userApiKey}
                      onChange={(e) => onChangeUserApiKey(e.target.value)}
                      placeholder={userProvider === 'dashscope' ? 'sk-…' : 'ms-…'}
                    />
                  </label>
                  <label className="field">
                    <span>指定文本模型（可选，留空自动选用推荐模型）</span>
                    <input
                      type="text"
                      value={userModel}
                      onChange={(e) => onChangeUserModel(e.target.value)}
                      placeholder={userProvider === 'dashscope' ? '默认 qwen-plus' : '默认 Qwen/Qwen3.8-Flash-Next'}
                    />
                  </label>
                  <p className="byok-note">
                    素材兜底说明：自拟卷宗默认采用零额外开销兜底——插画与古风器乐自动复用最贴合朝代的内置素材，语音默认静默；即使所选服务商无生图/配乐接口也可顺畅成卷。
                  </p>
                </div>
              )}
            </div>

            {busy && (
              <div className="studio-progress" role="status" aria-live="polite">
                <div className="prog-eta">正在为你起草并装订新卷，预计约 25–45 秒，请稍候片刻…</div>
                {PROGRESS_STEPS.map((label, idx) => (
                  <div key={label} className={`prog-step ${idx < stepIdx ? 'done' : idx === stepIdx ? 'active' : ''}`}>
                    <i>{idx < stepIdx ? '✓' : idx + 1}</i>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            )}

            {errorMsg && (
              <div className="studio-error" role="alert">
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="studio-actions">
              {!hasAnyKey ? (
                <button
                  type="button"
                  className="btn-primary needs-key"
                  disabled={busy}
                  onClick={() => {
                    openAndFocusKeyPanel();
                    setErrorMsg('当前未配置公用额度，请先在上方填写个人魔搭或阿里云百炼 API Key，再起草卷宗。');
                  }}
                >
                  请先在上方填写接口密钥
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy || (!hasUserKey && cooldownSec > 0) || prompt.trim().length < 6}
                  onClick={() => void handleGenerate()}
                >
                  {busy
                    ? '正在执笔成卷…'
                    : !hasUserKey && cooldownSec > 0
                      ? `请稍候（${cooldownSec}s）`
                      : '开始起草卷宗'}
                </button>
              )}
              <span className="studio-tip">
                {!hasAnyKey
                  ? '点击按钮即可展开密钥输入框；填写后可随时执笔成卷，也可切至「我的自拟卷宗」直接导入已有卷宗文件。'
                  : '成卷后自动收录至「案头自拟」，可随时启卷勘问或导出分享给好友。'}
              </span>
            </div>

            {createdPreview && (
              <div className="studio-preview">
                <div className="preview-head">
                  <div>
                    <span className="preview-ok">
                      ✔ 新卷已装订妥当 · 用时 {(createdPreview.elapsedMs / 1000).toFixed(1)} 秒
                    </span>
                    <h4>《{createdPreview.entry.caseDef.title}》</h4>
                    <p className="preview-era">
                      {createdPreview.entry.caseDef.eraLine} · 你是 {createdPreview.entry.caseDef.playerRole}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      onClose();
                      onPlayCase(createdPreview.entry.id);
                    }}
                  >
                    立即启卷
                  </button>
                </div>
                <p className="preview-mission">{createdPreview.entry.caseDef.briefingSummary}</p>
                <div className="preview-cast">
                  {createdPreview.entry.caseDef.npcs.map((n) => (
                    <div className="preview-npc" key={n.id}>
                      <Portrait portraitKey={n.portraitKey} mood="calm" name={n.name} size="sm" />
                      <div>
                        <strong>{n.name}</strong>
                        <span>{n.title}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'library' && (
          <div className="studio-body">
            <div className="lib-toolbar">
              <span>保存在当前浏览器的自拟卷宗（最多 16 卷），建议定期导出备份或传阅好友。</span>
              <div className="lib-toolbar-btns">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleImportFile(e)}
                />
                <button type="button" className="btn-ghost sm" onClick={() => fileInputRef.current?.click()}>
                  导入卷宗文件
                </button>
              </div>
            </div>

            {importMsg && <div className="lib-msg">{importMsg}</div>}

            {customCases.length === 0 ? (
              <div className="lib-empty">
                <p>案头尚无自拟卷宗。</p>
                <button type="button" className="btn-primary sm" onClick={() => setTab('draft')}>
                  去起草第一卷公案
                </button>
              </div>
            ) : (
              <ul className="lib-list">
                {customCases.map((item) => {
                  const rec = caseRecords[item.id];
                  return (
                    <li key={item.id} className="lib-card">
                      <div className="lib-card-main">
                        <div className="lib-card-head">
                          <strong>《{item.caseDef.title}》</strong>
                          <span className="lib-era">{item.caseDef.eraLine}</span>
                          {rec && (
                            <b className="lib-grade-badge">
                              最高：{rec.bestShortGrade} · {rec.bestRulesCleared}/{rec.totalRules}
                            </b>
                          )}
                        </div>
                        <p className="lib-mission">{item.caseDef.mission}</p>
                        <div className="lib-meta">
                          <span>证人：{item.caseDef.npcs.map((n) => n.name).join('、')}</span>
                          <span>{formatDate(item.createdAt)}</span>
                        </div>
                      </div>
                      <div className="lib-card-actions">
                        <button
                          type="button"
                          className="btn-primary sm"
                          onClick={() => {
                            onClose();
                            onPlayCase(item.id);
                          }}
                        >
                          启卷
                        </button>
                        <button type="button" className="btn-ghost sm" onClick={() => handleDownloadJson(item)}>
                          导出
                        </button>
                        <button
                          type="button"
                          className="btn-ghost sm danger"
                          onClick={() => onDeleteCase(item.id)}
                        >
                          删除
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
