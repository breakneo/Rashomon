import React, { useEffect, useMemo, useState } from 'react';
import { CATALOG_BY_CATEGORY, PLAYABLE_CASES } from '../cases';
import { CASE_CATEGORIES, getDifficultyMeta, type ReverseUnlockStatus } from '../engine/progression';
import type { CaseCategory, CaseDefinition } from '../engine/types';
import type { StoredCustomCase } from '../services/customCaseStore';
import {
  computeCategoryNewCounts,
  isCaseNewUnplayed,
  type CasePlayRecord,
} from '../services/caseRecordsStore';
import type { DailyChallengeSpec, DailyCompletionRecord } from '../services/dailyChallenge';
import {
  getCheckpointProvenCount,
  type ActiveSessionCheckpoint,
  type ReverseSessionCheckpoint,
} from '../services/sessionCheckpointStore';
import { art } from './Portrait';
import { Emblem } from './Emblem';
import { WeatherOverlay } from './WeatherOverlay';
import {
  GITHUB_REPO_URL,
  GOLDEN_ACE_CASE_IDS,
  isGoldenAceCase,
  isNonCommercialCnHost,
} from '../utils/hostPolicy';

interface Props {
  selectedCase: CaseDefinition;
  customCases: StoredCustomCase[];
  caseRecords: Record<string, CasePlayRecord>;
  dailySpec: DailyChallengeSpec;
  dailyRevealed: boolean;
  dailyRecord?: DailyCompletionRecord;
  dailyStreak: number;
  reverseUnlock: ReverseUnlockStatus;
  caseCheckpoints?: Record<string, ActiveSessionCheckpoint>;
  latestCheckpointId?: string | null;
  reverseCheckpoint?: ReverseSessionCheckpoint | null;
  isNonCommercialCn?: boolean;
  onResumeCheckpoint?: (caseId?: string) => void;
  onRestartCase?: (caseId: string) => void;
  onDiscardCheckpoint?: (caseId?: string) => void;
  onResumeReverseCheckpoint?: () => void;
  onDiscardReverseCheckpoint?: () => void;
  onRevealDaily: () => void;
  onStartDaily: () => void;
  onSelectCase: (caseId: string) => void;
  onStart: (caseId?: string) => void;
  onStartReverse: (caseId?: string) => void;
  onHistory: (caseId?: string) => void;
  onOpenStudio: (initialTab?: 'draft' | 'library') => void;
  onOpenSettings: () => void;
}

function gradeTone(record: CasePlayRecord): 'top' | 'mid' | 'low' {
  if (record.bestShortGrade.startsWith('甲')) return 'top';
  if (record.bestShortGrade.startsWith('乙')) return 'mid';
  return 'low';
}

