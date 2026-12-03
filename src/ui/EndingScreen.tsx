import React, { useCallback, useEffect, useState } from 'react';
import type { GameState } from '../engine/types';
import { buildShareText } from '../engine/gameReducer';
import { voiceEngine } from '../audio/voiceEngine';
import { art } from './Portrait';

/** 结局：插画推镜 + 官印砸下 + 判词逐行（配旁白演绎，不念史料对照） + 逐条对照真相与史书 */
export const EndingScreen: React.FC<{
  state: GameState;
  dailyBadge?: { objectiveTitle: string; objectiveDesc: string; bonusCleared: boolean; streak: number } | null;
  onReplay: () => void;
  onHome: () => void;
  onHistory: () => void;
}> = ({ state, dailyBadge, onReplay, onHome, onHistory }) => {
  const e = state.ending!;
  const { facts } = state.caseDef;
  const [copied, setCopied] = useState(false);
  const [voiceSnap, setVoiceSnap] = useState(() => voiceEngine.getSnapshot());
  const share = buildShareText(state);
  const endingSpeechId = `ending-${state.caseDef.id}-${e.id}`;
  const endingCutKey = `${state.caseDef.id}:ending:${e.id}`;
  const hasEndingVoice = Boolean(voiceEngine.resolveStaticUrl({ npcId: 'narrator', text: e.body, cutsceneKey: endingCutKey }));
  const isSpeaking = voiceSnap.speakingId === endingSpeechId;

  const speakEnding = useCallback(() => {
    voiceEngine.unlock();
    void voiceEngine.speak({
      id: endingSpeechId,
      text: `${e.title}。${e.body}`,
      npcId: 'narrator',
      cutsceneKey: endingCutKey,
    });
  }, [endingSpeechId, endingCutKey, e.title, e.body]);

  useEffect(() => {
    const unsub = voiceEngine.subscribe(setVoiceSnap);
    speakEnding();
    return () => {
      unsub();
      voiceEngine.stop();
    };
  }, [speakEnding]);

  const copy = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(share);
        ok = true;
      }
    } catch {
      /* 受限环境降级到 textarea 复制 */
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = share;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        /* 剪贴板不可用时忽略 */
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="ending">
      <div className="ending-hero">
        <img src={art(e.artKey)} alt="" draggable={false} />
        <div className="ending-hero-shade" />
        <div className="ending-stamp">{e.stamp}</div>
        <div className="ending-headline">
          <span>{e.grade}</span>
          <h2>{e.title}</h2>
        </div>
      </div>

      <div className="ending-body">
        {dailyBadge && (
          <div className={`ending-daily-banner ${dailyBadge.bonusCleared ? 'bonus-ok' : ''}`}>
            <strong>今日盲盒首勘 · 已归档</strong>
            <span>连勘 {dailyBadge.streak} 日</span>
            <em>
              挑战「{dailyBadge.objectiveTitle}」：{dailyBadge.bonusCleared ? '✔ 已达成' : `未达成（${dailyBadge.objectiveDesc}）`}
            </em>
          </div>
        )}
        {voiceSnap.enabled && hasEndingVoice && (
          <div className="ending-voice-bar">
            <button
              type="button"
              className={`voice-btn sm ${isSpeaking ? 'on' : ''}`}
              onClick={() => (isSpeaking ? voiceEngine.stop() : speakEnding())}
            >
              <span className="voice-wave" aria-hidden="true"><i /><i /><i /></span>
              <span>{isSpeaking ? '旁白讲述中' : '重听结局旁白'}</span>
            </button>
          </div>
        )}
        <p className="reveal r1">{e.body}</p>
        <p className="reveal r2 ending-after">{e.aftermath}</p>

        <div className="reveal r3 compare">
          <div className="compare-head">
            <h3>你的卷宗 · 史料对照</h3>
            <div className="compare-stats">
              <strong>卷宗疑点 · 还原 {e.truthCount} / {facts.length}</strong>
              <span className="compare-coverage">疑窦勘破 {e.rulesCleared} / {e.totalRules}（{e.coveragePct}%）</span>
            </div>
          </div>
          {e.id === 'truth' && e.rulesCleared < e.totalRules && (
            <p className="compare-coverage-tip">
              {e.rulesCleared < 6
                ? `已推得全部核心真相，尚余 ${e.totalRules - e.rulesCleared} 处隐藏矛盾未勘破；补勘至 6 处以上可获「甲等 / 甲上」评定。`
                : `尚余 ${e.totalRules - e.rulesCleared} 处支线矛盾可再勘，全破 ${e.totalRules}/${e.totalRules} 可膺「甲上 · 纤毫毕现」。`}
            </p>
          )}
          <div className="compare-table">
            {facts.map((f) => {
              const pick = f.versions.find((v) => v.id === state.verdictChoices[f.id]);
              const truth = f.versions.find((v) => v.isTruth)!;
              const truthProven = state.unlockedVersionIds.includes(truth.id);
              const mineStatus = pick?.isTruth ? 'ok' : truthProven ? 'curved' : 'unproven';
              const mineNote = pick?.isTruth
                ? '✓ 已查实并直书'
                : truthProven
                  ? '· 你已查得实情，落笔时改采他辞'
                  : '· 尚未查明，留待再勘';
              return (
                <div key={f.id} className="compare-row">
                  <div className="cr-q">{f.question}</div>
                  <div className={`cr-mine ${mineStatus}`}>
                    <span>你写下</span>
                    {pick ? pick.text : '存疑'}
                    <i>{mineNote}</i>
                  </div>
                  <ul className="cr-books">
                    {f.history.map((h) => {
                      const rel = h.versionId === null ? 'none' : pick && h.versionId === pick.id ? 'same' : 'diff';
                      return (
                        <li key={h.book} className={`rel-${rel}`}>
                          <b>{h.book}</b>
                          <span>{rel === 'same' ? '相同' : rel === 'diff' ? '不同' : '未载'}</span>
                          <em>{h.note}</em>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        <div className="reveal r4 ending-actions">
          <div className="share-box">
            <div className="share-head">防剧透分享卡 · 可直接发群聊 / 朋友圈</div>
            <pre className="share">{share}</pre>
          </div>
          <div className="ending-btns">
            <button className="btn-primary" onClick={copy}>{copied ? '已复制，可传阅' : '分享此卷'}</button>
            <button className="btn-ghost" onClick={onReplay}>再勘一局</button>
            <button className="btn-ghost" onClick={onHistory}>史料原文</button>
            <button className="btn-ghost" onClick={onHome}>返回首页</button>
          </div>
        </div>
      </div>
    </section>
  );
};
