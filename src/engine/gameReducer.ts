import type {
  AiActionProposal,
  CaseDefinition,
  ContradictionRule,
  EmotionMood,
  EndingResult,
  GameState,
  NpcState,
} from './types';
import { actionLabel, validateAiProposal } from './ruleValidator';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(v)));

export function deriveMood(npc: Pick<NpcState, 'crack' | 'guard' | 'confessed'>): EmotionMood {
  if (npc.confessed || npc.crack >= 75) return 'broken';
  if (npc.crack >= 48) return 'sweating';
  if (npc.guard >= 70) return 'guarded';
  return 'calm';
}

export function createInitialGameState(caseDef: CaseDefinition): GameState {
  const npcs: NpcState[] = caseDef.npcs.map((p) => ({
    id: p.id,
    name: p.name,
    title: p.title,
    shortDesc: p.shortDesc,
    portraitVariant: p.portraitVariant,
    accentColor: p.accentColor,
    secretMotive: p.secretMotive,
    crack: p.initialCrack,
    guard: p.initialGuard,
    secretUnlocked: false,
    confessed: false,
    reviseCount: 0,
    accusedCount: 0,
    memory: [],
    mood: deriveMood({ crack: p.initialCrack, guard: p.initialGuard, confessed: false }),
  }));

  return {
    caseDef,
    phase: 'home',
    round: 1,
    maxRounds: caseDef.maxRounds,
    npcs,
    slips: caseDef.slips.map((s) => ({ ...s })),
    selectedIds: [],
    focusedCardId: null,
    lastSpeaker: '实录馆案头',
    lastHeadline: '开卷待勘',
    lastDialogue: caseDef.introQuote,
    lastActionNpcId: null,
    lastAccuseLink: null,
    auditLog: [],
    matchedRuleIds: [],
    chosenVerdictId: null,
    ending: null,
    engineMode: 'local-rule-engine',
    modelName: '本地确定性推演引擎',
    busy: false,
  };
}

/** 根据选中的两张卡片 ID 查找是否命中预设矛盾规则 */
export function findMatchedContradiction(
  caseDef: CaseDefinition,
  idA: string,
  idB: string
): ContradictionRule | undefined {
  return caseDef.contradictions.find(
    (c) =>
      (c.pair[0] === idA && c.pair[1] === idB) || (c.pair[0] === idB && c.pair[1] === idA)
  );
}

export function getCardLabel(state: GameState, id: string): string {
  const slip = state.slips.find((s) => s.id === id);
  if (slip) {
    const npc = state.npcs.find((n) => n.id === slip.npcId);
    return `${npc?.name ?? ''} · ${slip.timeLabel}`;
  }
  const ev = state.caseDef.evidences.find((e) => e.id === id);
  if (ev) return `物证 · ${ev.title}`;
  return id;
}

/** 本地确定性推演器：在无云端密钥或接口超时时生成高质量、严格遵守规则的兜底提案 */
export function buildLocalProposal(
  state: GameState,
  idA: string,
  idB: string,
  question?: string
): AiActionProposal {
  const rule = findMatchedContradiction(state.caseDef, idA, idB);
  const slipA = state.slips.find((s) => s.id === idA);
  const slipB = state.slips.find((s) => s.id === idB);

  if (rule) {
    const targetNpc = state.npcs.find((n) => n.id === rule.targetNpcId) ?? state.npcs[0];
    const alreadyMatched = state.matchedRuleIds.includes(rule.id);

    // 演示真实规则层拦截：若为首次命中贾琰雪地玉斧且其防备在 50~78 之间，刻意模拟一次“越权闭口”被规则层驳回，
    // 或者正常按规则动作推演。这里直接按 rule.defaultAction 推演，让玩家体验顺滑真实的因果链！
    const extraQuestionBonus = question && question.trim().length >= 4 ? 6 : 0;
    const predictedCrack = targetNpc.crack + rule.crackDelta + extraQuestionBonus;
    const action =
      predictedCrack >= 75 && rule.isCore
        ? 'CRACK_CONFESS'
        : alreadyMatched
          ? 'EVADE_SOFT'
          : rule.defaultAction;

    const npcDef = state.caseDef.npcs.find((p) => p.id === targetNpc.id);
    const dialogue =
      action === 'CRACK_CONFESS' && npcDef
        ? npcDef.confessText
        : alreadyMatched
          ? `“此事方才已说得明白，大人何必揪着旧话反复盘问？”`
          : rule.fallbackDialogue;

    return {
      targetNpcId: targetNpc.id,
      proposedAction: action,
      dialogue,
      revisedSummary: rule.newSummary,
      revisedText: rule.newText,
      revisedSlipId: rule.revisedSlipId,
      accuseTargetNpcId: rule.accuseTargetNpcId,
      crackDelta: alreadyMatched ? 6 : rule.crackDelta + extraQuestionBonus,
      guardDelta: alreadyMatched ? 10 : rule.guardDelta,
      engineSource: 'local-rule-engine',
      modelName: '本地确定性推演引擎',
    };
  }

  // 未命中核心矛盾：根据选中的证词归属人给出合理搪塞，并轻微提高防备
  const targetSlip = slipA ?? slipB;
  const targetNpc =
    state.npcs.find((n) => n.id === targetSlip?.npcId) ?? state.npcs[0];

  const qHint = question?.trim() ? `关于“${question.trim().slice(0, 14)}”，` : '';
  return {
    targetNpcId: targetNpc.id,
    proposedAction: targetNpc.guard >= 75 ? 'LOCK_EVIDENCE' : 'EVADE_SOFT',
    dialogue: `“${qHint}这两处说法风马牛不相及，大人莫非在空口试探？若无实据，恕难奉告。”`,
    crackDelta: 4,
    guardDelta: 12,
    engineSource: 'local-rule-engine',
    modelName: '本地确定性推演引擎',
  };
}