/** 首页：全幅暗金主视觉 + 紧凑卷首抬头 + 盲盒弹窗收纳 + 四大门类/案头自拟（仅新增未玩小红点） + 卡片内置史料 */
export const HomeCover: React.FC<Props> = ({
  selectedCase,
  customCases,
  caseRecords,
  dailySpec,
  dailyRevealed,
  dailyRecord,
  dailyStreak,
  reverseUnlock,
  caseCheckpoints = {},
  latestCheckpointId = null,
  reverseCheckpoint = null,
  isNonCommercialCn,
  onResumeCheckpoint,
  onRestartCase,
  onDiscardCheckpoint,
  onResumeReverseCheckpoint,
  onDiscardReverseCheckpoint,
  onRevealDaily,
  onStartDaily,
  onSelectCase,
  onStart,
  onStartReverse,
  onHistory,
  onOpenStudio,
  onOpenSettings,
}) => {
  const isCustomSelected = selectedCase.id.startsWith('custom-');
  const selectedCategory: CaseCategory = selectedCase.category ?? 'yiding';
  const [entryTab, setEntryTab] = useState<CaseCategory | 'custom'>(isCustomSelected ? 'custom' : selectedCategory);
  const [lockNotice, setLockNotice] = useState('');
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [resumeChoiceCp, setResumeChoiceCp] = useState<ActiveSessionCheckpoint | null>(null);

  useEffect(() => {
    setEntryTab(isCustomSelected ? 'custom' : selectedCategory);
    setLockNotice('');
  }, [isCustomSelected, selectedCategory, selectedCase.id]);

  useEffect(() => {
    if (!dailyModalOpen && !resumeChoiceCp) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (resumeChoiceCp) setResumeChoiceCp(null);
        else setDailyModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dailyModalOpen, resumeChoiceCp]);

  const resolveCaseDefById = (id: string): CaseDefinition | null => {
    const custom = customCases.find((item) => item.id === id);
    if (custom) return custom.caseDef;
    return PLAYABLE_CASES[id] ?? null;
  };

  const selectedCheckpoint = caseCheckpoints[selectedCase.id] ?? null;
  const featuredCheckpoint =
    selectedCheckpoint ?? (latestCheckpointId ? caseCheckpoints[latestCheckpointId] ?? null : null);
  const featuredProgress = featuredCheckpoint
    ? getCheckpointProvenCount(featuredCheckpoint, resolveCaseDefById(featuredCheckpoint.caseId))
    : null;
  const resumeChoiceProgress = resumeChoiceCp
    ? getCheckpointProvenCount(resumeChoiceCp, resolveCaseDefById(resumeChoiceCp.caseId))
    : null;

  const isCase1 = selectedCase.id === 'zhuying-fusheng';
  const coverKey = isCase1
    ? 'cover_desktop'
    : selectedCase.backdropKey || selectedCase.openingShots?.[0]?.artKey || 'cover_desktop';

  const activeCatCases = entryTab === 'custom' ? [] : CATALOG_BY_CATEGORY[entryTab] ?? [];
  const categoryNewCounts = useMemo(
    () => computeCategoryNewCounts(CATALOG_BY_CATEGORY, caseRecords, customCases),
    [caseRecords, customCases]
  );

  const handleSelectCategoryTab = (catId: CaseCategory) => {
    setEntryTab(catId);
    const list = CATALOG_BY_CATEGORY[catId] ?? [];
    if (list.length > 0 && !list.some((c) => c.id === selectedCase.id)) {
      onSelectCase(list[0].id);
    }
  };

  const dailyHasPending = !dailyRecord;
  const nonCommercialCn = useMemo(
    () => (isNonCommercialCn !== undefined ? isNonCommercialCn : isNonCommercialCnHost()),
    [isNonCommercialCn]
  );
  const goldenAceCases = useMemo(
    () =>
      GOLDEN_ACE_CASE_IDS.map((id) => PLAYABLE_CASES[id]).filter(
        (c): c is CaseDefinition => Boolean(c)
      ),
    []
  );

  return (
    <section className="home">
      <picture className="home-bg">
        {isCase1 && <source media="(max-width: 860px)" srcSet={art('cover_mobile')} />}
        <img src={art(coverKey)} alt="" draggable={false} />
      </picture>
      <div className="home-shade" />
      <WeatherOverlay key={selectedCase.id} theme={selectedCase.weatherTheme ?? 'snow'} />
      <div className="home-content">
        <div className="home-brand-row">
          <Emblem size={46} className="home-emblem" />
          <h1 className="home-title">羅生門</h1>
        </div>
        <p className="home-sub">
          一桩旧案，各执一词。<br />
          纸上未必是真相，落笔方成史载。
        </p>

        <div className="home-actions">
          {entryTab === 'custom' && !isCustomSelected ? (
            <button className="btn-primary btn-lg home-start-btn" onClick={() => onOpenStudio('draft')}>
              ＋ 新拟公案
            </button>
          ) : selectedCheckpoint && onResumeCheckpoint ? (
            <button
              className="btn-primary btn-lg home-start-btn is-resume"
              onClick={() => onResumeCheckpoint(selectedCase.id)}
            >
              继续审案 · {selectedCase.title}（余 {selectedCheckpoint.candles} 烛）
            </button>
          ) : (
            <button className="btn-primary btn-lg home-start-btn" onClick={() => onStart(selectedCase.id)}>
              启卷 · {selectedCase.title}
            </button>
          )}
          <div className="home-actions-sub">
            <button
              className={`btn-ghost reverse-entry-btn ${reverseUnlock.unlocked ? '' : 'locked'}`}
              onClick={() => {
                if (!reverseUnlock.unlocked) {
                  setLockNotice(reverseUnlock.reason || '尚未达到易位自辩开启条件');
                  return;
                }
                setLockNotice('');
                onStartReverse(selectedCase.id);
              }}
              title={
                reverseUnlock.unlocked
                  ? '易位入局：化身涉案之人当堂自辩，权衡同盟与背刺，设法金蝉脱壳'
                  : reverseUnlock.reason
              }
            >
              {reverseUnlock.unlocked ? '易位自辩' : '🔒 易位自辩'}
            </button>
            <button
              type="button"
              className={`btn-ghost daily-entry-btn ${dailyRecord ? 'done' : ''}`}
              onClick={() => setDailyModalOpen(true)}
              title="每日随机公案与专属勘破挑战"
            >
              <span>每日盲盒</span>
              {dailyRecord ? <em className="daily-entry-ok">✓</em> : dailyHasPending && <i className="btn-notify-dot" aria-hidden="true" />}
            </button>
            <button className="btn-ghost icon" onClick={onOpenSettings} aria-label="设置" title="设置">⚙</button>
          </div>
        </div>
        {lockNotice && (
          <div className="home-lock-notice" role="status">
            <span>{lockNotice}</span>
            <button type="button" onClick={() => setLockNotice('')}>知道了</button>
          </div>
        )}
        {featuredCheckpoint && featuredProgress && onResumeCheckpoint && (
          <div className="home-resume-bar" role="region" aria-label="续审旧案">
            <div className="home-resume-info">
              <span className="home-resume-tag">续审旧案</span>
              <strong>《{featuredCheckpoint.caseTitle}》</strong>
              <em>
                余烛 {featuredCheckpoint.candles}/{featuredCheckpoint.maxCandles} 支 · 已查实{' '}
                {featuredProgress.provenCount}/{featuredProgress.totalFacts} 疑点 · 第 {featuredCheckpoint.turn} 轮
                {featuredCheckpoint.phase === 'verdict' ? ' · 待落笔' : ''}
              </em>
            </div>
            <div className="home-resume-actions">
              <button
                type="button"
                className="btn-primary sm"
                onClick={() => onResumeCheckpoint(featuredCheckpoint.caseId)}
              >
                继续审案
              </button>
              {onRestartCase && (
                <button
                  type="button"
                  className="btn-ghost sm"
                  onClick={() => onRestartCase(featuredCheckpoint.caseId)}
                  title="放弃当前进度并重新开审本案"
                >
                  重开本案
                </button>
              )}
              {onDiscardCheckpoint && (
                <button
                  type="button"
                  className="btn-ghost sm"
                  onClick={() => onDiscardCheckpoint(featuredCheckpoint.caseId)}
                  title="清除暂存的未完卷宗进度"
                >
                  放弃
                </button>
              )}
            </div>
          </div>
        )}
        {reverseCheckpoint && onResumeReverseCheckpoint && (
          <div className="home-resume-bar reverse-resume" role="region" aria-label="续辩旧案">
            <div className="home-resume-info">
              <span className="home-resume-tag">易位续辩</span>
              <strong>
                《{reverseCheckpoint.caseTitle}》· {reverseCheckpoint.npcName}
              </strong>
              <em>
                第 {reverseCheckpoint.roundIndex + 1}/{reverseCheckpoint.totalRounds} 轮 · 怀疑{' '}
                {reverseCheckpoint.suspicion}
              </em>
            </div>
            <div className="home-resume-actions">
              <button type="button" className="btn-primary sm" onClick={onResumeReverseCheckpoint}>
                继续自辩
              </button>
              {onDiscardReverseCheckpoint && (
                <button type="button" className="btn-ghost sm" onClick={onDiscardReverseCheckpoint}>
                  放弃
                </button>
              )}
            </div>
          </div>
        )}

        <div className="home-shelf">
          <div className="home-entry-bar" role="tablist" aria-label="公案分类与自拟入口">
            {CASE_CATEGORIES.map((cat) => {
              const newCount = categoryNewCounts[cat.id] ?? 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={entryTab === cat.id}
                  className={`home-entry-tab ${entryTab === cat.id ? 'on' : ''}`}
                  title={cat.desc}
                  onClick={() => handleSelectCategoryTab(cat.id)}
                >
                  <strong>{cat.label}</strong>
                  {newCount > 0 && (
                    <sup className="tab-new-dot" aria-label={`有 ${newCount} 卷新增未玩`}>
                      {newCount}
                    </sup>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              role="tab"
              aria-selected={entryTab === 'custom'}
              className={`home-entry-tab custom-tab ${entryTab === 'custom' ? 'on' : ''}`}
              onClick={() => setEntryTab('custom')}
            >
              <strong>案头自拟</strong>
              {(categoryNewCounts.custom ?? 0) > 0 && (
                <sup className="tab-new-dot" aria-label={`有 ${categoryNewCounts.custom} 卷未勘自拟卷`}>
                  {categoryNewCounts.custom}
                </sup>
              )}
            </button>
            {entryTab === 'custom' && customCases.length > 0 && (
              <button
                type="button"
                className="home-entry-manage"
                onClick={() => onOpenStudio('library')}
              >
                管理 / 导出
              </button>
            )}
          </div>

          {entryTab !== 'custom' ? (
            <ul className="home-cases home-cases-grid">
              {activeCatCases.map((c) => {
                const active = c.id === selectedCase.id;
                const rec = caseRecords[c.id];
                const cp = caseCheckpoints[c.id];
                const isNew = !cp && isCaseNewUnplayed(c, caseRecords);
                const handleCardActivate = () => {
                  if (cp && active) {
                    setResumeChoiceCp(cp);
                    return;
                  }
                  onSelectCase(c.id);
                };
                return (
                  <li
                    key={c.id}
                    className={`playable ${active ? 'on' : ''} ${rec ? 'cleared' : ''} ${cp ? 'has-checkpoint' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    onClick={handleCardActivate}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleCardActivate();
                      }
                    }}
                  >
                    <div className="case-card-top">
                      <div className="case-card-labels">
                        {(() => {
                          const dm = getDifficultyMeta(c.difficultyTier);
                          return (
                            <i className={`case-tier-pill tier-${dm.tier}`} title={`${dm.title}：${dm.desc}`}>
                              {dm.title}
                            </i>
                          );
                        })()}
                        {cp && <em className="case-resume-pill">审理中·余 {cp.candles} 烛</em>}
                        {!nonCommercialCn && c.id === 'zhuying-fusheng' && !rec && !cp && (
                          <em className="case-starter-pill">首卷推荐</em>
                        )}
                        {!nonCommercialCn && isGoldenAceCase(c.id) && (
                          <em className="case-ace-pill" title="王牌高阶推荐">王牌</em>
                        )}
                        {isNew && <em className="case-new-pill">新</em>}
                      </div>
                      {rec && (
                        <b
                          className={`case-grade-seal tone-${gradeTone(rec)}`}
                          title={`最高评定：${rec.bestGrade}（疑窦勘破 ${rec.bestRulesCleared}/${rec.totalRules}）`}
                        >
                          {rec.bestShortGrade}
                          <em>{rec.bestRulesCleared}/{rec.totalRules}</em>
                        </b>
                      )}
                    </div>
                    <strong>{c.title}</strong>
                    <div className="case-card-foot">
                      <em>{c.eraTag}</em>
                      <div className="case-card-foot-btns">
                        {cp && onResumeCheckpoint && (
                          <button
                            type="button"
                            className="case-resume-btn"
                            title={`继续审理《${c.title}》（余 ${cp.candles} 烛）`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onResumeCheckpoint(c.id);
                            }}
                          >
                            续审
                          </button>
                        )}
                        <button
                          type="button"
                          className="case-history-btn"
                          title={`查看《${c.title}》史料与人物`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onHistory(c.id);
                          }}
                        >
                          史料
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="home-cases home-cases-grid">
              <li
                className="playable custom new-custom-card"
                role="button"
                tabIndex={0}
                onClick={() => onOpenStudio('draft')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenStudio('draft');
                  }
                }}
              >
                <div className="case-card-top">
                  <span>案头执笔</span>
                </div>
                <strong>＋ 新拟公案</strong>
                <em>任选朝代与奇案 · 约半分钟成卷</em>
              </li>
              {customCases.map((item) => {
                const active = item.id === selectedCase.id;
                const rec = caseRecords[item.id];
                const cp = caseCheckpoints[item.id];
                const handleCustomActivate = () => {
                  if (cp && active) {
                    setResumeChoiceCp(cp);
                    return;
                  }
                  onSelectCase(item.id);
                };
                return (
                  <li
                    key={item.id}
                    className={`playable custom ${active ? 'on' : ''} ${rec ? 'cleared' : ''} ${cp ? 'has-checkpoint' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    onClick={handleCustomActivate}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleCustomActivate();
                      }
                    }}
                  >
                    <div className="case-card-top">
                      <div className="case-card-labels">
                        <span>自拟卷宗</span>
                        {cp && <em className="case-resume-pill">审理中·余 {cp.candles} 烛</em>}
                        {!rec && !cp && <em className="case-new-pill">新</em>}
                      </div>
                      {rec && (
                        <b
                          className={`case-grade-seal tone-${gradeTone(rec)}`}
                          title={`最高评定：${rec.bestGrade}（疑窦勘破 ${rec.bestRulesCleared}/${rec.totalRules}）`}
                        >
                          {rec.bestShortGrade}
                          <em>{rec.bestRulesCleared}/{rec.totalRules}</em>
                        </b>
                      )}
                    </div>
                    <strong>{item.caseDef.title}</strong>
                    <div className="case-card-foot">
                      <em>{item.caseDef.eraLine}</em>
                      <div className="case-card-foot-btns">
                        {cp && onResumeCheckpoint && (
                          <button
                            type="button"
                            className="case-resume-btn"
                            title={`继续审理《${item.caseDef.title}》（余 ${cp.candles} 烛）`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onResumeCheckpoint(item.id);
                            }}
                          >
                            续审
                          </button>
                        )}
                        <button
                          type="button"
                          className="case-history-btn"
                          title={`查看《${item.caseDef.title}》卷宗背景`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onHistory(item.id);
                          }}
                        >
                          史料
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
              {customCases.length === 0 && (
                <li
                  className="playable custom import-custom-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenStudio('library')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenStudio('library');
                    }
                  }}
                >
                  <div className="case-card-top">
                    <span>传阅旧卷</span>
                  </div>
                  <strong>导入卷宗</strong>
                  <em>读取好友分享的公案文件</em>
                </li>
              )}
            </ul>
          )}
        </div>

        {!nonCommercialCn && (
          <aside className="home-oss-bar" aria-label="开源与王牌卷宗">
            <div className="home-oss-top">
              <span className="home-oss-badge">
                32 卷全满编配音 · 1,719 条原声 · AGPLv3 开源免费
              </span>
              <a
                className="home-oss-link"
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub 开源仓库 · Star 支持 ↗
              </a>
            </div>
            {goldenAceCases.length > 0 && (
              <div className="home-ace-row">
                <span className="home-ace-label">王牌高阶推荐</span>
                <div className="home-ace-pills">
                  {goldenAceCases.map((ace) => (
                    <button
                      key={ace.id}
                      type="button"
                      className={`home-ace-chip ${selectedCase.id === ace.id ? 'on' : ''}`}
                      onClick={() => onSelectCase(ace.id)}
                    >
                      《{ace.title}》
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {resumeChoiceCp && resumeChoiceProgress && onResumeCheckpoint && (
        <div
          className="modal"
          onClick={() => setResumeChoiceCp(null)}
          role="dialog"
          aria-modal="true"
          aria-label="续审旧案或重开本案"
        >
          <div className="modal-box confirm-modal-box" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3>《{resumeChoiceCp.caseTitle}》审理中</h3>
              <button type="button" className="btn-ghost sm" onClick={() => setResumeChoiceCp(null)}>
                关闭
              </button>
            </header>
            <p className="modal-intro">
              本卷尚余烛火 {resumeChoiceCp.candles}/{resumeChoiceCp.maxCandles} 支，已查实{' '}
              {resumeChoiceProgress.provenCount}/{resumeChoiceProgress.totalFacts} 项疑点（第 {resumeChoiceCp.turn}{' '}
              轮）。是否继续上回勘问？
            </p>
            <div className="confirm-modal-actions">
              {onRestartCase && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    const targetId = resumeChoiceCp.caseId;
                    setResumeChoiceCp(null);
                    onRestartCase(targetId);
                  }}
                >
                  重开本案
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const targetId = resumeChoiceCp.caseId;
                  setResumeChoiceCp(null);
                  onResumeCheckpoint(targetId);
                }}
              >
                继续审案
              </button>
            </div>
          </div>
        </div>
      )}

      {dailyModalOpen && (
        <div className="modal" onClick={() => setDailyModalOpen(false)} role="dialog" aria-modal="true" aria-label="每日盲盒">
          <div className="modal-box daily-modal-box" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3>每日盲盒 · {dailySpec.dateStr}</h3>
              <button type="button" className="btn-ghost sm" onClick={() => setDailyModalOpen(false)}>关闭</button>
            </header>
            <div className="daily-modal-meta">
              <span className="daily-tag">{dailySpec.poolTag}</span>
              {dailyStreak > 0 && <span className="daily-streak">连勘 {dailyStreak} 日</span>}
            </div>
            {dailyRecord ? (
              <div className="daily-modal-card done">
                <strong>今日已勘 · 《{dailySpec.caseTitle}》</strong>
                <p>
                  本次评定：{dailyRecord.shortGrade}（勘破 {dailyRecord.rulesCleared}/{dailyRecord.totalRules}）
                  {dailyRecord.bonusCleared ? ` · ✔ 已达成「${dailySpec.objective.title}」` : ` · 挑战「${dailySpec.objective.title}」`}
                </p>
              </div>
            ) : dailyRevealed ? (
              <div className="daily-modal-card open">
                <strong>今日密卷 · {dailySpec.orderLabel}《{dailySpec.caseTitle}》</strong>
                <p>附带挑战「{dailySpec.objective.title}」：{dailySpec.objective.desc}</p>
              </div>
            ) : (
              <div className="daily-modal-card sealed">
                <strong>今日随机公案 · 待启封</strong>
                <p>每日零点换卷，优先抽取尚未勘破或未达完美的卷宗，附带专属挑战与连勘记录。</p>
              </div>
            )}
            <div className="daily-modal-actions">
              {!dailyRevealed && !dailyRecord ? (
                <button type="button" className="btn-primary" onClick={onRevealDaily}>
                  拆封今日密卷
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setDailyModalOpen(false);
                    onStartDaily();
                  }}
                >
                  {dailyRecord ? '再勘今日卷' : '立即首勘'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
