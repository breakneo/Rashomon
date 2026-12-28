/**
 * 修法 1（防 AI 越界加戏攀咬 + 净化证词卡面移除「最近回应」）+ 方案 B（红丸案密笺线索指向优化）回归测试
 */
import { describe, expect, it, vi } from 'vitest';
import { HONGWAN_CASE, PLAYABLE_CASES } from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  createInitialGameState,
  previewClash,
} from '../src/engine/gameReducer';
import type { GameState } from '../src/engine/types';
import { buildClashRequestBody } from '../src/services/aiClient';
import {
  buildMessages,
  findUnauthorizedNpcMention,
  generateClash,
  hasUnauthorizedNpcMention,
} from '../server/clashCore.mjs';

const clash = (s: GameState, a: string, b: string): GameState =>
  applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('修法 1A：AI 严禁越界攀咬未授权证人（Prompt 禁令 + 确定性输出拦截）', () => {
  it('《红丸案》c3-li-pill3 精准拦截 AI 擅自加戏提及「阁老/首辅/方从哲」，放行合法提及崔文升', () => {
    let s: GameState = { ...createInitialGameState(HONGWAN_CASE), phase: 'playing' };
    // 先击穿 c3-li-pill 压低李可灼口风，使 c3-li-pill3 走 hit 分支
    s = clash(s, 'c3_slip_l2', 'c3_ev_pill');
    const reqBody = buildClashRequestBody({ state: s, idA: 'c3_slip_l3', idB: 'c3_ev_pill' })!;
    expect(reqBody.outcome).toBe('hit');
    expect(reqBody.accuseNpcId).toBe('cui');

    // Prompt 明确包含防越界铁律与动态禁提方从哲指令
    const msgs = buildMessages(reqBody);
    expect(msgs[0].content).toContain('严禁越界加戏攀咬其他证人');
    expect(msgs[0].content).toContain('严禁越界攀咬');
    expect(msgs[0].content).toContain('方从哲（内阁首辅）');
    // 角色表演切入角不再暗中唆使李可灼把锅甩给阁老
    expect(msgs[0].content).not.toContain('把责任往御药房与阁老头上推');

    // 1. 擅自提及「阁老」-> 精准拦截
    const hit1 = findUnauthorizedNpcMention('李可灼猛地拍袖喊冤：“此局全赖阁老与御药房勾连，下官不过奉命行事！”', reqBody);
    expect(hit1).not.toBeNull();
    expect(hit1?.npcId).toBe('fang');
    expect(hasUnauthorizedNpcMention('此局全赖阁老与御药房勾连', reqBody)).toBe(true);

    // 2. 擅自提及「方从哲」或「首辅」-> 精准拦截
    expect(hasUnauthorizedNpcMention('（额头冒汗）“下官哪敢擅专？分明是方从哲默许再进第二丸！”', reqBody)).toBe(true);
    expect(hasUnauthorizedNpcMention('（连连摆手）“首辅大人在直庐也不曾阻拦，下官岂敢违逆？”', reqBody)).toBe(true);
    expect(hasUnauthorizedNpcMention('（面色涨红）“方阁老都点头了，御史为何单咬下官？”', reqBody)).toBe(true);

    // 3. 合法提及被指认者崔文升 -> 正常放行
    expect(
      hasUnauthorizedNpcMention(
        '（李可灼慌忙拱手）“御史明察！酉时太医确实劝阻过，可崔公公从内殿连声催进，下官一个从六品小官哪敢抗命？”',
        reqBody
      )
    ).toBe(false);
  });

  it('generateClash 端到端拦截越界 AI 响应（OpenAI 兼容与 Gemini 分支均安全回退 fallbackDialogue 且不报错）', async () => {
    let s: GameState = { ...createInitialGameState(HONGWAN_CASE), phase: 'playing' };
    s = clash(s, 'c3_slip_l2', 'c3_ev_pill');
    const reqBody = buildClashRequestBody({ state: s, idA: 'c3_slip_l3', idB: 'c3_ev_pill' })!;
    const rule = HONGWAN_CASE.contradictions.find((r) => r.id === 'c3-li-pill3')!;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      // 1) ModelScope / OpenAI 兼容分支返回越界加戏 -> 自动安全回退 fallbackDialogue
      const mockCrossAccuseFetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  proposedAction: 'COUNTER_ACCUSE',
                  dialogue: '（拍袖喊冤）“此局全赖阁老与御药房勾连，太医虽劝，下官哪敢得罪方从哲！”',
                }),
              },
            },
          ],
        }),
      })) as unknown as typeof fetch;

      const resMs = await generateClash(reqBody, { MODELSCOPE_API_KEY: 'sk-test' }, mockCrossAccuseFetch);
      expect(resMs.ok).toBe(true);
      expect(resMs.fallbackUsed).toBe(true);
      expect(resMs.dialogue).toBe(rule.fallbackDialogue);
      expect(warnSpy).toHaveBeenCalled();

      // 2) Gemini 分支返回越界加戏 -> 同样安全回退 fallbackDialogue
      const mockGeminiCrossFetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      proposedAction: 'COUNTER_ACCUSE',
                      dialogue: '（神色惊惶）“都是首辅默许、崔文升催逼，下官实在身不由己！”',
                    }),
                  },
                ],
              },
            },
          ],
        }),
      })) as unknown as typeof fetch;

      const resGemini = await generateClash(reqBody, { GEMINI_API_KEY: 'gm-test' }, mockGeminiCrossFetch);
      expect(resGemini.ok).toBe(true);
      expect(resGemini.fallbackUsed).toBe(true);
      expect(resGemini.dialogue).toBe(rule.fallbackDialogue);

      // 3) 正常不越界台词 -> 原样透传
      const cleanLine = '（李可灼额头渗汗）“酉时太医确曾拦阻，可崔文升从内殿连声催进，下官岂敢违抗！”';
      const mockCleanFetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ proposedAction: 'COUNTER_ACCUSE', dialogue: cleanLine }) } }],
        }),
      })) as unknown as typeof fetch;

      const resClean = await generateClash(reqBody, { MODELSCOPE_API_KEY: 'sk-test' }, mockCleanFetch);
      expect(resClean.ok).toBe(true);
      expect(resClean.fallbackUsed).toBeUndefined();
      expect(resClean.dialogue).toBe(cleanLine);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('全 32 卷所有既有 contradictions 的 fallbackDialogue / bluff / altPairs 均 0 误杀', () => {
    const allCases = Object.values(PLAYABLE_CASES);
    expect(allCases).toHaveLength(32);

    let checkedCount = 0;
    for (const caseDef of allCases) {
      const slipMap = new Map(caseDef.slips.map((sl) => [sl.id, sl]));
      const evMap = new Map(caseDef.evidences.map((ev) => [ev.id, ev]));
      const caseNpcs = caseDef.npcs.map((n) => ({ id: n.id, name: n.name, title: n.title }));

      const toCard = (id: string) => {
        const sl = slipMap.get(id);
        if (sl) return { npcId: sl.npcId, label: sl.summary, text: sl.originalText };
        const ev = evMap.get(id);
        if (ev) return { npcId: undefined, label: ev.title, text: `${ev.shortLabel} ${ev.detail}` };
        return { npcId: undefined, label: '', text: '' };
      };

      for (const rule of caseDef.contradictions) {
        const casesToCheck: Array<{
          kind: string;
          pair: [string, string];
          dialogue: string;
          coreFacts?: string;
          newText: string;
          accuseNpcId?: string;
        }> = [
          {
            kind: 'hit',
            pair: rule.pair,
            dialogue: rule.fallbackDialogue,
            coreFacts: rule.coreFacts,
            newText: rule.newText,
            accuseNpcId: rule.accuseNpcId,
          },
        ];
        if (rule.bluff) {
          casesToCheck.push({
            kind: 'bluff',
            pair: rule.pair,
            dialogue: rule.bluff.fallbackDialogue,
            coreFacts: rule.bluff.coreFacts,
            newText: rule.bluff.newText,
          });
        }
        for (const alt of rule.altPairs ?? []) {
          if (!Array.isArray(alt) && alt.dialogueOverride) {
            casesToCheck.push({
              kind: 'alt',
              pair: alt.pair,
              dialogue: alt.dialogueOverride,
              coreFacts: alt.coreFactsOverride || rule.coreFacts,
              newText: rule.newText,
              accuseNpcId: rule.accuseNpcId,
            });
          }
        }

        for (const item of casesToCheck) {
          checkedCount++;
          const cardA = toCard(item.pair[0]);
          const cardB = toCard(item.pair[1]);
          const selectedNpcIds = [cardA.npcId, cardB.npcId].filter((v): v is string => Boolean(v));

          // 最严格校验：甚至不把 fallbackDialogue 自身放入白名单语料，也必须 0 误杀
          const hitStrict = findUnauthorizedNpcMention(item.dialogue, {
            speakerNpcId: rule.speakerNpcId,
            selectedNpcIds,
            accuseNpcId: item.accuseNpcId || '',
            caseNpcs,
            coreFacts: item.coreFacts,
            newText: item.newText,
            cardA,
            cardB,
          });
          expect(
            hitStrict,
            `${caseDef.id}:${rule.id}(${item.kind}) 误杀既有剧本台词: ${JSON.stringify(hitStrict)}`
          ).toBeNull();
        }
      }
    }
    expect(checkedCount).toBeGreaterThanOrEqual(300);
  });
});

