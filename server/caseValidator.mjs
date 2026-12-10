/**
 * 《罗生门》自拟卷宗确定性图校验器（与题材完全解耦）
 * 1) 结构与引用完整性校验
 * 2) requiresRules 有向无环图（DAG）环路拦截
 * 3) 基于游戏真实数值规则的前向状态机仿真与 BFS 最短通关步数求解（彻底拦截死局、不可解锁密档、烛火不足）
 */

const GAME_RULES = {
  hitGuardDrop: 8,
  accuseGuardDrop: 30,
  accuseCrackGain: 12,
  bluffGuardDrop: 10,
  bluffCrackGain: 15,
  bluffBreakGuardMax: 45,
  bluffBreakCrackMin: 40,
  confessAt: 75,
  lockAt: 80,
  secretUnlockAt: 40,
  allowBluff: true,
};

function getTierRules(tier) {
  if ((tier ?? 1) === 1) {
    return {
      ...GAME_RULES,
      allowBluff: false,
      confessAt: 65,
      secretUnlockAt: 45,
    };
  }
  return { ...GAME_RULES };
}

function isBluffBlocked(rule, sp, tierRules) {
  if (!tierRules.allowBluff || !rule?.bluff || !sp) return false;
  const breakGuardMax = rule.bluff.breakGuardMax ?? rule.bluff.maxGuard ?? tierRules.bluffBreakGuardMax;
  const breakCrackMin = rule.bluff.breakCrackMin ?? rule.bluff.minCrack ?? tierRules.bluffBreakCrackMin;
  return sp.guard > breakGuardMax && sp.crack < breakCrackMin;
}

const ENDING_IDS = ['truth', 'curved', 'scapegoat', 'sealed', 'partial'];

const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));

