import React, { useEffect, useState } from 'react';
import { CATALOG_BY_CATEGORY } from '../cases';
import { CASE_CATEGORIES, getDifficultyMeta, type ReverseUnlockStatus } from '../engine/progression';
import type { CaseCategory, CaseDefinition } from '../engine/types';
import type { StoredCustomCase } from '../services/customCaseStore';
import type { CasePlayRecord } from '../services/caseRecordsStore';
import type { DailyChallengeSpec, DailyCompletionRecord } from '../services/dailyChallenge';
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
  onRevealDaily: () => void;
  onStartDaily: () => void;
  onSelectCase: (caseId: string) => void;
  onStart: (caseId?: string) => void;
  onStartReverse: (caseId?: string) => void;
  onHistory: () => void;
  onOpenStudio: (initialTab?: 'draft' | 'library') => void;
  onOpenSettings: () => void;
}

function gradeTone(record: CasePlayRecord): 'top' | 'mid' | 'low' {
  if (record.bestShortGrade.startsWith('甲')) return 'top';
  if (record.bestShortGrade.startsWith('乙')) return 'mid';
  return 'low';
}

/** 首页：全幅暗金主视觉 + 「秘阁正卷 / 案头自拟」双入口 + 游玩状态与最高评级印章 + 一卷一天气特效 */
export const HomeCover: React.FC<Props> = ({
  selectedCase,
  customCases,
  caseRecords,
  dailySpec,
  dailyRevealed,
  dailyRecord,
  dailyStreak,
  reverseUnlock,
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

  useEffect(() => {
    setEntryTab(isCustomSelected ? 'custom' : selectedCategory);
    setLockNotice('');
  }, [isCustomSelected, selectedCategory, selectedCase.id]);

  const isCase1 = selectedCase.id === 'zhuying-fusheng';
  const coverKey = isCase1
    ? 'cover_desktop'
    : selectedCase.backdropKey || selectedCase.openingShots?.[0]?.artKey || 'cover_desktop';

  const customClearedCount = customCases.filter((c) => Boolean(caseRecords[c.id])).length;
  const activeCatMeta = entryTab === 'custom' ? null : CASE_CATEGORIES.find((c) => c.id === entryTab) ?? CASE_CATEGORIES[0];
  const activeCatCases = entryTab === 'custom' ? [] : CATALOG_BY_CATEGORY[entryTab] ?? [];

  const handleSelectCategoryTab = (catId: CaseCategory) => {
    setEntryTab(catId);
    const list = CATALOG_BY_CATEGORY[catId] ?? [];
    if (list.length > 0 && !list.some((c) => c.id === selectedCase.id)) {
      onSelectCase(list[0].id);
    }
  };

  return (
    <section className="home">
      <picture className="home-bg">
        {isCase1 && <source media="(max-width: 860px)" srcSet={art('cover_mobile')} />}
        <img src={art(coverKey)} alt="" draggable={false} />
      </picture>
      <div className="home-shade" />
      <WeatherOverlay key={selectedCase.id} theme={selectedCase.weatherTheme ?? 'snow'} />
      <div className="home-content">
        <Emblem size={52} className="home-emblem" />
        <h1 className="home-title">羅生門</h1>
        <p className="home-sub">
          一桩旧案，各执一词。<br />
          纸上未必是真相，落笔方成史载。
        </p>

        <div className="home-actions">
          <button className="btn-primary btn-lg home-start-btn" onClick={() => onStart(selectedCase.id)}>
            启卷 · {selectedCase.title}
          </button>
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
            <button className="btn-ghost" onClick={onHistory}>史料</button>
            <button className="btn-ghost icon" onClick={onOpenSettings} aria-label="设置" title="音频与模型设置">⚙</button>
          </div>
        </div>
        {lockNotice && (
          <div className="home-lock-notice" role="status">
            <span>{lockNotice}</span>
            <button type="button" onClick={() => setLockNotice('')}>知道了</button>
          </div>
        )}

        <div className={`home-daily-bar ${dailyRecord ? 'done' : dailyRevealed ? 'open' : 'sealed'}`}>
          <div className="daily-bar-left">
            <span className="daily-tag">每日盲盒 · {dailySpec.dateStr} · {dailySpec.poolTag}</span>
            {dailyRecord ? (
              <>
                <strong>今日已勘 · 《{dailySpec.caseTitle}》</strong>
                <em>
                  {dailyRecord.shortGrade}（{dailyRecord.rulesCleared}/{dailyRecord.totalRules}）
                  {dailyRecord.bonusCleared ? ` · ✔ ${dailySpec.objective.title}` : ` · 挑战「${dailySpec.objective.title}」`}
                </em>
              </>
            ) : dailyRevealed ? (
              <>
                <strong>今日密卷 · {dailySpec.orderLabel}《{dailySpec.caseTitle}》</strong>
                <em>附带挑战「{dailySpec.objective.title}」：{dailySpec.objective.desc}</em>
              </>
            ) : (
              <>
                <strong>今日随机公案 · 待启封</strong>
                <em>每日零点换卷，附带专属勘破挑战与连勘记录</em>
              </>
            )}
          </div>
          <div className="daily-bar-right">
            {dailyStreak > 0 && <span className="daily-streak">连勘 {dailyStreak} 日</span>}
            {!dailyRevealed && !dailyRecord ? (
              <button type="button" className="btn-ghost sm daily-btn" onClick={onRevealDaily}>
                拆封盲盒
              </button>
            ) : (
              <button type="button" className="btn-ghost sm daily-btn" onClick={onStartDaily}>
                {dailyRecord ? '再勘今日卷' : '立即首勘'}
              </button>
            )}
          </div>
        </div>

        <div className="home-shelf">
          <div className="home-entry-bar" role="tablist" aria-label="公案分类与自拟入口">
            {CASE_CATEGORIES.map((cat) => {
              const list = CATALOG_BY_CATEGORY[cat.id] ?? [];
              const cleared = list.filter((c) => Boolean(caseRecords[c.id])).length;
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
                  <span>
                    {list.length} 卷{cleared > 0 ? ` · 勘${cleared}` : ''}
                  </span>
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
              <span>
                {customCases.length > 0
                  ? `${customCases.length} 卷${customClearedCount > 0 ? ` · 勘${customClearedCount}` : ''}`
                  : '自创公案'}
              </span>
            </button>
          </div>
          <div className="home-cat-subrow">
            {activeCatMeta ? (
              <span className="home-cat-desc">{activeCatMeta.desc} · 按难度阶梯由浅入深排列</span>
            ) : (
              <>
                <span className="home-cat-desc">仅限创作游戏内尚未收录的古代奇案，可选你当前已达难度阶段</span>
                {customCases.length > 0 && (
                  <button
                    type="button"
                    className="home-entry-manage"
                    onClick={() => onOpenStudio('library')}
                  >
                    管理 / 导出
                  </button>
                )}
              </>
            )}
          </div>

          {entryTab !== 'custom' ? (
            <ul className="home-cases home-cases-grid">
              {activeCatCases.map((c) => {
                const active = c.id === selectedCase.id;
                const rec = caseRecords[c.id];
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
                        <span>{c.orderLabel}</span>
                        {(() => {
                          const dm = getDifficultyMeta(c.difficultyTier);
                          return (
                            <i className={`case-tier-pill tier-${dm.tier}`} title={`${dm.title}：${dm.desc}`}>
                              {dm.shortLabel}
                            </i>
                          );
                        })()}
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
                    <em>{c.eraTag}</em>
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
                      <span>自拟卷宗</span>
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
                    <em>{item.caseDef.eraLine}</em>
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
    </section>
  );
};
