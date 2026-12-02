/**
 * 《罗生门》动态素材池核心（100% 零硬编码、跨前端/Node/EdgeOne 共用）
 * 自动汇总传入的 PLAYABLE_CASES 集合及未来新增卷宗的全部人物四表情立绘、关联人物、时辰场景、
 * 开场分镜、物证图、结局插画、场景底图与 Lyria 配乐主题。
 */

const SAFE_KEY_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const ENDING_IDS = ['truth', 'curved', 'scapegoat', 'sealed', 'partial'];

export function isSafeAssetKey(key) {
  return typeof key === 'string' && SAFE_KEY_RE.test(key);
}

function pushUnique(list, seen, entry) {
  if (!entry || !isSafeAssetKey(entry.key) || seen.has(entry.key)) return;
  seen.add(entry.key);
  list.push({
    key: entry.key,
    label: String(entry.label || entry.key).slice(0, 48),
    hint: String(entry.hint || '').slice(0, 96),
    sourceCaseId: String(entry.sourceCaseId || '').slice(0, 48),
  });
}

/**
 * 动态扫描任意 CaseDefinition 列表，聚合去重生成完整素材池。
 * 只要新卷宗接入 PLAYABLE_CASES，此函数自动吸纳其全部立绘、场景、物证、结局与配乐。
 */
export function buildAssetPoolFromCases(cases = []) {
  const list = Array.isArray(cases) ? cases : Object.values(cases || {});
  const pool = {
    portraits: [],
    relatedPortraits: [],
    timeSlots: [],
    openingShots: [],
    evidences: [],
    endings: {
      truth: [],
      curved: [],
      scapegoat: [],
      sealed: [],
      partial: [],
    },
    backdrops: [],
    bgmThemes: [],
    sourceCaseIds: [],
  };

  const seen = {
    portraits: new Set(),
    relatedPortraits: new Set(),
    timeSlots: new Set(),
    openingShots: new Set(),
    evidences: new Set(),
    endings: Object.fromEntries(ENDING_IDS.map((id) => [id, new Set()])),
    backdrops: new Set(),
    bgmThemes: new Set(),
    sourceCaseIds: new Set(),
  };

  for (const c of list) {
    if (!c || typeof c !== 'object') continue;
    const cid = String(c.id || '');
    if (cid && !seen.sourceCaseIds.has(cid)) {
      seen.sourceCaseIds.add(cid);
      pool.sourceCaseIds.push(cid);
    }

    if (Array.isArray(c.npcs)) {
      for (const n of c.npcs) {
        pushUnique(pool.portraits, seen.portraits, {
          key: n?.portraitKey,
          label: `${n?.title || ''}${n?.name ? `·${n.name}` : ''}`.replace(/^·/, ''),
          hint: n?.shortDesc || '',
          sourceCaseId: cid,
        });
      }
    }

    if (Array.isArray(c.relatedFigures)) {
      for (const fig of c.relatedFigures) {
        pushUnique(pool.relatedPortraits, seen.relatedPortraits, {
          key: fig?.portraitKey,
          label: `${fig?.title || ''}${fig?.name ? `·${fig.name}` : ''}`.replace(/^·/, ''),
          hint: fig?.relationTag || fig?.bio || '',
          sourceCaseId: cid,
        });
      }
    }

    if (Array.isArray(c.timeSlots)) {
      for (const slot of c.timeSlots) {
        pushUnique(pool.timeSlots, seen.timeSlots, {
          key: slot?.artKey,
          label: slot?.caption || slot?.label || slot?.artKey,
          hint: `${c.title || ''}·${slot?.label || ''}`,
          sourceCaseId: cid,
        });
      }
    }

    if (Array.isArray(c.openingShots)) {
      for (const shot of c.openingShots) {
        pushUnique(pool.openingShots, seen.openingShots, {
          key: shot?.artKey,
          label: `${c.title || ''}开场`,
          hint: shot?.caption || '',
          sourceCaseId: cid,
        });
      }
    }

    if (Array.isArray(c.evidences)) {
      for (const ev of c.evidences) {
        pushUnique(pool.evidences, seen.evidences, {
          key: ev?.artKey,
          label: ev?.title || ev?.artKey,
          hint: ev?.shortLabel || ev?.detail || '',
          sourceCaseId: cid,
        });
      }
    }

    if (c.endings && typeof c.endings === 'object') {
      for (const endId of ENDING_IDS) {
        const end = c.endings[endId];
        if (!end) continue;
        pushUnique(pool.endings[endId], seen.endings[endId], {
          key: end.artKey,
          label: end.grade || end.title || end.artKey,
          hint: end.title || '',
          sourceCaseId: cid,
        });
      }
    }

    if (isSafeAssetKey(c.backdropKey)) {
      pushUnique(pool.backdrops, seen.backdrops, {
        key: c.backdropKey,
        label: `${c.title || ''}主景`,
        hint: c.eraLine || '',
        sourceCaseId: cid,
      });
    }
    if (Array.isArray(c.openingShots) && c.openingShots[0]?.artKey) {
      pushUnique(pool.backdrops, seen.backdrops, {
        key: c.openingShots[0].artKey,
        label: `${c.title || ''}卷首`,
        hint: c.eraLine || '',
        sourceCaseId: cid,
      });
    }

    if (isSafeAssetKey(c.bgmTheme)) {
      pushUnique(pool.bgmThemes, seen.bgmThemes, {
        key: c.bgmTheme,
        label: c.bgmTheme,
        hint: `${c.title || ''}（${c.eraLine || ''}）`,
        sourceCaseId: cid,
      });
    }
  }

  return pool;
}

