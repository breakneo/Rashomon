import type { ClashCutscene, GameState } from './types';

export type InterjectTone = 'angry' | 'panic' | 'scoff';

export interface CrosstalkEvent {
  npcId: string;
  npcName: string;
  portraitKey: string;
  mood: 'calm' | 'guarded' | 'sweating' | 'broken';
  tone: InterjectTone;
  line: string;
}

const ANGRY_LINES = [
  '血口喷人！休往我身上泼脏水！',
  '胡说八道！当日分明是你做主！',
  '好个倒打一耙，你敢对天发誓？',
  '少在这里攀咬同僚，自己交代！',
];

const PANIC_CONFESS_LINES = [
  '住口！你疯了不成，连这都吐？',
  '闭嘴！莫要胡言乱语牵连旁人！',
  '完了……他竟全盘抖出来了！',
];

const PANIC_SECRET_LINES = [
  '你竟连袖中密档都交出去了！',
  '混账！这桩隐秘怎可轻示外人！',
  '糟了，他已自保反水……',
];

const BLUFF_SIDE_EYE_LINES = [
  '哼，倒真会替自己寻借口。',
  '且看他这套说辞能撑几时。',
  '滴水不漏？未必人人都信。',
];

const GUARDED_SCOFF_LINES = [
  '哼，此事与我干系全无。',
  '自己圆不上话，莫拉旁人垫背。',
  '大人明察，这等纰漏与我无涉。',
];

const SWEATING_WORRY_LINES = [
  '这把火……可别烧到我头上来。',
  '他口风已松，我得稳住神色……',
  '大人切莫听信一面之词！',
];

const MISS_SCOFF_LINES = [
  '风马牛不相及，徒费一夜烛火。',
  '大人何苦拿不相干的旧事发难？',
  '此问失了准星，莫怪无人应承。',
];

function pickLine(pool: string[], seed: number): string {
  return pool[Math.abs(seed) % pool.length];
}

/**
 * 零增音「三方插嘴互咬」生成器：
 * 根据本轮对质结果（反咬、招供、撬出密档、戳穿、假改口、问偏）生成旁听 NPC 的 ≤14 字极短反应气泡与音效基调。
 * 绝不剧透未解锁真相，不占用 50 条预录语音额度。
 */
export function buildCrosstalk(state: GameState, cut: ClashCutscene | null): CrosstalkEvent | null {
  if (!cut) return null;
  if (cut.outcome === 'repeat' || cut.outcome === 'locked') return null;

  const others = state.npcs.filter((n) => n.id !== cut.speakerNpcId);
  if (others.length === 0) return null;
  const seed = state.turn * 13 + cut.dialogue.length + state.usedRuleIds.length * 7;

  // 1. 当面反咬：被指认的同伙第一时间暴怒插嘴
  if (cut.accusedNpcId) {
    const accused = state.npcs.find((n) => n.id === cut.accusedNpcId);
    if (accused) {
      return {
        npcId: accused.id,
        npcName: accused.name,
        portraitKey: accused.portraitKey,
        mood: accused.mood,
        tone: 'angry',
        line: pickLine(ANGRY_LINES, seed),
      };
    }
  }

  // 2. 有人招供：尚未招供的同伙惊慌喝止
  if (cut.confessedNpcId) {
    const watcher = others.find((n) => !n.confessed) ?? others[0];
    return {
      npcId: watcher.id,
      npcName: watcher.name,
      portraitKey: watcher.portraitKey,
      mood: watcher.mood,
      tone: 'panic',
      line: pickLine(PANIC_CONFESS_LINES, seed),
    };
  }

  // 3. 有人交出锁档密证：另一人惊惶侧目
  if (cut.unlockedSecretNpcId) {
    const watcher = state.npcs.find((n) => n.id !== cut.unlockedSecretNpcId) ?? others[0];
    return {
      npcId: watcher.id,
      npcName: watcher.name,
      portraitKey: watcher.portraitKey,
      mood: watcher.mood,
      tone: 'panic',
      line: pickLine(PANIC_SECRET_LINES, seed),
    };
  }

  // 4. 路线 B 假改口：克制旁观（绝不剧透其正在圆谎）
  if (cut.outcome === 'bluff' || cut.outcome === 'bluff_hold') {
    const watcher = others[seed % others.length];
    return {
      npcId: watcher.id,
      npcName: watcher.name,
      portraitKey: watcher.portraitKey,
      mood: watcher.mood,
      tone: 'scoff',
      line: pickLine(BLUFF_SIDE_EYE_LINES, seed),
    };
  }

  // 5. 常规命中戳穿：按旁观者口风/破绽区分冷笑割席或心虚发慌
  if (cut.outcome === 'hit') {
    const sorted = [...others].sort((a, b) => b.crack - a.crack);
    const anxious = sorted[0];
    if (anxious.crack >= 40 || anxious.guard <= 45) {
      return {
        npcId: anxious.id,
        npcName: anxious.name,
        portraitKey: anxious.portraitKey,
        mood: anxious.mood,
        tone: 'panic',
        line: pickLine(SWEATING_WORRY_LINES, seed),
      };
    }
    const cold = others[seed % others.length];
    return {
      npcId: cold.id,
      npcName: cold.name,
      portraitKey: cold.portraitKey,
      mood: cold.mood,
      tone: 'scoff',
      line: pickLine(GUARDED_SCOFF_LINES, seed),
    };
  }

  // 6. 问非所问：高口风旁观者冷嘲
  if (cut.outcome === 'miss') {
    const highGuard = [...others].sort((a, b) => b.guard - a.guard)[0];
    return {
      npcId: highGuard.id,
      npcName: highGuard.name,
      portraitKey: highGuard.portraitKey,
      mood: highGuard.mood,
      tone: 'scoff',
      line: pickLine(MISS_SCOFF_LINES, seed),
    };
  }

  return null;
}
