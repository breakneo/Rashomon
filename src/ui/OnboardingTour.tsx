import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getRulesForTier } from '../engine/gameReducer';
import { canApplyStarterDemo } from '../engine/progression';
import type { CaseDefinition } from '../engine/types';

export interface OnboardingTourProps {
  open: boolean;
  caseDef: CaseDefinition;
  allowStarterDemo?: boolean;
  onClose: (applyStarterDemo: boolean) => void;
  onSelectMobileTab: (tabId: string) => void;
}

interface TourStep {
  id: string;
  selector: string;
  mobileSelector?: string;
  mobileTab?: string;
  preferAbove?: boolean;
  title: string;
  body: string;
  mobileBody?: string;
}

function getEffectiveRect(el: HTMLElement): DOMRect | null {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return null;
  if (style.display === 'contents') {
    const rects = [...el.children]
      .map((c) => (c as HTMLElement).getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    if (rects.length === 0) return null;
    const left = Math.min(...rects.map((r) => r.left));
    const top = Math.min(...rects.map((r) => r.top));
    const right = Math.max(...rects.map((r) => r.right));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    return new DOMRect(left, top, right - left, bottom - top);
  }
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

function buildSteps(caseDef: CaseDefinition, allowStarterDemo: boolean): TourStep[] {
  const tierRules = getRulesForTier(caseDef.difficultyTier);
  const firstNpcId = caseDef.npcs[0]?.id ?? 'jia';
  const npcNames = caseDef.npcs.map((n) => n.name).join('、');
  const firstSlot = caseDef.timeSlots[0]?.label ?? '戌时三刻';
  const lastSlot = caseDef.timeSlots[caseDef.timeSlots.length - 1]?.label ?? '子时初刻';
  const candlePenaltyText = '每次当面对质消耗 1 支烛火，纵使一时问偏亦不额外增耗。烛尽便须落笔成卷。';
  return [
    {
      id: 'candles',
      selector: '[data-tour="candles"]',
      title: '一 · 一夜十支烛火',
      body: `你只有这一夜的时间。${candlePenaltyText}`,
    },
    {
      id: 'npc',
      selector: '[data-tour="npc-status"]',
      mobileSelector: '[data-tour="mobile-tabs"]',
      mobileTab: firstNpcId,
      title: '二 · 三方证人与破绽 / 口风',
      body: `${npcNames}各有盘算。「破绽」满 ${tierRules.confessAt} 会失守招供；「口风」满 ${tierRules.lockAt} 会闭口不言，若被同伙当面指认则会骤松 30，跌至 ${tierRules.secretUnlockAt} 以下便会交出藏着的关键隐秘。`,
      mobileBody: `点此切换查看三位证人与物证。「破绽」满 ${tierRules.confessAt} 会失守招供；「口风」满 ${tierRules.lockAt} 会闭口不言，若被同伙当面指认则会骤松 30，跌至 ${tierRules.secretUnlockAt} 以下便会交出藏着的关键隐秘。`,
    },
    {
      id: 'slips',
      selector: '[data-tour="slips-row"]',
      mobileTab: firstNpcId,
      title: '三 · 时辰证词卡',
      body: `横向铺开${firstSlot}到${lastSlot}的口供。点一下即选入对质栏；一旦漏洞被戳穿，旧话会被红线划去并当场改口。`,
    },
    {
      id: 'reader',
      selector: '[data-tour="reader"]',
      mobileTab: firstNpcId,
      title: '四 · 完整原话与称谓释义',
      body: '此处展示当前所选之证的完整原话、地点与在场人物；带金色虚线的古代称谓点一下即可查看注释。',
    },
    {
      id: 'evidence',
      selector: '[data-tour="evidence"]',
      mobileTab: 'evidence',
      title: '五 · 案头物证',
      body: '这三件现场物证不会说谎，专破一面之词。挑出一条口供与对不上的物证或另一条证词，便是撬开真相的钥匙。',
    },
    {
      id: 'notes',
      selector: '[data-tour="notes"]',
      mobileSelector: '[data-tour="notes-toggle"]',
      mobileTab: firstNpcId,
      preferAbove: true,
      title: '六 · 勘录笔记',
      body: `所有问出的新说法与实锤都会记入笔记，追踪本卷 ${caseDef.facts.length} 个核心疑点。稍后「落笔」定案时，只能从已查明的说法里选写，或记为存疑。`,
    },
    {
      id: 'dock',
      selector: '[data-tour="dock"]',
      mobileTab: firstNpcId,
      preferAbove: true,
      title: '七 · 底部对质坞',
      body: allowStarterDemo
        ? '选满两张矛盾卡后点「对质」交锋，点「落笔」即可起草定案史文。若不知从何问起，点下方按钮直接替你摆好第一对破绽。'
        : '选满两张矛盾卡后点「对质」交锋，点「落笔」即可起草定案史文。细读各时辰证词与物证，亲自揪出本卷破绽。',
    },
  ];
}

interface SpotRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 交互式聚光灯新手引导：按视口自动切换桌面与手机目标、滚动追焦、气泡永不超出屏幕 */
export const OnboardingTour: React.FC<OnboardingTourProps> = ({ open, caseDef, allowStarterDemo, onClose, onSelectMobileTab }) => {
  const starterDemoEnabled = allowStarterDemo ?? canApplyStarterDemo(caseDef.id);
  const steps = useMemo(() => buildSteps(caseDef, starterDemoEnabled), [caseDef, starterDemoEnabled]);
  const firstNpcId = caseDef.npcs[0]?.id ?? 'jia';
  const [stepIdx, setStepIdx] = useState(0);
  const [spot, setSpot] = useState<SpotRect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number; width: number }>({ top: 80, left: 16, width: 340 });
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  const step = steps[stepIdx] ?? steps[0];

  // 移动端分签联动
  useEffect(() => {
    if (!open) return;
    if (typeof window !== 'undefined' && window.innerWidth <= 860 && step.mobileTab) {
      onSelectMobileTab(step.mobileTab);
    }
  }, [open, step, onSelectMobileTab]);

  // 测量并滚动定位高亮框（含双帧 rAF + ResizeObserver，确保视口缩放、移动端折行及 sticky 顶栏重排后紧贴对齐）
  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return;
    let alive = true;
    let scrollTimeout: number | null = null;
    let settleTimeout: number | null = null;
    let raf1 = 0;
    let raf2 = 0;

    const getTarget = (): HTMLElement | null => {
      const mobile = window.innerWidth <= 860;
      const sel = mobile && step.mobileSelector ? step.mobileSelector : step.selector;
      return document.querySelector(sel) as HTMLElement | null;
    };

    const measure = () => {
      if (!alive) return;
      const vw = window.visualViewport?.width ? Math.round(window.visualViewport.width) : window.innerWidth;
      const vh = window.visualViewport?.height ? Math.round(window.visualViewport.height) : window.innerHeight;
      const el = getTarget();
      const cardW = Math.min(360, vw - 24);
      const cardH = cardRef.current?.offsetHeight || 235;

      const r = el ? getEffectiveRect(el) : null;
      if (!r) {
        setSpot(null);
        setCardPos({
          top: Math.max(12, Math.round((vh - cardH) / 2)),
          left: Math.round((vw - cardW) / 2),
          width: cardW,
        });
        return;
      }

      const pad = 6;
      const sLeft = Math.max(4, r.left - pad);
      const sTop = Math.max(4, r.top - pad);
      const sRight = Math.min(vw - 4, r.right + pad);
      const sBottom = Math.min(vh - 4, r.bottom + pad);
      const rect: SpotRect = {
        left: Math.round(sLeft),
        top: Math.round(sTop),
        width: Math.max(24, Math.round(sRight - sLeft)),
        height: Math.max(24, Math.round(sBottom - sTop)),
      };
      setSpot(rect);

      const spaceAbove = rect.top - 12;
      const spaceBelow = vh - (rect.top + rect.height) - 12;
      let top: number;
      if (step.preferAbove && spaceAbove >= Math.min(cardH, 165)) {
        top = rect.top - cardH - 12;
      } else if (!step.preferAbove && spaceBelow >= Math.min(cardH, 185)) {
        top = rect.top + rect.height + 12;
      } else if (spaceAbove > spaceBelow && spaceAbove >= Math.min(cardH, 165)) {
        top = rect.top - cardH - 12;
      } else if (spaceBelow >= Math.min(cardH, 165)) {
        top = rect.top + rect.height + 12;
      } else {
        // 极端矮屏（如横屏折叠屏）：居中安全区悬浮，避免遮断按钮
        top = Math.round((vh - cardH) / 2);
      }
      top = Math.max(12, Math.min(top, vh - cardH - 12));

      const centerLeft = rect.left + rect.width / 2 - cardW / 2;
      const left = Math.max(12, Math.min(Math.round(centerLeft), vw - cardW - 12));
      setCardPos({ top: Math.round(top), left, width: cardW });
    };

    const scheduleSettleMeasure = () => {
      measure();
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      raf1 = requestAnimationFrame(() => {
        measure();
        raf2 = requestAnimationFrame(measure);
      });
      if (settleTimeout !== null) clearTimeout(settleTimeout);
      settleTimeout = window.setTimeout(measure, 140);
    };

    const initLocate = () => {
      const el = getTarget();
      const r = el ? getEffectiveRect(el) : null;
      if (el && r) {
        const isPinnedElement =
          step.id === 'candles' || step.id === 'dock' || step.mobileSelector === '[data-tour="notes-toggle"]';
        const stickyHeader = document.querySelector('header.topbar-sticky') as HTMLElement | null;
        const topGuard = stickyHeader ? Math.ceil(stickyHeader.getBoundingClientRect().height) + 12 : 56;
        if (!isPinnedElement && (r.top < topGuard || r.bottom > window.innerHeight - 96)) {
          const scrollTarget = window.getComputedStyle(el).display === 'contents' ? (el.firstElementChild as HTMLElement | null) : el;
          scrollTarget?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          scrollTimeout = window.setTimeout(scheduleSettleMeasure, 280);
        }
      }
      scheduleSettleMeasure();
    };

    initLocate();
    const t1 = window.setTimeout(initLocate, 90);
    const t2 = window.setTimeout(measure, 260);
    window.addEventListener('resize', scheduleSettleMeasure);
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    window.visualViewport?.addEventListener('resize', scheduleSettleMeasure);
    window.visualViewport?.addEventListener('scroll', measure);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleSettleMeasure);
      const el = getTarget();
      const stickyHeader = document.querySelector('header.topbar-sticky') as HTMLElement | null;
      if (el) ro.observe(el);
      if (stickyHeader && stickyHeader !== el) ro.observe(stickyHeader);
      if (document.body) ro.observe(document.body);
    }

    return () => {
      alive = false;
      clearTimeout(t1);
      clearTimeout(t2);
      if (scrollTimeout !== null) clearTimeout(scrollTimeout);
      if (settleTimeout !== null) clearTimeout(settleTimeout);
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      ro?.disconnect();
      window.removeEventListener('resize', scheduleSettleMeasure);
      window.removeEventListener('scroll', measure, true);
      window.visualViewport?.removeEventListener('resize', scheduleSettleMeasure);
      window.visualViewport?.removeEventListener('scroll', measure);
    };
  }, [open, step, stepIdx]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSelectMobileTab(firstNpcId);
        onClose(false);
      } else if (e.key === 'ArrowRight') {
        setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, firstNpcId, steps.length, onClose, onSelectMobileTab]);

  if (!open || typeof document === 'undefined') return null;

  const isFirst = stepIdx === 0;
  const isLast = stepIdx === steps.length - 1;

  const finish = (applyStarter: boolean) => {
    onSelectMobileTab(firstNpcId);
    onClose(applyStarter);
  };

  return createPortal(
    <div className="tour-root" role="dialog" aria-modal="true" aria-label="新手引导">
      {!spot && <div className="tour-dim" />}
      {spot && (
        <div
          className="tour-spot"
          style={{
            left: `${spot.left}px`,
            top: `${spot.top}px`,
            width: `${spot.width}px`,
            height: `${spot.height}px`,
          }}
        />
      )}
      <div
        ref={cardRef}
        className="tour-card"
        style={{ top: `${cardPos.top}px`, left: `${cardPos.left}px`, width: `${cardPos.width}px` }}
      >
        <div className="tour-head">
          <span className="tour-progress">
            勘问指南 {stepIdx + 1} / {steps.length}
          </span>
          <button type="button" className="tour-skip" onClick={() => finish(false)}>
            跳过引导
          </button>
        </div>
        <h4>{step.title}</h4>
        <p>{typeof window !== 'undefined' && window.innerWidth <= 860 && step.mobileBody ? step.mobileBody : step.body}</p>
        <div className="tour-dots" aria-hidden="true">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              className={idx === stepIdx ? 'on' : idx < stepIdx ? 'done' : ''}
              onClick={() => setStepIdx(idx)}
              tabIndex={-1}
            />
          ))}
        </div>
        <div className="tour-actions">
          {!isFirst && (
            <button type="button" className="btn-ghost sm" onClick={() => setStepIdx((i) => Math.max(0, i - 1))}>
              上一步
            </button>
          )}
          {!isLast ? (
            <button type="button" className="btn-primary sm" onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}>
              下一步
            </button>
          ) : starterDemoEnabled ? (
            <>
              <button type="button" className="btn-ghost sm" onClick={() => finish(false)}>
                自己摸索
              </button>
              <button type="button" className="btn-primary sm" onClick={() => finish(true)}>
                选好第一组试玩
              </button>
            </>
          ) : (
            <button type="button" className="btn-primary sm" onClick={() => finish(false)}>
              我知道了
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