/** 清洗并白名单校验外部传入的素材池（防止路径穿越、非法键与过长字符串） */
export function sanitizeAssetPool(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cleanList = (arr, limit = 80) => {
    const out = [];
    const seen = new Set();
    if (!Array.isArray(arr)) return out;
    for (const item of arr) {
      if (out.length >= limit) break;
      const entry = typeof item === 'string' ? { key: item } : item;
      pushUnique(out, seen, entry);
    }
    return out;
  };

  const endings = {};
  for (const id of ENDING_IDS) {
    endings[id] = cleanList(raw.endings?.[id], 30);
  }

  const pool = {
    portraits: cleanList(raw.portraits, 60),
    relatedPortraits: cleanList(raw.relatedPortraits, 60),
    timeSlots: cleanList(raw.timeSlots, 60),
    openingShots: cleanList(raw.openingShots, 60),
    evidences: cleanList(raw.evidences, 60),
    endings,
    backdrops: cleanList(raw.backdrops, 40),
    bgmThemes: cleanList(raw.bgmThemes, 20),
    sourceCaseIds: Array.isArray(raw.sourceCaseIds)
      ? raw.sourceCaseIds.filter((x) => isSafeAssetKey(x)).slice(0, 40)
      : [],
  };

  if (
    pool.portraits.length === 0 ||
    pool.timeSlots.length === 0 ||
    pool.evidences.length === 0 ||
    pool.openingShots.length === 0
  ) {
    return null;
  }
  return pool;
}