/** 将经规则校验后的提案应用到游戏状态，返回不可变新状态 */
export function applyClashResolution(
  state: GameState,
  idA: string,
  idB: string,
  proposal: AiActionProposal,
  question?: string
): GameState {
  const rule = findMatchedContradiction(state.caseDef, idA, idB);
  const usedHardEvidence = state.caseDef.evidences.some(
    (e) => e.id === idA || e.id === idB
  );
  const targetNpc =
    state.npcs.find((n) => n.id === proposal.targetNpcId) ?? state.npcs[0];

  const validation = validateAiProposal(proposal, {
    targetNpc,
    allNpcs: state.npcs,
    hitCoreContradiction: Boolean(rule?.isCore),
    usedHardEvidence,
  });

  const pairLabels: [string, string] = [getCardLabel(state, idA), getCardLabel(state, idB)];
  let accuseLink: { fromNpcId: string; toNpcId: string } | null = null;

  // 1. 更新所有人物状态
  const nextNpcs: NpcState[] = state.npcs.map((npc) => {
    if (npc.id === targetNpc.id) {
      const nextCrack = clamp(npc.crack + validation.appliedCrackDelta, 0, 100);
      const nextGuard = clamp(npc.guard + validation.appliedGuardDelta, 0, 100);
      const confessed = npc.confessed || validation.finalAction === 'CRACK_CONFESS';
      const didRevise =
        validation.finalAction === 'REVISE_ALIBI' ||
        validation.finalAction === 'COUNTER_ACCUSE';
      const memoryLine = `第${state.round}轮：被以[${pairLabels[0]}×${pairLabels[1]}]对质→${actionLabel(
        validation.finalAction
      )}`;
      return {
        ...npc,
        crack: nextCrack,
        guard: nextGuard,
        confessed,
        reviseCount: npc.reviseCount + (didRevise ? 1 : 0),
        memory: [...npc.memory.slice(-4), memoryLine],
        mood: deriveMood({ crack: nextCrack, guard: nextGuard, confessed }),
      };
    }

    // 若本轮触发了互相推诿（反咬），压低被指责者的防备并可能撬开其密档
    if (
      validation.finalAction === 'COUNTER_ACCUSE' &&
      proposal.accuseTargetNpcId === npc.id
    ) {
      accuseLink = { fromNpcId: targetNpc.id, toNpcId: npc.id };
      const nextGuard = clamp(npc.guard - 28, 0, 100);
      const secretUnlocked =
        npc.secretUnlocked || validation.unlockedSecretNpcId === npc.id;
      const nextCrack = clamp(npc.crack + 14, 0, 100);
      return {
        ...npc,
        crack: nextCrack,
        guard: nextGuard,
        secretUnlocked,
        accusedCount: npc.accusedCount + 1,
        memory: [
          ...npc.memory.slice(-4),
          `第${state.round}轮：被${targetNpc.name}当面甩锅推诿，心中动摇`,
        ],
        mood: deriveMood({ crack: nextCrack, guard: nextGuard, confessed: npc.confessed }),
      };
    }

    return npc;
  });

  // 2. 更新时间轴供词签（朱批改口 / 解锁私密证词）
  const nextSlips = state.slips.map((slip) => {
    // 覆写被击穿的证词签
    if (
      (validation.finalAction === 'REVISE_ALIBI' ||
        validation.finalAction === 'COUNTER_ACCUSE' ||
        validation.finalAction === 'CRACK_CONFESS') &&
      proposal.revisedSlipId === slip.id &&
      proposal.revisedText
    ) {
      return {
        ...slip,
        version: slip.version + 1,
        summary: proposal.revisedSummary || slip.summary,
        currentText: proposal.revisedText,
      };
    }
    // 解锁被反咬动摇者的私密格
    if (validation.unlockedSecretNpcId && slip.npcId === validation.unlockedSecretNpcId && slip.locked) {
      const profile = state.caseDef.npcs.find((p) => p.id === slip.npcId);
      return {
        ...slip,
        locked: false,
        icon: '📜',
        version: 2,
        summary: profile?.secretUnlockSummary || '松口吐露密情',
        currentText: profile?.secretUnlockText || slip.currentText,
      };
    }
    return slip;
  });

  const auditEntry = {
    round: state.round,
    pairLabels,
    question: question?.trim() || undefined,
    targetNpcName: targetNpc.name,
    engineSource: proposal.engineSource,
    modelName: proposal.modelName,
    originalAction: validation.originalAction,
    finalAction: validation.finalAction,
    approved: validation.approved,
    rejectedReason: validation.rejectedReason,
    auditSummary: validation.auditSummary,
    dialogue: proposal.dialogue,
  };

  const nextMatchedIds =
    rule && !state.matchedRuleIds.includes(rule.id)
      ? [...state.matchedRuleIds, rule.id]
      : state.matchedRuleIds;

  const nextRound = state.round + 1;
  const confessedCount = nextNpcs.filter((n) => n.confessed).length;
  const shouldEnterVerdict = nextRound > state.maxRounds || confessedCount >= 2;

  const headlineMap: Record<string, string> = {
    REVISE_ALIBI: `${targetNpc.name}当场改口`,
    COUNTER_ACCUSE: `${targetNpc.name}改口并反咬他人`,
    LOCK_EVIDENCE: `${targetNpc.name}防备拉满、闭口不言`,
    CRACK_CONFESS: `${targetNpc.name}防线松动、吐露实情`,
    EVADE_SOFT: `${targetNpc.name}含糊其辞`,
  };

  return {
    ...state,
    phase: shouldEnterVerdict ? 'verdict' : 'playing',
    round: Math.min(nextRound, state.maxRounds),
    npcs: nextNpcs,
    slips: nextSlips,
    selectedIds: [],
    lastSpeaker: `${targetNpc.name}（${targetNpc.title}）`,
    lastHeadline: headlineMap[validation.finalAction] || '对质结束',
    lastDialogue: proposal.dialogue,
    lastActionNpcId: targetNpc.id,
    lastAccuseLink: accuseLink,
    auditLog: [...state.auditLog, auditEntry],
    matchedRuleIds: nextMatchedIds,
    engineMode: proposal.engineSource,
    modelName:
      proposal.modelName ||
      (proposal.engineSource === 'modelscope-api' ? '魔搭通义千问' : '本地确定性推演引擎'),
    busy: false,
  };
}

