import React, { useCallback, useEffect, useState } from 'react';
import type { CaseDefinition } from '../engine/types';
import {
  TACTIC_META,
  applyReverseTurn,
  createReverseState,
  evaluateReverseTurnLocal,
  getReverseMood,
  type ReverseGameState,
  type ReverseTactic,
} from '../engine/reverseMode';
import type { UserLlmProvider } from '../services/aiClient';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine, type VoiceRole } from '../audio/voiceEngine';
import { Portrait } from './Portrait';

interface Props {
  caseDef: CaseDefinition;
  userApiKey: string;
  userProvider: UserLlmProvider;
  userModel: string;
  onExit: () => void;
  onSwitchStandard: () => void;
}

/**
 * 创新玩法①：「执词乱史 · 逆向扮演任意 NPC 搅局 AI 主审官」
 * 零增音设计：AI 主审官拍出卷宗原有证词/物证时自动复用 50 条预录原声，AI 即兴评断走古风文字+惊堂木/插嘴音效。
 */
export const ReverseArena: React.FC<Props> = ({
  caseDef,
  userApiKey,
  userProvider,
  userModel,
  onExit,
  onSwitchStandard,
}) => {
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(null);
  const [rev, setRev] = useState<ReverseGameState | null>(null);
  const [tactic, setTactic] = useState<ReverseTactic>('excuse');
  const [targetNpcId, setTargetNpcId] = useState<string>('');
  const [defense, setDefense] = useState('');
  const [busy, setBusy] = useState(false);
  const [voiceSnap, setVoiceSnap] = useState(() => voiceEngine.getSnapshot());

  useEffect(() => voiceEngine.subscribe(setVoiceSnap), []);

  useEffect(() => {
    soundEngine.playCue('play', caseDef.bgmTheme);
    return () => {
      voiceEngine.stop();
    };
  }, [caseDef.bgmTheme]);

  const currentChallenge = rev && !rev.ending ? rev.challenges[rev.roundIndex] : null;

  const speakEvidence = useCallback(() => {
    if (!currentChallenge) return;
    const url = voiceEngine.resolveStaticUrl({
      npcId: currentChallenge.evidenceVoiceRole as VoiceRole,
      text: currentChallenge.evidenceVoiceText,
    });
    if (!url) return;
    void voiceEngine.speak({
      id: `rev-ev-${caseDef.id}-${currentChallenge.round}`,
      text: currentChallenge.evidenceVoiceText,
      npcId: currentChallenge.evidenceVoiceRole as VoiceRole,
    });
  }, [caseDef.id, currentChallenge]);

  // 每轮 AI 主审官亮出呈堂铁证时，自动复播该证词/物证已有预录原声（零新增配音）
  useEffect(() => {
    if (!currentChallenge) return;
    speakEvidence();
  }, [currentChallenge, speakEvidence]);

  const startAsNpc = (npcId: string) => {
    voiceEngine.unlock();
    soundEngine.playClash(false);
    const next = createReverseState(caseDef, npcId);
    const firstOther = caseDef.npcs.find((n) => n.id !== npcId)?.id ?? '';
    setSelectedNpcId(npcId);
    setTargetNpcId(firstOther);
    setRev(next);
    setTactic('excuse');
    setDefense('');
  };

  const submitDefense = async () => {
    if (!rev || !currentChallenge || busy || rev.ending) return;
    const text = defense.trim();
    if (!text) return;

    voiceEngine.unlock();
    voiceEngine.stop();
    setBusy(true);

    const others = caseDef.npcs.filter((n) => n.id !== rev.npc.id);
    const targetNpc = others.find((n) => n.id === targetNpcId) ?? others[0];
    let turnResult = null;

    try {
      const resp = await fetch('/api/reverse-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseTitle: caseDef.title,
          eraSetting: caseDef.eraSetting || caseDef.eraLine,
          interrogatorRole: caseDef.interrogatorRole || caseDef.playerRole,
          playerNpcName: rev.npc.name,
          playerNpcTitle: rev.npc.title,
          playerNpcSecret: rev.npc.secretMotive,
          otherNpcNames: others.map((n) => n.name),
          round: currentChallenge.round,
          maxRounds: rev.challenges.length,
          suspicion: rev.suspicion,
          poise: rev.poise,
          challengePairSummary: `你的证词「${currentChallenge.mySlipSummary}」 vs ${currentChallenge.evidenceLabel}（${currentChallenge.evidenceText.slice(0, 80)}）`,
          challengePrompt: currentChallenge.interrogatorPrompt,
          tactic,
          tacticLabel: TACTIC_META[tactic].label,
          targetNpcName: tactic === 'frame' ? targetNpc?.name : undefined,
          playerDefense: text,
          historySummary: rev.history.map((h) => `第${h.round}轮[${h.tacticLabel}]:${h.verdictTag}`).join('；'),
          userApiKey,
          userProvider,
          userModel,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.ok) {
          turnResult = {
            verdictTag: data.verdictTag,
            coherence: data.coherence,
            suspicionDelta: data.suspicionDelta,
            poiseDelta: data.poiseDelta,
            interrogatorReply: data.interrogatorReply,
            accompliceNote: data.accompliceNote,
            engineSource: 'modelscope-api' as const,
            modelName: data.modelName,
          };
        }
      }
    } catch {
      // 无网络或超时无缝切回本地规则裁判
    }

    if (!turnResult) {
      turnResult = evaluateReverseTurnLocal(rev, tactic, text, targetNpc?.id);
    }

    const next = applyReverseTurn(rev, {
      tactic,
      playerDefense: text,
      targetNpcId: targetNpc?.id,
      result: turnResult,
    });

    const caught = turnResult.verdictTag === '露出马脚' || turnResult.verdictTag === '自相矛盾';
    soundEngine.playClash(caught);
    if (turnResult.accompliceNote) {
      setTimeout(() => soundEngine.playInterject(tactic === 'frame' ? 'angry' : caught ? 'panic' : 'scoff'), 260);
    }
    if (next.ending) {
      setTimeout(() => soundEngine.playStamp(), 420);
    }

    setRev(next);
    setDefense('');
    setBusy(false);
  };

  // 选角入局界面
  if (!rev) {
    return (
      <section className="reverse-shell">
        <div className="reverse-head">
          <div>
            <span className="reverse-kicker">执词乱史 · 逆向扮演模式</span>
            <h2>选择你要扮演的证人 · 搅局 AI 主审官</h2>
            <p className="reverse-sub">
              在《{caseDef.title}》的公堂上反客为主：面对 AI 主审官连拍 4 轮铁证，靠硬顶、圆谎或祸水东引撑过五更，亲手改写史书！
            </p>
          </div>
          <div className="reverse-head-btns">
            <button type="button" className="btn-ghost sm" onClick={onSwitchStandard}>切回史官正统模式</button>
            <button type="button" className="btn-ghost sm" onClick={onExit}>返回首页</button>
          </div>
        </div>

        <div className="reverse-pick-grid">
          {caseDef.npcs.map((n) => (
            <div key={n.id} className="reverse-pick-card">
              <Portrait portraitKey={n.portraitKey} mood="calm" name={n.name} size="md" />
              <div className="reverse-pick-info">
                <strong>{n.name}</strong>
                <span>{n.title}</span>
                <p>{n.shortDesc}</p>
                <div className="reverse-secret-box">
                  <b>你要守住的底细</b>
                  <em>{n.secretMotive}</em>
                </div>
              </div>
              <button type="button" className="btn-primary" onClick={() => startAsNpc(n.id)}>
                化身 {n.name} · 入座受审
              </button>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const others = caseDef.npcs.filter((n) => n.id !== rev.npc.id);
  const myMood = getReverseMood(rev.suspicion, rev.poise);
  const lastTurn = rev.history.at(-1);
  const hasEvidenceVoice = Boolean(
    currentChallenge &&
      voiceEngine.resolveStaticUrl({
        npcId: currentChallenge.evidenceVoiceRole as VoiceRole,
        text: currentChallenge.evidenceVoiceText,
      })
  );

  // 逆向结局界面
  if (rev.ending) {
    return (
      <section className="reverse-shell reverse-ended">
        <div className="reverse-end-card">
          <div className="reverse-end-stamp">{rev.ending.stamp}</div>
          <span className="reverse-kicker">{rev.ending.grade} · 扮演 {rev.npc.name}</span>
          <h2>{rev.ending.title}</h2>
          <p className="reverse-end-body">{rev.ending.body}</p>
          <div className="reverse-end-stats">
            <span>终局主审怀疑度 <b>{rev.suspicion}/100</b></span>
            <span>终局神色镇定 <b>{rev.poise}/100</b></span>
            <span>历经回合 <b>{rev.history.length} 轮</b></span>
          </div>
          <div className="reverse-log">
            <h4>公堂交锋录</h4>
            {rev.history.map((h) => (
              <div key={h.round} className="reverse-log-item">
                <div className="rli-head">
                  <b>第 {h.round} 轮 · {h.watchLabel} · {h.tacticLabel}</b>
                  <em className={`verdict-pill tag-${h.verdictTag}`}>{h.verdictTag}（自圆其说 {h.coherence}）</em>
                </div>
                <p className="rli-mine">你辩称：「{h.playerDefense}」</p>
                <p className="rli-judge">{h.interrogatorReply}</p>
              </div>
            ))}
          </div>
          <div className="reverse-end-actions">
            <button type="button" className="btn-primary" onClick={() => setRev(null)}>换个角色再搅局</button>
            <button type="button" className="btn-ghost" onClick={() => selectedNpcId && startAsNpc(selectedNpcId)}>用{rev.npc.name}再战一局</button>
            <button type="button" className="btn-ghost" onClick={onSwitchStandard}>切回史官勘问</button>
            <button type="button" className="btn-ghost" onClick={onExit}>返回首页</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="reverse-shell">
      <div className="reverse-topbar">
        <div className="reverse-status-left">
          <span className="reverse-kicker">执词乱史 · 《{caseDef.title}》</span>
          <strong>第 {currentChallenge!.round} / {rev.challenges.length} 轮 · {currentChallenge!.watchLabel}</strong>
        </div>
        <div className="reverse-meters">
          <div className={`rev-meter ${rev.suspicion >= 75 ? 'danger' : ''}`}>
            <span>主审怀疑度</span>
            <div className="bar crack"><i style={{ width: `${rev.suspicion}%` }} /></div>
            <em>{rev.suspicion}/100</em>
          </div>
          <div className="rev-meter">
            <span>神色镇定</span>
            <div className="bar guard"><i style={{ width: `${rev.poise}%` }} /></div>
            <em>{rev.poise}</em>
          </div>
        </div>
        <button type="button" className="btn-ghost sm" onClick={onExit}>离席</button>
      </div>

      {lastTurn && (
        <div className="reverse-prev-verdict">
          <div className="rpv-head">
            <em className={`verdict-pill tag-${lastTurn.verdictTag}`}>上轮裁决 · {lastTurn.verdictTag}</em>
            <span>
              怀疑 {lastTurn.suspicionDelta >= 0 ? `+${lastTurn.suspicionDelta}` : lastTurn.suspicionDelta} · 镇定{' '}
              {lastTurn.poiseDelta >= 0 ? `+${lastTurn.poiseDelta}` : lastTurn.poiseDelta}
            </span>
          </div>
          <p>{lastTurn.interrogatorReply}</p>
          {lastTurn.accompliceNote && lastTurn.accompliceNpcName && (
            <div className="rpv-accomplice">
              <b>{lastTurn.accompliceNpcName} 旁听插嘴：</b>「{lastTurn.accompliceNote}」
            </div>
          )}
        </div>
      )}

      <div className="reverse-arena-grid">
        {/* 左：AI 主审官呈堂发难 */}
        <div className="reverse-judge-card">
          <div className="rjc-head">
            <span className="rjc-badge">AI 主审官 · {caseDef.interrogatorRole || caseDef.playerRole}</span>
            {voiceSnap.enabled && hasEvidenceVoice && (
              <button type="button" className="voice-btn sm" onClick={speakEvidence}>
                <span className="voice-wave" aria-hidden="true"><i /><i /><i /></span>
                <span>重听呈证原声</span>
              </button>
            )}
          </div>
          <p className="rjc-question">{currentChallenge!.interrogatorPrompt}</p>
          <div className="rjc-evidence">
            <b>{currentChallenge!.evidenceLabel}</b>
            <p>{currentChallenge!.evidenceText}</p>
          </div>
          <div className="rjc-my-old">
            <b>你此前的原话（{currentChallenge!.mySlipTimeLabel}）</b>
            <p>{currentChallenge!.mySlipText}</p>
          </div>
        </div>

        {/* 右：玩家扮演 NPC 当堂执词 */}
        <div className="reverse-player-card">
          <div className="rpc-actor">
            <Portrait portraitKey={rev.npc.portraitKey} mood={myMood} name={rev.npc.name} size="md" reacting={busy} />
            <div>
              <strong>你正扮演 · {rev.npc.name}</strong>
              <span>{rev.npc.title}</span>
              <p className="rpc-secret">底细提醒：{rev.npc.secretMotive}</p>
            </div>
          </div>

          <div className="rpc-tactics">
            {(['deny', 'excuse', 'frame'] as ReverseTactic[]).map((tk) => (
              <button
                key={tk}
                type="button"
                className={`tactic-btn ${tactic === tk ? 'on' : ''}`}
                onClick={() => setTactic(tk)}
                title={TACTIC_META[tk].hint}
              >
                <strong>{TACTIC_META[tk].label}</strong>
                <span>{tk === 'deny' ? '高风险强压' : tk === 'excuse' ? '稳妥圆谎' : '甩锅同伙'}</span>
              </button>
            ))}
          </div>

          {tactic === 'frame' && others.length > 0 && (
            <div className="rpc-target-row">
              <span>将矛头引向：</span>
              {others.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className={`era-chip ${targetNpcId === o.id ? 'on' : ''}`}
                  onClick={() => setTargetNpcId(o.id)}
                >
                  {o.name}
                </button>
              ))}
            </div>
          )}

          <div className="rpc-quick-chips">
            <span>快捷托词（点选后可自由改写）：</span>
            <div className="rpc-chip-row">
              {currentChallenge!.quickReplies.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  className="preset-chip"
                  onClick={() => {
                    setTactic(q.tactic);
                    setDefense(q.text);
                  }}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            className="rpc-textarea"
            rows={4}
            maxLength={240}
            value={defense}
            onChange={(e) => setDefense(e.target.value)}
            placeholder={`以${rev.npc.name}口吻当堂辩解……例如推说光影错看、时辰记岔，或把脏水泼给同伙`}
            disabled={busy}
          />

          <div className="rpc-footer">
            <span className="rpc-tip">{TACTIC_META[tactic].hint}</span>
            <button
              type="button"
              className="btn-primary"
              disabled={busy || defense.trim().length < 2}
              onClick={() => void submitDefense()}
            >
              {busy ? '主审官权衡中…' : '当堂执词'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