describe('修法 1B：前端证词卡面与详情预览框净化，移除「最近回应」污染段落', () => {
  it('App.tsx 证词卡与选中详情预览框不渲染「最近回应」或 slip.lastReply，同时保留 Cutscene 与勘录日志', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      readFileSync: (p: URL, enc: 'utf8') => string;
    };
    const appSrc =
      fsMod.readFileSync(new URL('../src/ui/App.tsx', import.meta.url), 'utf8') +
      '\n' +
      fsMod.readFileSync(new URL('../src/ui/GameSession.tsx', import.meta.url), 'utf8');
    expect(appSrc).not.toContain('最近回应');
    expect(appSrc).not.toContain('reader-reply');
    expect(appSrc).not.toContain('slip-reply');
    expect(appSrc).not.toContain('slip.lastReply');
    // 过场对质台词与勘录日志保持正常
    expect(appSrc).toContain('state.cutscene');
    expect(appSrc).toContain('state.log');
  });
});

describe('方案 B：《红丸案》保持严谨逻辑与 50/50 原声零破坏，优化密笺摘要线索指向', () => {
  it('c3_slip_f3 × c3_slip_l3 始终判 miss；解锁密笺后摘要清晰兼指催丸与内阁压禀，且 c3_slip_f3 × c3_slip_c4_secret 正常判 hit 解锁 c3_f4_truth', () => {
    let s: GameState = { ...createInitialGameState(HONGWAN_CASE), phase: 'playing' };

    // 1. 开局 c3_slip_f3 × c3_slip_l3 判 miss
    expect(previewClash(s, 'c3_slip_f3', 'c3_slip_l3').outcome).toBe('miss');
    expect(previewClash(s, 'c3_slip_l3', 'c3_slip_f3').outcome).toBe('miss');

    // 2. 击穿 c3-li-pill（反咬崔文升解锁密笺）并击穿 c3-li-pill3（李可灼改口指认崔文升催进次丸）
    s = clash(s, 'c3_slip_l2', 'c3_ev_pill');
    const secretSlip = s.slips.find((x) => x.id === 'c3_slip_c4_secret')!;
    expect(secretSlip.locked).toBe(false);
    expect(secretSlip.summary).toBe('乾清宫催丸密笺·内阁压禀');
    expect(secretSlip.summary.length).toBeLessThanOrEqual(14);
    // 严保 50/50 已录原声正文零改动
    expect(secretSlip.currentText).toBe(
      '“好个李可灼，竟把脏水全泼给咱家！这是八月廿九酉时内殿传出的手谕便笺——催着再进第二丸的不是咱家一人，且内阁早在八月十六就收到过太医院弹劾大黄伤身的密禀，方阁老压着没报！”'
    );
    expect(s.slips.find((x) => x.id === 'c3_slip_f3')?.originalText).toBe(
      '“八月廿九酉时老夫早已随百官退出宫门候命，根本不知李可灼又擅自进献了第二枚红丸。”'
    );

    s = clash(s, 'c3_slip_l3', 'c3_ev_pill');
    expect(s.usedRuleIds).toContain('c3-li-pill3');

    // 3. 即使李可灼已改口，c3_slip_f3 × c3_slip_l3 仍严谨判 miss（不越界加 altPairs）
    expect(previewClash(s, 'c3_slip_f3', 'c3_slip_l3').outcome).toBe('miss');
    expect(previewClash(s, 'c3_slip_l3', 'c3_slip_f3').outcome).toBe('miss');

    // 4. 方从哲 c3_slip_f3 × 崔文升密笺 c3_slip_c4_secret 正常判 hit 并解锁 c3_f4_truth
    expect(previewClash(s, 'c3_slip_f3', 'c3_slip_c4_secret').outcome).toBe('hit');
    const afterSecretHit = clash(s, 'c3_slip_f3', 'c3_slip_c4_secret');
    expect(afterSecretHit.cutscene?.outcome).toBe('hit');
    expect(afterSecretHit.cutscene?.ruleId).toBe('c3-fang-f3-c4');
    expect(afterSecretHit.unlockedVersionIds).toContain('c3_f4_truth');
    expect(afterSecretHit.slips.find((x) => x.id === 'c3_slip_f3')?.version).toBe(2);
  });
});