/** 落印定案：按确定性阈值与玩家执笔选择判定最终结局 */
export function resolveVerdict(state: GameState, verdictId: string): GameState {
  const totalRevises = state.npcs.reduce((acc, n) => acc + n.reviseCount, 0);
  const unlockedSecrets = state.npcs.filter((n) => n.secretUnlocked).length;
  const confessedCount = state.npcs.filter((n) => n.confessed).length;
  const highGuardCount = state.npcs.filter((n) => n.guard >= 80).length;
  const coreHits = state.matchedRuleIds.length;

  const accuracy = clamp(
    28 + coreHits * 18 + unlockedSecrets * 16 + confessedCount * 14,
    25,
    99
  );

  let ending: EndingResult;

  if (highGuardCount >= 2 && coreHits <= 1) {
    ending = {
      id: 'sealed',
      stamp: '残卷\n封存',
      grade: '丙等 · 千古悬案',
      title: '《三缄其口 · 烛影终成谜》',
      verdictBody:
        '因反复施压未中要害，当事众人纷纷闭口封档。你合上空白大半的起居注，只得依坊间传闻草草记下“遥见烛影，闻柱斧戳雪声”，留待后世千年争讼不休。',
      aftermath:
        '复盘提示：切莫盲目试探推高防备。先以「雪地玉斧印痕」对质贾琰的亥时二刻证词，逼其改口甩锅王继恩，便可顺势撬开王继恩袖中的半截密诏。',
      accuracy,
    };
  } else if (verdictId === 'record-official') {
    ending = {
      id: 'rashomon_power',
      stamp: '曲笔\n定本',
      grade: '乙等 · 罗生门专属结局',
      title: '《金匮盟定 · 你盖章的便是正史》',
      verdictBody:
        '你在起居注上落笔定稿：“兄终弟及，雪夜托孤，晋王辞让至诚。”朱砂官印落下，贾琰拱手致谢而去。从此《太祖实录》再无杂音，大宋新朝安稳过渡。',
      aftermath:
        '罗生门暗线：三日后，王继恩升迁内廷总管，沈校尉调离京畿不知所踪。你手里明明握着染墨玉斧与残诏碎片，却亲手签下了最体面的版本——史书从来只记胜者愿意留下的那一句。',
      accuracy: Math.max(accuracy, 62),
    };
  } else if (verdictId === 'blame-eunuch') {
    ending = {
      id: 'rashomon_scapegoat',
      stamp: '孤臣\n代过',
      grade: '乙等 · 罗生门偏信结局',
      title: '《内侍擅旨 · 替罪羊定案》',
      verdictBody:
        '你采信了晋王府一派的改口说辞，将全部疑点归咎于王继恩“擅改皇后懿旨、延误传召”。案卷就此合拢，皇室体面得以保全，王继恩却独自背下乱命之责。',
      aftermath:
        '罗生门暗线：王继恩押离秘阁前冷笑一声：“大人信了王府的圆谎，可那夜东华门换防的手令，难道是老奴一个太监签得动的？”',
      accuracy,
    };
  } else if (coreHits >= 2 && (unlockedSecrets >= 1 || confessedCount >= 1 || totalRevises >= 2)) {
    ending = {
      id: 'truth',
      stamp: '直笔\n存信',
      grade: state.auditLog.length <= 4 ? '甲上 · 铁笔破妄' : '甲等 · 直笔存信',
      title: '《烛影实录 · 秘阁存真》',
      verdictBody:
        '你以雪地玉斧印痕击破贾琰“空手踏雪”之辞，借其反咬动摇王继恩，撬出宋皇后原旨宣召秦王的密档，并核对东华门更漏簿戳穿沈校尉奉密令换防之实。三方谎言环环崩解，你秉直笔将当夜秘辛封入秘阁复本。',
      aftermath:
        '千载回响：正史或许只敢写一句“帝崩于万岁殿”，但你留下的这份对勘实录，让《续湘山野录》与《涑水记闻》之间的百年缝隙终于有了铁证回声。',
      accuracy: Math.max(accuracy, 92),
    };
  } else {
    ending = {
      id: 'rashomon_power',
      stamp: '疑云\n未尽',
      grade: '乙等 · 迷雾定案',
      title: '《孤证难圆 · 勉强成卷》',
      verdictBody:
        '虽你试图秉笔直书，但仍有多处关键时间线尚未撞破，核心密档未能撬开。卷宗虽已落印归档，朝野间关于那夜雪中斧声的议论却愈演愈烈。',
      aftermath:
        '复盘提示：再试一局，利用「反咬」压低王继恩防备至 40 以下，解锁袖中密诏后再落印，即可达成最高【直笔存信】结局！',
      accuracy,
    };
  }

  return {
    ...state,
    phase: 'ended',
    chosenVerdictId: verdictId,
    ending,
  };
}

/** 生成可一键复制的《罗生门》对质战绩卡（全中文） */
export function buildShareMatrix(state: GameState): string {
  const rows = state.npcs.map((npc) => {
    const npcSlips = state.slips.filter((s) => s.npcId === npc.id);
    const cells = npcSlips
      .map((s) => {
        if (s.locked) return '🔒';
        if (s.version >= 3) return '💥';
        if (s.version === 2) return '🟥';
        return '⬜';
      })
      .join('');
    const tag = npc.confessed
      ? '彻底动摇'
      : npc.secretUnlocked
        ? '密档已撬开'
        : npc.reviseCount > 0
          ? `改口${npc.reviseCount}次`
          : '守口如瓶';
    return `${npc.name.padEnd(3, '　')} ${cells}  ${tag}`;
  });

  const endTitle = state.ending?.stamp.replace('\n', '') ?? '结案';
  const acc = state.ending?.accuracy ?? 0;
  return [
    `⛩️ 《罗生门》· ${state.caseDef.orderLabel}《${state.caseDef.title}》`,
    ...rows,
    '━━━━━━━━━━━━━━',
    `定案：${endTitle}｜共 ${state.auditLog.length} 轮对质｜还原度 ${acc}%`,
  ].join('\n');
}