/** 将动态素材池压缩成给大模型的精选清单，帮助模型按角色气质/场景气氛自动选图 */
export function summarizeAssetPoolForPrompt(pool) {
  const fmt = (items) => items.map((x) => `${x.key}(${x.label}${x.hint ? `:${x.hint.slice(0, 24)}` : ''})`).join(' | ');
  const endLines = ENDING_IDS.map((id) => `  - ${id}: ${(pool.endings?.[id] || []).map((x) => x.key).join(', ')}`).join('\n');
  return [
    `可用人物四表情立绘 portraitKey（必须为3位证人选3个互不重复的key）：${fmt(pool.portraits)}`,
    pool.relatedPortraits.length
      ? `可用关联人物画像 relatedPortraitKey：${fmt(pool.relatedPortraits)}`
      : '',
    `可用时辰场景 timeSlot artKey（为4个时辰选4个互不重复的key）：${fmt(pool.timeSlots)}`,
    `可用开场分镜 openingShot artKey（为3幕开场选3个互不重复的key）：${fmt(pool.openingShots)}`,
    `可用物证图 evidence artKey（为3张物证选3个互不重复的key）：${fmt(pool.evidences)}`,
    `可用场景底图 backdropKey：${pool.backdrops.map((x) => x.key).join(', ')}`,
    `可用专属器乐配乐 bgmTheme：${fmt(pool.bgmThemes)}`,
    `可用结局插画 endings artKey：\n${endLines}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function pickUniqueKey(preferred, poolItems, usedSet, fallbackOffset = 0) {
  const validKeys = poolItems.map((x) => x.key);
  if (validKeys.length === 0) return preferred || '';
  if (isSafeAssetKey(preferred) && validKeys.includes(preferred) && !usedSet.has(preferred)) {
    usedSet.add(preferred);
    return preferred;
  }
  const available = validKeys.filter((k) => !usedSet.has(k));
  if (available.length > 0) {
    const picked = available[fallbackOffset % available.length];
    usedSet.add(picked);
    return picked;
  }
  return validKeys[fallbackOffset % validKeys.length];
}

/**
 * 确定性素材绑定与去重修正：
 * 保证生成的卷宗 100% 落在动态素材池合法白名单内，且人物不撞脸、物证不重图、开场/时辰不重复键。
 */
export function bindCaseAssets(caseDef, pool) {
  if (!caseDef || !pool) return caseDef;
  const clone = structuredClone(caseDef);

  // 1) 三位受审证人：互不重复的四表情立绘
  const usedPortraits = new Set();
  if (Array.isArray(clone.npcs)) {
    clone.npcs = clone.npcs.map((n, idx) => ({
      ...n,
      portraitKey: pickUniqueKey(n?.portraitKey, pool.portraits, usedPortraits, idx),
    }));
  }

  // 2) 关联人物：优先使用关联人物静态半身像，不足时回退立绘
  const relCandidates = pool.relatedPortraits.length > 0 ? pool.relatedPortraits : pool.portraits;
  const usedRel = new Set();
  if (Array.isArray(clone.relatedFigures)) {
    clone.relatedFigures = clone.relatedFigures.slice(0, 4).map((fig, idx) => ({
      ...fig,
      portraitKey: pickUniqueKey(fig?.portraitKey, relCandidates, usedRel, idx),
    }));
  }

  // 3) 4 个时辰场景：尽量互不重复
  const usedSlots = new Set();
  if (Array.isArray(clone.timeSlots)) {
    clone.timeSlots = clone.timeSlots.map((slot, idx) => ({
      ...slot,
      artKey: pickUniqueKey(slot?.artKey, pool.timeSlots, usedSlots, idx),
    }));
  }

  // 4) 3 幕开场分镜：必须互不重复（OpeningCinematic 以 artKey 作为 React key）
  const usedOpen = new Set();
  if (Array.isArray(clone.openingShots)) {
    clone.openingShots = clone.openingShots.map((shot, idx) => ({
      ...shot,
      artKey: pickUniqueKey(shot?.artKey, pool.openingShots, usedOpen, idx),
    }));
  }

  // 5) 3 张物证图：互不重复
  const usedEv = new Set();
  if (Array.isArray(clone.evidences)) {
    clone.evidences = clone.evidences.map((ev, idx) => ({
      ...ev,
      artKey: pickUniqueKey(ev?.artKey, pool.evidences, usedEv, idx),
    }));
  }

  // 6) 5 种结局插画：按结局类型优先匹配对应组，空组回退全部结局池
  const allEndingItems = ENDING_IDS.flatMap((id) => pool.endings?.[id] || []);
  if (clone.endings && typeof clone.endings === 'object') {
    for (let i = 0; i < ENDING_IDS.length; i++) {
      const endId = ENDING_IDS[i];
      if (!clone.endings[endId]) continue;
      const group = pool.endings?.[endId]?.length ? pool.endings[endId] : allEndingItems;
      const validKeys = group.map((x) => x.key);
      const pref = clone.endings[endId].artKey;
      clone.endings[endId] = {
        ...clone.endings[endId],
        artKey:
          isSafeAssetKey(pref) && validKeys.includes(pref)
            ? pref
            : validKeys[i % Math.max(1, validKeys.length)] || pref,
      };
    }
  }

  // 7) 场景底图与配乐主题
  const backdropPool = pool.backdrops.length > 0 ? pool.backdrops : pool.openingShots;
  const validBackdrops = backdropPool.map((x) => x.key);
  if (!isSafeAssetKey(clone.backdropKey) || !validBackdrops.includes(clone.backdropKey)) {
    clone.backdropKey = clone.openingShots?.[0]?.artKey || validBackdrops[0] || '';
  }

  const validBgms = pool.bgmThemes.map((x) => x.key);
  if (!isSafeAssetKey(clone.bgmTheme) || !validBgms.includes(clone.bgmTheme)) {
    clone.bgmTheme = validBgms[0] || 'snow-palace';
  }

  return clone;
}