function nonEmpty(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

/** 模拟游戏真实对质状态转移（与 src/engine/gameReducer.ts 保持严格同构） */
function createSimState(caseDef) {
  return {
    npcs: caseDef.npcs.map((n) => ({
      id: n.id,
      crack: n.initialCrack,
      guard: n.initialGuard,
      secretSlipId: n.secretSlipId,
      secretUnlockFacts: n.secretUnlockFacts || [],
      confessFacts: n.confessFacts || [],
      secretUnlocked: false,
      confessed: false,
    })),
    lockedSlips: new Set(caseDef.slips.filter((s) => s.locked).map((s) => s.id)),
    usedRuleIds: new Set(),
    bluffedRuleIds: new Set(),
    unlockedFacts: new Set(caseDef.facts.flatMap((f) => f.initialVersionIds || [])),
  };
}

function cloneSimState(sim) {
  return {
    npcs: sim.npcs.map((n) => ({ ...n })),
    lockedSlips: new Set(sim.lockedSlips),
    usedRuleIds: new Set(sim.usedRuleIds),
    bluffedRuleIds: new Set(sim.bluffedRuleIds),
    unlockedFacts: new Set(sim.unlockedFacts),
  };
}

function isRuleAvailable(caseDef, sim, rule) {
  if (sim.usedRuleIds.has(rule.id)) return false;
  const [a, b] = rule.pair;
  if (sim.lockedSlips.has(a) || sim.lockedSlips.has(b)) return false;
  if ((rule.requiresRules || []).some((req) => !sim.usedRuleIds.has(req))) return false;
  // 与 gameReducer.findRule 保持一致：同一对牌若被前面某条已满足前置的规则先匹配，则此条被遮蔽
  const matchedFirst = caseDef.contradictions.find(
    (c) =>
      ((c.pair[0] === a && c.pair[1] === b) || (c.pair[0] === b && c.pair[1] === a)) &&
      (c.requiresRules || []).every((req) => sim.usedRuleIds.has(req))
  );
  if (!matchedFirst || matchedFirst.id !== rule.id) return false;
  const sp = sim.npcs.find((n) => n.id === rule.speakerNpcId);
  if (!sp || sp.guard >= GAME_RULES.lockAt) return false;
  return true;
}

function applySimRule(sim, rule, tierRules) {
  const next = cloneSimState(sim);
  const sp = next.npcs.find((n) => n.id === rule.speakerNpcId);
  if (sp && isBluffBlocked(rule, sp, tierRules)) {
    if (next.bluffedRuleIds.has(rule.id)) return { sim: next, outcome: 'bluff_hold', stepCost: 0 };
    next.bluffedRuleIds.add(rule.id);
    sp.guard = clamp(sp.guard - (rule.bluff.guardDrop ?? tierRules.bluffGuardDrop));
    sp.crack = clamp(sp.crack + (rule.bluff.crackDelta ?? tierRules.bluffCrackGain));
    for (const n of next.npcs) {
      if (!n.secretUnlocked && n.secretSlipId && n.guard <= tierRules.secretUnlockAt) {
        n.secretUnlocked = true;
        next.lockedSlips.delete(n.secretSlipId);
        for (const fid of n.secretUnlockFacts) next.unlockedFacts.add(fid);
      }
    }
    return { sim: next, outcome: 'bluff', stepCost: 1 };
  }

  const wasBluffed = next.bluffedRuleIds.has(rule.id);
  next.usedRuleIds.add(rule.id);
  if (sp) {
    sp.crack = clamp(sp.crack + rule.crackDelta);
    sp.guard = clamp(sp.guard - tierRules.hitGuardDrop);
  }
  for (const fid of rule.unlockFacts || []) {
    next.unlockedFacts.add(fid);
  }
  if (rule.accuseNpcId) {
    const ac = next.npcs.find((n) => n.id === rule.accuseNpcId);
    if (ac) {
      ac.guard = clamp(ac.guard - tierRules.accuseGuardDrop);
      ac.crack = clamp(ac.crack + tierRules.accuseCrackGain);
    }
  }
  for (const n of next.npcs) {
    if (!n.secretUnlocked && n.secretSlipId && n.guard <= tierRules.secretUnlockAt) {
      n.secretUnlocked = true;
      next.lockedSlips.delete(n.secretSlipId);
      for (const fid of n.secretUnlockFacts) next.unlockedFacts.add(fid);
    }
  }
  for (const n of next.npcs) {
    if (!n.confessed && n.crack >= tierRules.confessAt) {
      n.confessed = true;
      for (const fid of n.confessFacts) next.unlockedFacts.add(fid);
    }
  }
  return { sim: next, outcome: 'hit', stepCost: wasBluffed ? 0 : 1 };
}

/** 检测 requiresRules 是否存在有向环 */
function detectRuleCycle(rules) {
  const byId = new Map(rules.map((r) => [r.id, r]));
  const color = new Map(); // 0=unvisited, 1=visiting, 2=done
  const cyclePath = [];

  function dfs(id, stack) {
    color.set(id, 1);
    stack.push(id);
    const rule = byId.get(id);
    for (const dep of rule?.requiresRules || []) {
      if (!byId.has(dep)) continue;
      const c = color.get(dep) || 0;
      if (c === 1) {
        const idx = stack.indexOf(dep);
        cyclePath.push(...stack.slice(idx), dep);
        return true;
      }
      if (c === 0 && dfs(dep, stack)) return true;
    }
    stack.pop();
    color.set(id, 2);
    return false;
  }

  for (const r of rules) {
    if ((color.get(r.id) || 0) === 0) {
      if (dfs(r.id, [])) return cyclePath;
    }
  }
  return null;
}

/**
 * 校验任意 CaseDefinition 是否结构完整、素材合法且无逻辑死局。
 */
export function validateCaseGraph(caseDef, options = {}) {
  const errors = [];
  const warnings = [];
  const pool = options.assetPool || null;
  const tierRules = getTierRules(caseDef?.difficultyTier);

  const emptyMetrics = {
    npcCount: 0,
    slipCount: 0,
    evidenceCount: 0,
    ruleCount: 0,
    factCount: 0,
    reachableRuleIds: [],
    reachableTruthIds: [],
    missingTruthFactIds: [],
    minStepsToAllTruths: null,
    lockedSlipIds: [],
    unlockableSlipIds: [],
    starterPairHits: false,
    sameCardCascades: [],
  };

  if (!caseDef || typeof caseDef !== 'object') {
    return { valid: false, errors: ['卷宗对象为空或格式非法'], warnings, metrics: emptyMetrics };
  }

  for (const key of ['id', 'title', 'eraLine', 'playerRole', 'mission', 'historicalIntro']) {
    if (!nonEmpty(caseDef[key])) errors.push(`缺少必填文本字段：${key}`);
  }
  if (typeof caseDef.candles !== 'number' || caseDef.candles < 6 || caseDef.candles > 16) {
    errors.push(`烛火数 candles 必须在 6~16 之间（当前：${caseDef.candles}）`);
  }

  // 1) 开场分镜
  if (!Array.isArray(caseDef.openingShots) || caseDef.openingShots.length !== 3) {
    errors.push('openingShots 必须恰好包含 3 幕分镜');
  } else {
    const openKeys = new Set();
    caseDef.openingShots.forEach((s, i) => {
      if (!nonEmpty(s?.artKey) || !nonEmpty(s?.caption)) {
        errors.push(`openingShots[${i}] 缺少 artKey 或 caption`);
      } else if (openKeys.has(s.artKey)) {
        errors.push(`openingShots 存在重复 artKey：${s.artKey}`);
      } else {
        openKeys.add(s.artKey);
      }
    });
  }

  // 2) 时辰
  if (!Array.isArray(caseDef.timeSlots) || caseDef.timeSlots.length !== 4) {
    errors.push('timeSlots 必须恰好包含 4 个时辰');
  } else {
    const labels = new Set();
    caseDef.timeSlots.forEach((t, i) => {
      if (!nonEmpty(t?.label) || !nonEmpty(t?.artKey)) {
        errors.push(`timeSlots[${i}] 缺少 label 或 artKey`);
      } else if (labels.has(t.label)) {
        errors.push(`timeSlots 存在重复时辰名：${t.label}`);
      } else {
        labels.add(t.label);
      }
    });
  }

  // 3) 证人 NPC
  const npcIds = new Set();
  const npcPortraitKeys = new Set();
  if (!Array.isArray(caseDef.npcs) || caseDef.npcs.length !== 3) {
    errors.push('npcs 必须恰好包含 3 位受审证人');
  } else {
    caseDef.npcs.forEach((n, i) => {
      if (!nonEmpty(n?.id) || !nonEmpty(n?.name) || !nonEmpty(n?.title) || !nonEmpty(n?.portraitKey)) {
        errors.push(`npcs[${i}] 缺少 id/name/title/portraitKey`);
        return;
      }
      if (npcIds.has(n.id)) errors.push(`存在重复 NPC id：${n.id}`);
      npcIds.add(n.id);
      if (npcPortraitKeys.has(n.portraitKey)) errors.push(`两位 NPC 复用同一立绘 portraitKey：${n.portraitKey}`);
      npcPortraitKeys.add(n.portraitKey);
      if (typeof n.initialCrack !== 'number' || n.initialCrack < 0 || n.initialCrack >= tierRules.confessAt) {
        errors.push(`NPC ${n.id} 初始破绽 initialCrack=${n.initialCrack} 非法（须满足 0 <= crack < ${tierRules.confessAt}）`);
      }
      const minGuard = n.secretSlipId ? tierRules.secretUnlockAt : GAME_RULES.secretUnlockAt;
      if (
        typeof n.initialGuard !== 'number' ||
        n.initialGuard <= minGuard ||
        n.initialGuard >= tierRules.lockAt
      ) {
        errors.push(`NPC ${n.id} 初始口风 initialGuard=${n.initialGuard} 非法（须满足 ${minGuard} < guard < ${tierRules.lockAt}）`);
      }
      if (!nonEmpty(n.confessText)) {
        errors.push(`NPC ${n.id} 缺少招供台词 confessText`);
      }
    });
  }

  // 4) 12 张证词卡（3 NPC × 4 时辰）
  const slipById = new Map();
  const npcSlotCoverage = new Map([...npcIds].map((id) => [id, new Set()]));
  if (!Array.isArray(caseDef.slips) || caseDef.slips.length !== 12) {
    errors.push(`slips 必须恰好包含 12 张证词卡（当前：${caseDef.slips?.length ?? 0}）`);
  } else {
    caseDef.slips.forEach((s, i) => {
      if (!nonEmpty(s?.id) || !nonEmpty(s?.npcId) || !nonEmpty(s?.summary) || !nonEmpty(s?.originalText)) {
        errors.push(`slips[${i}] 缺少必要字段`);
        return;
      }
      if (slipById.has(s.id)) errors.push(`存在重复证词卡 id：${s.id}`);
      slipById.set(s.id, s);
      if (!npcIds.has(s.npcId)) {
        errors.push(`证词卡 ${s.id} 引用了不存在的 npcId：${s.npcId}`);
      } else if (typeof s.timeIndex !== 'number' || s.timeIndex < 0 || s.timeIndex > 3) {
        errors.push(`证词卡 ${s.id} 的 timeIndex=${s.timeIndex} 越界（须为 0..3）`);
      } else {
        const cov = npcSlotCoverage.get(s.npcId);
        if (cov.has(s.timeIndex)) {
          errors.push(`NPC ${s.npcId} 在时辰 ${s.timeIndex} 存在多张证词卡`);
        }
        cov.add(s.timeIndex);
      }
      if (s.locked && !nonEmpty(s.unlockHint)) {
        warnings.push(`锁定证词卡 ${s.id} 缺少 unlockHint 提示`);
      }
    });
    for (const [nid, cov] of npcSlotCoverage.entries()) {
      if (cov.size !== 4) {
        errors.push(`NPC ${nid} 未完整覆盖 4 个时辰（当前仅覆盖 ${cov.size} 个）`);
      }
    }
  }

  // 校验 NPC secretSlipId 指向合法锁卡
  const secretOwnerBySlip = new Map();
  if (Array.isArray(caseDef.npcs)) {
    for (const n of caseDef.npcs) {
      if (n?.secretSlipId) {
        const targetSlip = slipById.get(n.secretSlipId);
        if (!targetSlip) {
          errors.push(`NPC ${n.id} 的 secretSlipId 指向不存在的证词卡：${n.secretSlipId}`);
        } else if (targetSlip.npcId !== n.id) {
          errors.push(`NPC ${n.id} 的 secretSlipId (${n.secretSlipId}) 不属于该 NPC`);
        } else {
          secretOwnerBySlip.set(n.secretSlipId, n.id);
        }
      }
    }
  }
  for (const s of slipById.values()) {
    if (s.locked && !secretOwnerBySlip.has(s.id)) {
      errors.push(`锁定证词卡 ${s.id} 未绑定到对应 NPC 的 secretSlipId，将永远无法解锁`);
    }
  }

  // 5) 3 张物证卡
  const evIds = new Set();
  if (!Array.isArray(caseDef.evidences) || caseDef.evidences.length !== 3) {
    errors.push(`evidences 必须恰好包含 3 张物证卡（当前：${caseDef.evidences?.length ?? 0}）`);
  } else {
    caseDef.evidences.forEach((ev, i) => {
      if (!nonEmpty(ev?.id) || !nonEmpty(ev?.title) || !nonEmpty(ev?.artKey) || !nonEmpty(ev?.detail)) {
        errors.push(`evidences[${i}] 缺少必要字段`);
        return;
      }
      if (evIds.has(ev.id) || slipById.has(ev.id)) errors.push(`物证卡 id 重复或与证词卡冲突：${ev.id}`);
      evIds.add(ev.id);
    });
  }

  // 6) 4 个关键疑点 facts
  const allVersionIds = new Set();
  const truthVersionByFact = new Map();
  let scapegoatVersionCount = 0;
  let officialVersionCount = 0;
  if (!Array.isArray(caseDef.facts) || caseDef.facts.length !== 4) {
    errors.push(`facts 必须恰好包含 4 个关键疑点（当前：${caseDef.facts?.length ?? 0}）`);
  } else {
    const factIds = new Set();
    caseDef.facts.forEach((f, i) => {
      if (!nonEmpty(f?.id) || !nonEmpty(f?.question) || !Array.isArray(f.versions) || f.versions.length < 2) {
        errors.push(`facts[${i}] 缺少 id/question 或 versions 少于 2 条`);
        return;
      }
      if (factIds.has(f.id)) errors.push(`存在重复疑点 id：${f.id}`);
      factIds.add(f.id);

      const localIds = new Set();
      let truthCount = 0;
      for (const v of f.versions) {
        if (!nonEmpty(v?.id) || !nonEmpty(v?.text)) {
          errors.push(`疑点 ${f.id} 存在空版本条目`);
          continue;
        }
        if (allVersionIds.has(v.id)) errors.push(`疑点版本 id 全局重复：${v.id}`);
        allVersionIds.add(v.id);
        localIds.add(v.id);
        if (v.isTruth) {
          truthCount += 1;
          truthVersionByFact.set(f.id, v.id);
        }
        if (v.scapegoat) scapegoatVersionCount += 1;
        if (v.isOfficial) officialVersionCount += 1;
      }
      if (truthCount !== 1) {
        errors.push(`疑点 ${f.id} 必须有且仅有 1 个 isTruth=true 版本（当前：${truthCount}）`);
      }
      if (!Array.isArray(f.initialVersionIds) || f.initialVersionIds.length === 0) {
        errors.push(`疑点 ${f.id} 缺少初始口径 initialVersionIds`);
      } else {
        for (const initId of f.initialVersionIds) {
          if (!localIds.has(initId)) {
            errors.push(`疑点 ${f.id} 的 initialVersionIds 引用非法版本：${initId}`);
          } else if (truthVersionByFact.get(f.id) === initId) {
            errors.push(`疑点 ${f.id} 的真相版本 ${initId} 不得在开局即解锁`);
          }
        }
      }
      if (!Array.isArray(f.history) || f.history.length === 0) {
        warnings.push(`疑点 ${f.id} 缺少史料对照 history`);
      } else {
        const books = new Set();
        for (const h of f.history) {
          if (!nonEmpty(h?.book)) errors.push(`疑点 ${f.id} 的 history 缺少 book 书名`);
          else if (books.has(h.book)) errors.push(`疑点 ${f.id} 的 history 存在重复书名：${h.book}`);
          else books.add(h.book);
        }
      }
    });
  }
  if (scapegoatVersionCount < 1) {
    warnings.push('全卷缺少 scapegoat=true 版本，替罪羊结局将难以触发');
  }
  if (officialVersionCount < 2) {
    warnings.push('全卷 isOfficial=true 版本少于 2 个，曲笔定本结局将难以触发');
  }

  // 校验 NPC 的 confessFacts / secretUnlockFacts 引用
  if (Array.isArray(caseDef.npcs)) {
    for (const n of caseDef.npcs) {
      for (const fid of n?.confessFacts || []) {
        if (!allVersionIds.has(fid)) errors.push(`NPC ${n.id} 的 confessFacts 引用不存在的版本：${fid}`);
      }
      for (const fid of n?.secretUnlockFacts || []) {
        if (!allVersionIds.has(fid)) errors.push(`NPC ${n.id} 的 secretUnlockFacts 引用不存在的版本：${fid}`);
      }
    }
  }

  // 7) 5 种结局完整校验
  if (!caseDef.endings || typeof caseDef.endings !== 'object') {
    errors.push('缺少 endings 结局定义');
  } else {
    for (const endId of ENDING_IDS) {
      const e = caseDef.endings[endId];
      if (!e || !nonEmpty(e.stamp) || !nonEmpty(e.grade) || !nonEmpty(e.title) || !nonEmpty(e.body) || !nonEmpty(e.artKey)) {
        errors.push(`结局 endings.${endId} 缺少必填字段`);
      }
    }
  }

  // 8) 动态素材池白名单校验（若提供）
  if (pool) {
    const portraitSet = new Set(pool.portraits.map((x) => x.key));
    const slotSet = new Set(pool.timeSlots.map((x) => x.key));
    const openSet = new Set(pool.openingShots.map((x) => x.key));
    const evSet = new Set(pool.evidences.map((x) => x.key));
    const bgmSet = new Set(pool.bgmThemes.map((x) => x.key));
    for (const n of caseDef.npcs || []) {
      if (portraitSet.size > 0 && !portraitSet.has(n.portraitKey)) {
        errors.push(`NPC ${n.id} 的 portraitKey=${n.portraitKey} 不在动态素材池内`);
      }
    }
    for (const t of caseDef.timeSlots || []) {
      if (slotSet.size > 0 && !slotSet.has(t.artKey)) {
        errors.push(`时辰 ${t.label} 的 artKey=${t.artKey} 不在动态素材池内`);
      }
    }
    for (const o of caseDef.openingShots || []) {
      if (openSet.size > 0 && !openSet.has(o.artKey)) {
        errors.push(`开场分镜 artKey=${o.artKey} 不在动态素材池内`);
      }
    }
    for (const ev of caseDef.evidences || []) {
      if (evSet.size > 0 && !evSet.has(ev.artKey)) {
        errors.push(`物证 ${ev.id} 的 artKey=${ev.artKey} 不在动态素材池内`);
      }
    }
    if (bgmSet.size > 0 && !bgmSet.has(caseDef.bgmTheme)) {
      errors.push(`bgmTheme=${caseDef.bgmTheme} 不在动态素材池内`);
    }
  }

  // 9) 矛盾规则结构与环路校验（含零增音补充规则 bonusContradictions）
  const ruleIds = new Set();
  const rules = Array.isArray(caseDef.contradictions) ? caseDef.contradictions : [];
  const bonusRules = Array.isArray(caseDef.bonusContradictions) ? caseDef.bonusContradictions : [];
  const allRules = [...rules, ...bonusRules];
  if (rules.length < 5) {
    errors.push(`contradictions 至少需要 5 条矛盾规则（当前：${rules.length}）`);
  }
  const pairNoReqSeen = new Set();
  allRules.forEach((r, i) => {
    if (!nonEmpty(r?.id)) {
      errors.push(`contradictions[${i}] 缺少 id`);
      return;
    }
    if (ruleIds.has(r.id)) errors.push(`存在重复矛盾规则 id：${r.id}`);
    ruleIds.add(r.id);

    if (!Array.isArray(r.pair) || r.pair.length !== 2) {
      errors.push(`规则 ${r.id} 的 pair 必须包含 2 个卡片 id`);
    } else {
      const [a, b] = r.pair;
      if (a === b) errors.push(`规则 ${r.id} 的 pair 不能两张相同：${a}`);
      const aValid = slipById.has(a) || evIds.has(a);
      const bValid = slipById.has(b) || evIds.has(b);
      if (!aValid) errors.push(`规则 ${r.id} 引用了不存在的卡片：${a}`);
      if (!bValid) errors.push(`规则 ${r.id} 引用了不存在的卡片：${b}`);
      if (!slipById.has(a) && !slipById.has(b)) {
        errors.push(`规则 ${r.id} 的 pair 不能全部是物证卡`);
      }
      if (!r.requiresRules || r.requiresRules.length === 0) {
        const pairKey = [a, b].sort().join('|');
        if (pairNoReqSeen.has(pairKey)) {
          errors.push(`卡片组合 (${a}, ${b}) 存在多条无前置规则互相遮蔽`);
        }
        pairNoReqSeen.add(pairKey);
      }
    }

    if (Array.isArray(r.altPairs)) {
      for (const alt of r.altPairs) {
        const altPair = Array.isArray(alt) ? alt : alt?.pair;
        if (!Array.isArray(altPair) || altPair.length !== 2) {
          errors.push(`规则 ${r.id} 的 altPairs 存在非法条目`);
        } else {
          const [aa, bb] = altPair;
          if (aa === bb) errors.push(`规则 ${r.id} 的 altPairs 不能两张相同：${aa}`);
          if (!slipById.has(aa) && !evIds.has(aa)) errors.push(`规则 ${r.id} 的 altPairs 引用不存在的卡片：${aa}`);
          if (!slipById.has(bb) && !evIds.has(bb)) errors.push(`规则 ${r.id} 的 altPairs 引用不存在的卡片：${bb}`);
          if (!slipById.has(aa) && !slipById.has(bb)) {
            errors.push(`规则 ${r.id} 的 altPairs 不能全部是物证卡`);
          }
        }
        if (!Array.isArray(alt) && alt && typeof alt === 'object') {
          if (alt.dialogueOverride !== undefined && !nonEmpty(alt.dialogueOverride)) {
            errors.push(`规则 ${r.id} 的 altPairs.dialogueOverride 不能为空字符串`);
          }
          if (alt.coreFactsOverride !== undefined && !nonEmpty(alt.coreFactsOverride)) {
            errors.push(`规则 ${r.id} 的 altPairs.coreFactsOverride 不能为空字符串`);
          }
        }
      }
    }

    if (!npcIds.has(r.speakerNpcId)) {
      errors.push(`规则 ${r.id} 的 speakerNpcId 不存在：${r.speakerNpcId}`);
    }
    const revSlip = slipById.get(r.revisedSlipId);
    if (!revSlip) {
      errors.push(`规则 ${r.id} 的 revisedSlipId 不存在：${r.revisedSlipId}`);
    } else if (revSlip.npcId !== r.speakerNpcId) {
      errors.push(`规则 ${r.id} 的 revisedSlipId (${r.revisedSlipId}) 不属于发言人 ${r.speakerNpcId}`);
    }

    if (r.action !== 'REVISE_ALIBI' && r.action !== 'COUNTER_ACCUSE') {
      errors.push(`规则 ${r.id} 的 action 非法：${r.action}`);
    }
    if (r.action === 'COUNTER_ACCUSE') {
      if (!npcIds.has(r.accuseNpcId)) {
        errors.push(`规则 ${r.id} 为 COUNTER_ACCUSE 但缺少合法 accuseNpcId`);
      } else if (r.accuseNpcId === r.speakerNpcId) {
        errors.push(`规则 ${r.id} 的 accuseNpcId 不能指认自己 (${r.speakerNpcId})`);
      }
    }
    if (typeof r.crackDelta !== 'number' || r.crackDelta < 5 || r.crackDelta > 55) {
      errors.push(`规则 ${r.id} 的 crackDelta=${r.crackDelta} 不在合理范围 (5..55)`);
    }
    if (!nonEmpty(r.newSummary) || !nonEmpty(r.newText) || !nonEmpty(r.fallbackDialogue) || !nonEmpty(r.note)) {
      errors.push(`规则 ${r.id} 缺少 newSummary/newText/fallbackDialogue/note`);
    }
    for (const fid of r.unlockFacts || []) {
      if (!allVersionIds.has(fid)) {
        errors.push(`规则 ${r.id} 的 unlockFacts 引用不存在的版本：${fid}`);
      }
    }
  });

  // 校验 requiresRules 存在性与无环（含 altPairs 与 bonusContradictions 中的前置规则）
  for (const r of allRules) {
    for (const req of r?.requiresRules || []) {
      if (!ruleIds.has(req)) {
        errors.push(`规则 ${r.id} 的前置依赖 requiresRules 引用不存在的规则：${req}`);
      }
    }
    for (const alt of r?.altPairs || []) {
      if (!Array.isArray(alt) && Array.isArray(alt?.requiresRules)) {
        for (const req of alt.requiresRules) {
          if (!ruleIds.has(req)) {
            errors.push(`规则 ${r.id} 的 altPairs.requiresRules 引用不存在的规则：${req}`);
          } else if (req === r.id) {
            errors.push(`规则 ${r.id} 的 altPairs.requiresRules 不能引用自身`);
          }
        }
      }
    }
  }
  const cycle = detectRuleCycle(allRules);
  if (cycle) {
    errors.push(`contradictions 存在循环依赖环路（死局）：${cycle.join(' -> ')}`);
  }

  // 校验三至五阶（difficultyTier >= 3）须至少包含 1 组「同卡改口后才产生新破绽」连锁反应
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const sameCardCascades = [];
  for (const r2 of rules) {
    if (!Array.isArray(r2?.requiresRules) || r2.requiresRules.length === 0 || !Array.isArray(r2?.pair)) continue;
    for (const reqId of r2.requiresRules) {
      const r1 = ruleById.get(reqId);
      if (!r1 || r1.id === r2.id || !nonEmpty(r1.revisedSlipId)) continue;
      const targetSlip = slipById.get(r1.revisedSlipId);
      if (targetSlip && r2.pair.includes(r1.revisedSlipId) && r1.newText !== targetSlip.originalText) {
        sameCardCascades.push({
          preRuleId: r1.id,
          revisedSlipId: r1.revisedSlipId,
          cascadeRuleId: r2.id,
        });
      }
    }
  }
  if ((caseDef.difficultyTier ?? 1) >= 3 && sameCardCascades.length === 0) {
    errors.push(
      `三至五阶卷宗（difficultyTier=${caseDef.difficultyTier}）必须至少包含 1 组「同卡改口后才产生新破绽」连锁反应（须存在 R1 与 R2 满足 R2.requiresRules 包含 R1.id 且 R2.pair 包含 R1.revisedSlipId）`
    );
  }

  // 若前置结构就有严重缺失，跳过仿真
  const metrics = {
    ...emptyMetrics,
    npcCount: caseDef.npcs?.length ?? 0,
    slipCount: caseDef.slips?.length ?? 0,
    evidenceCount: caseDef.evidences?.length ?? 0,
    ruleCount: rules.length,
    factCount: caseDef.facts?.length ?? 0,
    lockedSlipIds: (caseDef.slips || []).filter((s) => s.locked).map((s) => s.id),
    sameCardCascades,
  };

  if (errors.length > 0) {
    return { valid: false, errors, warnings, metrics };
  }

  // 10) starterPair 校验
  const initialSim = createSimState(caseDef);
  if (Array.isArray(caseDef.starterPair) && caseDef.starterPair.length === 2) {
    const [sa, sb] = caseDef.starterPair;
    const hitRule = rules.find(
      (r) =>
        ((r.pair[0] === sa && r.pair[1] === sb) || (r.pair[0] === sb && r.pair[1] === sa)) &&
        isRuleAvailable(caseDef, initialSim, r)
    );
    metrics.starterPairHits = Boolean(hitRule);
    if (!hitRule) {
      errors.push(`starterPair [${sa}, ${sb}] 开局无法直接触发任何无前置矛盾规则`);
    }
  } else {
    warnings.push('缺少 starterPair 新手开局推荐组');
  }

  // 11) 前向状态机可达性 + BFS 最短破案步数搜索（彻底防死局）
  const truthIds = [...truthVersionByFact.values()];
  const hasAllTruths = (sim) => truthIds.every((tid) => sim.unlockedFacts.has(tid));

  const ruleIndex = new Map(rules.map((r, i) => [r.id, i]));
  const reachableRuleSet = new Set();
  const everUnlockedSlips = new Set();
  const everUnlockedTruths = new Set();

  let minStepsToAllTruths = hasAllTruths(initialSim) ? 0 : null;

  // 状态去重键：已击穿规则 + 已触发假改口规则的 bitmask 组合
  const visited = new Set(['0:0']);
  const queue = [{ sim: initialSim, usedMask: 0, bluffMask: 0, steps: 0 }];
  const MAX_STATES = 8000;
  let head = 0;

  while (head < queue.length && visited.size <= MAX_STATES) {
    const { sim, usedMask, bluffMask, steps } = queue[head++];
    for (const r of rules) {
      if (!isRuleAvailable(caseDef, sim, r)) continue;
      const bit = 1 << (ruleIndex.get(r.id) || 0);
      const { sim: nextSim, outcome, stepCost } = applySimRule(sim, r, tierRules);
      if (outcome === 'bluff_hold') continue;

      const nextUsedMask = outcome === 'hit' ? usedMask | bit : usedMask;
      const nextBluffMask = outcome === 'bluff' ? bluffMask | bit : bluffMask;
      if (outcome === 'hit') reachableRuleSet.add(r.id);

      const nextSteps = steps + stepCost;
      if (nextSteps > caseDef.candles) continue;

      const key = `${nextUsedMask}:${nextBluffMask}`;
      if (visited.has(key)) continue;

      for (const lid of metrics.lockedSlipIds) {
        if (!nextSim.lockedSlips.has(lid)) everUnlockedSlips.add(lid);
      }
      for (const tid of truthIds) {
        if (nextSim.unlockedFacts.has(tid)) everUnlockedTruths.add(tid);
      }
      if (hasAllTruths(nextSim) && (minStepsToAllTruths === null || nextSteps < minStepsToAllTruths)) {
        minStepsToAllTruths = nextSteps;
      }

      visited.add(key);
      if (nextSteps < caseDef.candles) {
        queue.push({ sim: nextSim, usedMask: nextUsedMask, bluffMask: nextBluffMask, steps: nextSteps });
      }
    }
  }

  metrics.reachableRuleIds = [...reachableRuleSet];
  metrics.reachableTruthIds = [...everUnlockedTruths];
  metrics.unlockableSlipIds = [...everUnlockedSlips];
  metrics.minStepsToAllTruths = minStepsToAllTruths;

  // 检查是否所有疑点真相均可查实
  for (const [fid, tid] of truthVersionByFact.entries()) {
    if (!everUnlockedTruths.has(tid)) {
      metrics.missingTruthFactIds.push(fid);
      errors.push(`死局拦截：疑点 ${fid} 的真相版本 ${tid} 在全图可达路径中无法解锁`);
    }
  }

  // 检查是否所有锁卡均可解锁
  for (const lid of metrics.lockedSlipIds) {
    if (!everUnlockedSlips.has(lid)) {
      errors.push(`死局拦截：锁定密档 ${lid} 无法通过同伙反咬压低口风至 <=${tierRules.secretUnlockAt} 解锁`);
    }
  }

  // 检查是否存在完全无法触发的死规则
  for (const r of rules) {
    if (!reachableRuleSet.has(r.id)) {
      errors.push(`死局拦截：矛盾规则 ${r.id} 永远不可达（前置链或锁卡阻塞）`);
    }
  }

  // 检查最短破案步数是否超出烛火上限
  if (minStepsToAllTruths === null) {
    errors.push(`死局拦截：在 ${caseDef.candles} 支烛火预算内无法查清全部 4 条真相`);
  } else if (minStepsToAllTruths > caseDef.candles) {
    errors.push(`死局拦截：查清全部真相最少需要 ${minStepsToAllTruths} 步，超出烛火上限 ${caseDef.candles}`);
  } else if (minStepsToAllTruths > caseDef.candles - 1) {
    warnings.push(`容错偏紧：查清全案最少需 ${minStepsToAllTruths} 步（烛火 ${caseDef.candles}）`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    metrics,
  };
}
