import React, { useEffect, useMemo, useState } from 'react';
import { CATALOG_BY_CATEGORY } from '../cases';
import { CASE_CATEGORIES, getDifficultyMeta, type ReverseUnlockStatus } from '../engine/progression';
import type { CaseCategory, CaseDefinition } from '../engine/types';
import type { StoredCustomCase } from '../services/customCaseStore';
import {
  computeCategoryNewCounts,
  isCaseNewUnplayed,
  type CasePlayRecord,
} from '../services/caseRecordsStore';
import type { DailyChallengeSpec, DailyCompletionRecord } from '../services/dailyChallenge';
import type { ActiveSessionCheckpoint } from '../services/sessionCheckpointStore';
import { art } from './Portrait';
import { Emblem } from './Emblem';
import { WeatherOverlay } from './WeatherOverlay';

interface Props {
  selectedCase: CaseDefinition;
  customCases: StoredCustomCase[];
  caseRecords: Record<string, CasePlayRecord>;
  dailySpec: DailyChallengeSpec;
  dailyRevealed: boolean;
  dailyRecord?: DailyCompletionRecord;
  dailyStreak: number;
  reverseUnlock: ReverseUnlockStatus;
  savedCheckpoint?: ActiveSessionCheckpoint | null;
  onResumeCheckpoint?: () => void;
  onDiscardCheckpoint?: () => void;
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
  savedCheckpoint,
  onResumeCheckpoint,
  onDiscardCheckpoint,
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

  useEffect(() => {
    setEntryTab(isCustomSelected ? 'custom' : selectedCategory);
    setLockNotice('');
  }, [isCustomSelected, selectedCategory, selectedCase.id]);

  useEffect(() => {
    if (!dailyModalOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setDailyModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dailyModalOpen]);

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
        {savedCheckpoint && onResumeCheckpoint && (
          <div className="home-resume-bar" role="region" aria-label="继续未完卷宗">
            <div className="home-resume-info">
              <span className="home-resume-tag">继续未完卷宗</span>
              <strong>《{savedCheckpoint.caseTitle}》</strong>
              <em>
                余烛 {savedCheckpoint.candles}/{savedCheckpoint.maxCandles} 支 · 已勘 {savedCheckpoint.turn} 轮
              </em>
            </div>
            <div className="home-resume-actions">
              <button type="button" className="btn-primary sm" onClick={onResumeCheckpoint}>
                继续勘问
              </button>
              {onDiscardCheckpoint && (
                <button
                  type="button"
                  className="btn-ghost sm"
                  onClick={onDiscardCheckpoint}
                  title="清除暂存的未完卷宗进度"
                >
                  清除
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
                const isNew = isCaseNewUnplayed(c, caseRecords);
                return (
                  <li
                    key={c.id}
                    className={`playable ${active ? 'on' : ''} ${rec ? 'cleared' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    onClick={() => onSelectCase(c.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectCase(c.id);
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
                return (
                  <li
                    key={item.id}
                    className={`playable custom ${active ? 'on' : ''} ${rec ? 'cleared' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    onClick={() => onSelectCase(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectCase(item.id);
                      }
                    }}
                  >
                    <div className="case-card-top">
                      <div className="case-card-labels">
                        <span>自拟卷宗</span>
                        {!rec && <em className="case-new-pill">新</em>}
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
      </div>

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
