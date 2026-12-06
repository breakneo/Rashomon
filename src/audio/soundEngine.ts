/**
 * 《罗生门》古风配乐与音效引擎（零外链素材、零版权风险）
 * - 古琴：Karplus-Strong 物理建模拨弦（1.8s 轻量预渲染缓存），带真实吟猱与衰减
 * - 箫：正弦基频 + 颤音 + 复用共享白噪声缓冲
 * - 空间：超轻量立体声双延迟残响（替代重型长卷积，防止移动端音频线程卡顿）
 * - 调度：硬件音频时钟 Lookahead 调度 + 自动断开已结束节点 + 切后台自动暂停
 */

import type { BgmTheme } from '../engine/types';

export type BgmCue = 'opening' | 'play' | 'ending';

// D 羽调五声音阶（北宋雪夜古琴孤箫：D F G A C）+ E 商/G 徵江南音阶（明代无锡细雨琵琶竹笛：E G A B D）
const N = {
  D2: 73.42, E2: 82.41, G2: 98.0, A2: 110.0, B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99,
};

type Step = { qin?: number[]; pipa?: number[]; xiao?: number; dizi?: number; bass?: number; clapper?: boolean } | null;

const THEME_CUES: Record<BgmTheme, Record<BgmCue, { beatMs: number; steps: Step[] }>> = {
  'snow-palace': {
    opening: {
      beatMs: 900,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { qin: [N.D4] }, null, { qin: [N.C4] }, null, null,
        { bass: N.A2, xiao: N.A4 }, null, null, { qin: [N.G3] }, null, null, { qin: [N.F3, N.D4] }, null,
      ],
    },
    play: {
      beatMs: 620,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, { qin: [N.G4] }, null, { qin: [N.A4] }, { qin: [N.G4] }, null,
        { bass: N.A2, qin: [N.F4] }, null, { qin: [N.D4] }, null, { qin: [N.C4] }, { qin: [N.D4] }, null, null,
        { bass: N.D2, xiao: N.A4 }, null, null, { qin: [N.C5] }, null, { qin: [N.A4] }, null, { qin: [N.G4] },
        { bass: N.C3, qin: [N.F4] }, null, { qin: [N.G4] }, null, { qin: [N.D4], xiao: N.D5 }, null, null, null,
      ],
    },
    ending: {
      beatMs: 1000,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.F4 }, null, null, { qin: [N.C4] }, null, null,
        { bass: N.G3, qin: [N.G3, N.D4] }, null, { xiao: N.A4 }, null, null, { qin: [N.F4] }, { qin: [N.D4] }, null,
      ],
    },
  },
  // 卷宗贰《十五贯》：江南细雨评弹琵琶 + 竹笛 + 夜间打更梆子
  'rain-alley': {
    opening: {
      beatMs: 760,
      steps: [
        { bass: N.E2, pipa: [N.E4, N.B4] }, null, { pipa: [N.D4] }, null, { dizi: N.E5 }, null, { pipa: [N.B3, N.G4] }, null,
        { bass: N.G2, pipa: [N.A4] }, { pipa: [N.G4] }, null, { clapper: true }, { bass: N.B2, pipa: [N.E4] }, null, { dizi: N.D5 }, null,
      ],
    },
    play: {
      beatMs: 490,
      steps: [
        { bass: N.E2, pipa: [N.E4] }, { pipa: [N.G4] }, { pipa: [N.B4] }, null, { pipa: [N.A4] }, { pipa: [N.G4] }, { pipa: [N.E4] }, { clapper: true },
        { bass: N.G2, pipa: [N.D4] }, null, { pipa: [N.E4, N.G4] }, { pipa: [N.A4] }, null, { dizi: N.B4 }, null, null,
        { bass: N.A2, pipa: [N.A4] }, { pipa: [N.B4] }, { pipa: [N.D5] }, null, { pipa: [N.B4] }, { pipa: [N.A4] }, { pipa: [N.G4] }, null,
        { bass: N.B2, pipa: [N.G4], dizi: N.E5 }, null, { pipa: [N.E4] }, { pipa: [N.D4] }, { pipa: [N.E4] }, null, { clapper: true }, null,
      ],
    },
    ending: {
      beatMs: 880,
      steps: [
        { bass: N.G2, pipa: [N.G4, N.B4] }, null, { dizi: N.D5 }, null, { pipa: [N.E4] }, null, { pipa: [N.D4] }, null,
        { bass: N.E2, pipa: [N.E4, N.G4] }, null, { dizi: N.B4 }, null, null, { pipa: [N.A4] }, { pipa: [N.G4] }, null,
      ],
    },
  },
  'court-mist': {
    opening: {
      beatMs: 860,
      steps: [
        { bass: N.A2, qin: [N.A3, N.E4] }, null, null, { qin: [N.G4] }, null, { xiao: N.E4 }, null, null,
      ],
    },
    play: {
      beatMs: 580,
      steps: [
        { bass: N.A2, qin: [N.A4] }, null, { qin: [N.G4] }, { qin: [N.E4] }, null, { qin: [N.D4] }, { xiao: N.A4 }, null,
      ],
    },
    ending: {
      beatMs: 960,
      steps: [
        { bass: N.A2, qin: [N.A3, N.E4] }, null, { xiao: N.G4 }, null, { qin: [N.E4] }, null, null, null,
      ],
    },
  },
  // 卷宗肆《沙丘之谋》：大秦肃杀编钟厚弦与长风孤埙氛围兜底
  'qin-desert': {
    opening: {
      beatMs: 920,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { qin: [N.E4] }, null, { xiao: N.D4 }, null, null,
      ],
    },
    play: {
      beatMs: 600,
      steps: [
        { bass: N.D2, qin: [N.A3, N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null,
      ],
    },
    ending: {
      beatMs: 980,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { xiao: N.F4 }, null, { qin: [N.D4] }, null, null, null,
      ],
    },
  },
  // 卷宗伍《玄武门密档》：初唐长安太极宫北门拂晓（雄浑琵琶 + 苍凉古琴 + 远鼓）
  'changan-dawn': {
    opening: {
      beatMs: 800,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { pipa: [N.D4] }, null, { xiao: N.A4 }, null, { qin: [N.G3] }, null,
        { bass: N.A2, pipa: [N.A4] }, null, { qin: [N.F4] }, null, { bass: N.D2, qin: [N.D4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 540,
      steps: [
        { bass: N.D2, pipa: [N.D4] }, null, { pipa: [N.F4] }, { pipa: [N.A4] }, null, { qin: [N.G4] }, { pipa: [N.F4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.D4] }, null, { xiao: N.A4 }, null, { qin: [N.C4] }, null,
      ],
    },
    ending: {
      beatMs: 940,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.G4 }, null, { qin: [N.F4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 卷宗陆《甘露之变》：晚唐长安冬夜肃杀大明宫（琵琶急弦 + 孤箫 + 沉郁古琴）
  'tang-palace': {
    opening: {
      beatMs: 840,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { pipa: [N.E4] }, null, { xiao: N.B4 }, null, { qin: [N.G3, N.D4] }, null,
      ],
    },
    play: {
      beatMs: 560,
      steps: [
        { bass: N.E2, pipa: [N.E4] }, null, { pipa: [N.G4] }, { qin: [N.B4] }, null, { pipa: [N.A4] }, { xiao: N.E5 }, null,
        { bass: N.D2, qin: [N.D4] }, null, { pipa: [N.E4] }, null, { qin: [N.B3] }, { pipa: [N.D4] }, null, null,
      ],
    },
    ending: {
      beatMs: 940,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { xiao: N.G4 }, null, { qin: [N.D4] }, null, { xiao: N.E4 }, null,
      ],
    },
  },
  // 卷宗柒《风波亭狱案》：南宋临安除夕风雪、悲壮古琴 + 孤箫 + 沉郁低音
  fengboting: {
    opening: {
      beatMs: 920,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, { qin: [N.C4] }, null,
      ],
    },
    play: {
      beatMs: 640,
      steps: [
        { bass: N.D2, qin: [N.A3, N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.D4] }, { xiao: N.A4 }, null,
      ],
    },
    ending: {
      beatMs: 1020,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 卷宗捌《两淮盐引泄密案》：乾隆盛夏扬州丝竹琵琶 + 沉郁古琴 + 暗涌低音
  'lianghuai-salt': {
    opening: {
      beatMs: 820,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { pipa: [N.E4] }, null, { dizi: N.B4 }, null, { pipa: [N.G4] }, null,
        { bass: N.A2, qin: [N.A3, N.E4] }, null, { pipa: [N.D4] }, null, { xiao: N.E4 }, null, null, null,
      ],
    },
    play: {
      beatMs: 560,
      steps: [
        { bass: N.E2, pipa: [N.E4] }, null, { pipa: [N.G4] }, { qin: [N.A4] }, null, { pipa: [N.B4] }, { qin: [N.G4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.D4] }, { dizi: N.E5 }, null, { qin: [N.B3] }, { clapper: true }, null,
      ],
    },
    ending: {
      beatMs: 960,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { xiao: N.G4 }, null, { pipa: [N.E4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 卷宗玖《东海孝妇案》：西汉东海郡六月亢旱、古朴古琴 + 沉郁孤埙/箫意境程序化兜底
  'donghai-drought': {
    opening: {
      beatMs: 940,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.E4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.D4 }, null, { qin: [N.C4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 650,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.E4] }, null, { bass: N.G2, qin: [N.G4] }, null, { xiao: N.E4 }, null,
        { bass: N.A2, qin: [N.A4] }, null, { qin: [N.G4] }, { qin: [N.E4] }, null, { qin: [N.D4] }, { xiao: N.A4 }, null,
      ],
    },
    ending: {
      beatMs: 1040,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.G4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.E4] }, null,
      ],
    },
  },
  // 卷宗拾《诚意伯毒药案》：明初南京早春江南烟雨、孤箫竹笛 + 低沉古琴
  'jinling-rain': {
    opening: {
      beatMs: 880,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { xiao: N.B4 }, null, { qin: [N.G3, N.D4] }, null, { dizi: N.E5 }, null,
      ],
    },
    play: {
      beatMs: 600,
      steps: [
        { bass: N.E2, qin: [N.E4] }, null, { qin: [N.G4] }, { qin: [N.A4] }, null, { xiao: N.B4 }, { qin: [N.G4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { qin: [N.D4] }, null, { dizi: N.A4 }, { qin: [N.E4] }, null, null,
      ],
    },
    ending: {
      beatMs: 960,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { xiao: N.G4 }, null, { bass: N.A2, qin: [N.A3, N.E4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 《东市斩晁错案》：西汉关中长安正月风雪、苍凉编钟古琴 + 孤箫低沉风声程序化兜底
  'chaocuo-snow': {
    opening: {
      beatMs: 920,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.D4 }, null, { qin: [N.C4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 620,
      steps: [
        { bass: N.D2, qin: [N.A3, N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.D4] }, null, { qin: [N.C4] }, { xiao: N.D5 }, null,
      ],
    },
    ending: {
      beatMs: 1000,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 易鼎秘档《景龙毒饼案》：盛唐盛夏大明宫神龙殿（古琴沉弦 + 宫廷琵琶 + 孤箫暗涌）
  'jinglong-palace': {
    opening: {
      beatMs: 880,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { pipa: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.G3, N.D4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.D4] }, null, { xiao: N.F4 }, null, null, null,
      ],
    },
    play: {
      beatMs: 580,
      steps: [
        { bass: N.D2, pipa: [N.D4] }, null, { pipa: [N.F4] }, { qin: [N.A4] }, null, { pipa: [N.G4] }, { xiao: N.D5 }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.D4] }, { qin: [N.C4] }, null, { xiao: N.A4 }, { pipa: [N.F4] }, null,
      ],
    },
    ending: {
      beatMs: 980,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 《同州留狱辨奴案》：北宋关中州衙暮春细雨、清雅古琴 + 竹笛 + 细雨琵琶程序化兜底
  'tongzhou-rain': {
    opening: {
      beatMs: 880,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { pipa: [N.G4] }, null, { dizi: N.B4 }, null, { qin: [N.E4] }, null,
        { bass: N.A2, qin: [N.A3, N.E4] }, null, { pipa: [N.D4] }, null, { xiao: N.E4 }, null, null, null,
      ],
    },
    play: {
      beatMs: 590,
      steps: [
        { bass: N.E2, qin: [N.E4] }, null, { pipa: [N.G4] }, { qin: [N.A4] }, null, { dizi: N.B4 }, { pipa: [N.G4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.D4] }, { qin: [N.E4] }, null, { xiao: N.A4 }, null, null,
      ],
    },
    ending: {
      beatMs: 960,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { dizi: N.B4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.E4] }, null,
      ],
    },
  },
  // 稗官公案《勘皮靴单证二郎神》：北宋宣和盛夏汴京市井公案（清脆琵琶 + 轻快竹笛 + 醒木梆子）
  'bianjing-market': {
    opening: {
      beatMs: 780,
      steps: [
        { bass: N.D2, pipa: [N.D4, N.A4] }, null, { pipa: [N.G4] }, null, { dizi: N.A4 }, null, { pipa: [N.F4] }, { clapper: true },
        { bass: N.A2, pipa: [N.E4] }, null, { qin: [N.D4] }, null, { dizi: N.D5 }, null, { pipa: [N.C4] }, null,
      ],
    },
    play: {
      beatMs: 520,
      steps: [
        { bass: N.D2, pipa: [N.D4] }, { pipa: [N.F4] }, { pipa: [N.A4] }, null, { pipa: [N.G4] }, { pipa: [N.F4] }, { clapper: true }, null,
        { bass: N.A2, pipa: [N.E4] }, null, { pipa: [N.D4, N.A4] }, { dizi: N.C5 }, null, { qin: [N.G4] }, null, null,
        { bass: N.G2, pipa: [N.G4] }, { pipa: [N.A4] }, { pipa: [N.C5] }, null, { pipa: [N.A4] }, { pipa: [N.G4] }, { pipa: [N.F4] }, null,
        { bass: N.D2, pipa: [N.D4], dizi: N.A4 }, null, { pipa: [N.C4] }, { pipa: [N.D4] }, null, { clapper: true }, null, null,
      ],
    },
    ending: {
      beatMs: 900,
      steps: [
        { bass: N.D2, pipa: [N.D4, N.A4] }, null, { dizi: N.A4 }, null, { qin: [N.G4] }, null, { pipa: [N.F4] }, null,
        { bass: N.A2, qin: [N.D3, N.A3] }, null, { dizi: N.D5 }, null, null, { pipa: [N.G4] }, { qin: [N.D4] }, null,
      ],
    },
  },
  // 郡县奇冤《山阳查赈毒杀案》：清嘉庆十三年淮安府隆冬大雪（悲愤古琴 + 寒雪孤箫 + 深沉低音）
  'shanyang-snow': {
    opening: {
      beatMs: 920,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.C4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 620,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.D4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.D4] }, null, { qin: [N.C4] }, { xiao: N.D5 }, null,
      ],
    },
    ending: {
      beatMs: 1020,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 朝堂大狱《乌台诗案》：北宋元丰二年湖州秋雨与汴京乌台寒雨（宋代雅乐古琴 + 幽沉洞箫 + 细雨残响）
  'wutai-rain': {
    opening: {
      beatMs: 900,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.A4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.F4 }, null, { qin: [N.D4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 610,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, { qin: [N.A4] }, null, { xiao: N.G4 }, { qin: [N.F4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { qin: [N.D4] }, null, { qin: [N.C4] }, { xiao: N.A4 }, null, null,
      ],
    },
    ending: {
      beatMs: 980,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 朝堂大狱《于谦「意欲」案》：明天顺元年正月北京雨雪宫城与诏狱（明代忠烈古琴 + 苍凉洞箫 + 寒雪风声）
  'yuqian-sleet': {
    opening: {
      beatMs: 940,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.D4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 630,
      steps: [
        { bass: N.D2, qin: [N.A3, N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.D4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.D4] }, null, { qin: [N.C4] }, { xiao: N.D5 }, null,
      ],
    },
    ending: {
      beatMs: 1020,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 稗官公案《洪福院停棺案》：北宋明道元年开封春雨深宫（沉郁古琴 + 幽远洞箫 + 宫廷细雨）
  'hongfuyuan-rain': {
    opening: {
      beatMs: 900,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { xiao: N.E4 }, null, { qin: [N.F3, N.D4] }, null, { qin: [N.C4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.G3, N.D4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 610,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.C4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.D4] }, null, { qin: [N.E4] }, { xiao: N.D5 }, null,
      ],
    },
    ending: {
      beatMs: 980,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.F4 }, null, { bass: N.A2, qin: [N.E4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 郡县奇冤《镇平顶凶冤案》：清光绪七年秋河南镇平县衙与开封秋审刑场（中原苍凉古琴 + 孤箫 + 寒秋雨木鱼残响）
  'zhenping-rain': {
    opening: {
      beatMs: 920,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, { clapper: true }, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.D4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 620,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { xiao: N.A4 }, { clapper: true }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.D4] }, null, { qin: [N.C4] }, { xiao: N.D5 }, null,
      ],
    },
    ending: {
      beatMs: 1000,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 稗官公案《洪洞毒面案》：明正德年间山西洪洞死牢与太原三堂晨雾（悲鸣晋风琵琶 + 苍凉竹笛 + 沉郁古琴）
  'hongdong-mist': {
    opening: {
      beatMs: 880,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { pipa: [N.E4] }, null, { dizi: N.B4 }, null, { qin: [N.G3, N.D4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.D4] }, null, { xiao: N.A4 }, null, null, null,
      ],
    },
    play: {
      beatMs: 580,
      steps: [
        { bass: N.E2, pipa: [N.E4] }, null, { pipa: [N.G4] }, { qin: [N.A4] }, null, { dizi: N.B4 }, { pipa: [N.G4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.D4] }, { clapper: true }, null, { xiao: N.A4 }, { qin: [N.E4] }, null,
      ],
    },
    ending: {
      beatMs: 960,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { dizi: N.A4 }, null, { bass: N.A2, qin: [N.A3, N.E4] }, null, { qin: [N.E4] }, null,
      ],
    },
  },
  // 易鼎秘档《瀛台暴崩案》：清光绪三十四年十月北京西苑瀛台涵元殿深秋冷雨（晚清宫廷幽暗孤冷古琴 + 孤箫 + 沉郁低音）
  'yingtai-rain': {
    opening: {
      beatMs: 940,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.A4 }, null, { qin: [N.F3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.F4 }, null, { qin: [N.D4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 630,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.D4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.C4] }, null, { qin: [N.D4] }, { xiao: N.F4 }, null,
      ],
    },
    ending: {
      beatMs: 1020,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.F4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 郡县奇冤《长安北阙假太子案》：西汉始元五年长安未央宫北阙早春寒雨夹雪（冷峻古琴 + 孤箫 + 编钟厚弦意境）
  'beique-sleet': {
    opening: {
      beatMs: 920,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.C4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 600,
      steps: [
        { bass: N.D2, qin: [N.A3, N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.D4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.D4] }, null, { qin: [N.C4] }, { xiao: N.D5 }, null,
      ],
    },
    ending: {
      beatMs: 1000,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 郡县奇冤《阿云之狱》：北宋熙宁元年山东登州海风冷雨与开封审刑院（清冷古琴 + 思辨竹笛/洞箫 + 雨夜孤瑟）
  'ayun-rain': {
    opening: {
      beatMs: 910,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, null, { dizi: N.B4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.G4 }, null, { qin: [N.E4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 600,
      steps: [
        { bass: N.E2, qin: [N.E4] }, null, { qin: [N.G4] }, { qin: [N.A4] }, null, { dizi: N.B4 }, { qin: [N.G4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { qin: [N.D4] }, null, { xiao: N.A4 }, { qin: [N.E4] }, null, null,
      ],
    },
    ending: {
      beatMs: 990,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3, N.E4] }, null, { xiao: N.G4 }, null, { bass: N.A2, qin: [N.A3, N.E4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 稗官公案《胭脂绣鞋冤案》：清顺治末年山东东昌府晨雾巷陌与学使公署（鲁西古筝琵琶拨弦 + 晨雾竹笛 + 沉静古琴）
  'yanzhi-mist': {
    opening: {
      beatMs: 860,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { pipa: [N.E4] }, null, { dizi: N.B4 }, null, { pipa: [N.G4] }, null,
        { bass: N.A2, qin: [N.A3, N.E4] }, null, { pipa: [N.D4] }, null, { xiao: N.E4 }, null, null, null,
      ],
    },
    play: {
      beatMs: 560,
      steps: [
        { bass: N.E2, pipa: [N.E4] }, null, { pipa: [N.G4] }, { qin: [N.B4] }, null, { dizi: N.A4 }, { pipa: [N.G4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.D4] }, { clapper: true }, null, { xiao: N.A4 }, { pipa: [N.E4] }, null,
      ],
    },
    ending: {
      beatMs: 960,
      steps: [
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { dizi: N.B4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.E4] }, null,
      ],
    },
  },
  // 稗官公案《番禺石室七尸案》：清雍正五年岭南番禺潭村秋夜阴雨与广州行署（苍凉古琴 + 幽沉洞箫 + 岭南秋雨弦韵）
  'panyu-rain': {
    opening: {
      beatMs: 920,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.D4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 620,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.D4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.C4] }, null, { qin: [N.D4] }, { xiao: N.F4 }, null,
      ],
    },
    ending: {
      beatMs: 1000,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.F4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 朝堂大狱《洪武空印案》：明洪武十五年暮春南京应天府户部与都察院阴雨（沉凝古琴 + 金陵琵琶 + 孤箫低鼓）
  'kongyin-rain': {
    opening: {
      beatMs: 900,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { pipa: [N.D4] }, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.F4] }, null, { xiao: N.A4 }, null, { qin: [N.D4] }, null,
      ],
    },
    play: {
      beatMs: 590,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { pipa: [N.F4] }, { qin: [N.A4] }, null, { xiao: N.A4 }, { pipa: [N.G4] }, null,
        { bass: N.G2, qin: [N.G4] }, null, { pipa: [N.F4] }, { clapper: true }, null, { qin: [N.E4] }, { xiao: N.D4 }, null,
      ],
    },
    ending: {
      beatMs: 980,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 稗官公案《乌盆记（定远窑主奇冤）》：北宋嘉祐年间深秋冷雨定远黑窑与开封府公堂（沉郁古琴 + 琵琶冷拨 + 孤笛梆子）
  'wupenji-rain': {
    opening: {
      beatMs: 900,
      steps: [
        { bass: N.A2, qin: [N.A3, N.E4] }, null, { pipa: [N.C4] }, null, { xiao: N.E4 }, null, { qin: [N.D4] }, null,
        { bass: N.E2, qin: [N.E3, N.B3] }, null, { pipa: [N.A3] }, null, { dizi: N.E4 }, null, null, null,
      ],
    },
    play: {
      beatMs: 600,
      steps: [
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.C4] }, { clapper: true }, null, { xiao: N.D4 }, { qin: [N.A3] }, null,
        { bass: N.E2, pipa: [N.E4] }, null, { qin: [N.G4] }, null, { clapper: true }, { dizi: N.E4 }, { qin: [N.D4] }, null,
      ],
    },
    ending: {
      beatMs: 980,
      steps: [
        { bass: N.A2, qin: [N.A3, N.E4] }, null, { xiao: N.C4 }, null, { bass: N.E2, qin: [N.E3, N.B3] }, null, { qin: [N.A3] }, null,
      ],
    },
  },
  // 郡县奇冤《杨乃武与小白菜》：清光绪二年腊月京师飞雪海会寺开棺重验与刑部大堂（苍凉古琴 + 幽沉孤箫 + 寒夜木梆）
  'yangnaiwu-snow': {
    opening: {
      beatMs: 930,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.A4 }, null, { qin: [N.F3, N.C4] }, null, null,
        { bass: N.G2, qin: [N.D4] }, null, { xiao: N.G4 }, null, { qin: [N.D4] }, null, { clapper: true }, null,
      ],
    },
    play: {
      beatMs: 610,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.D4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { clapper: true }, { qin: [N.F4] }, null, { qin: [N.D4] }, { xiao: N.G4 }, null,
      ],
    },
    ending: {
      beatMs: 1020,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 稗官公案《沈小霞相会出师表》：明嘉靖三十六年隆冬塞北保安州风雪驿道与顺天府公堂（悲壮古琴 + 琵琶冷拨 + 孤笛梆子）
  'shenxiaoxia-snow': {
    opening: {
      beatMs: 920,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { pipa: [N.D4] }, null, { xiao: N.A4 }, null, { qin: [N.G3, N.D4] }, null,
        { bass: N.A2, qin: [N.E4] }, null, { pipa: [N.F4] }, null, { dizi: N.A4 }, null, { clapper: true }, null,
      ],
    },
    play: {
      beatMs: 600,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { pipa: [N.F4] }, { qin: [N.A4] }, null, { clapper: true }, { xiao: N.G4 }, null,
        { bass: N.A2, pipa: [N.E4] }, null, { qin: [N.D4] }, null, { dizi: N.A4 }, { pipa: [N.F4] }, { qin: [N.D4] }, null,
      ],
    },
    ending: {
      beatMs: 1000,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 朝堂大狱（新 5 阶）《江南丁酉科场案》：清初岁暮金陵雨雪（江南琵琶 + 七弦古琴 + 幽寒洞箫 + 清冷木梆）
  'dingyou-sleet': {
    opening: {
      beatMs: 860,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, { pipa: [N.D4] }, null, { xiao: N.A4 }, null, { pipa: [N.F4] }, null,
        { bass: N.A2, qin: [N.A3, N.E4] }, null, { clapper: true }, null, { xiao: N.G4 }, null, { qin: [N.D4] }, null,
      ],
    },
    play: {
      beatMs: 590,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { pipa: [N.F4] }, { pipa: [N.G4] }, null, { bass: N.A2, qin: [N.E4] }, { xiao: N.A4 }, null,
        { bass: N.G2, pipa: [N.G4] }, null, { clapper: true }, { qin: [N.F4] }, null, { pipa: [N.D4] }, { xiao: N.D5 }, null,
      ],
    },
    ending: {
      beatMs: 1000,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, pipa: [N.G3, N.D4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
  // 易鼎秘档《高平陵洛水盟》：三国曹魏正始十年正月洛阳大雪封津、洛水浮桥（沉郁汉魏古琴 + 苍凉孤箫 + 低沉编钟低音）
  'gaopingling-snow': {
    opening: {
      beatMs: 940,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, null,
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.C4] }, null, { bass: N.D2, qin: [N.D4] }, null,
      ],
    },
    play: {
      beatMs: 620,
      steps: [
        { bass: N.D2, qin: [N.A3, N.D4] }, null, { qin: [N.F4] }, null, { bass: N.A2, qin: [N.E4] }, { qin: [N.D4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, { qin: [N.D4] }, null, { qin: [N.C4] }, { xiao: N.D5 }, null,
      ],
    },
    ending: {
      beatMs: 1040,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.A4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.F4] }, null,
      ],
    },
  },
  // 郡县奇冤《刺马案》：清同治九年秋江宁两江总督署校场与刑部复审大堂秋雨（肃杀低音古琴 + 苍凉洞箫 + 急雨冷梆）
  'cima-rain': {
    opening: {
      beatMs: 910,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { xiao: N.F4 }, null, { qin: [N.G3, N.D4] }, null, { clapper: true },
        { bass: N.A2, qin: [N.E4] }, null, { xiao: N.A4 }, null, { qin: [N.D4] }, null, null, null,
      ],
    },
    play: {
      beatMs: 590,
      steps: [
        { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, { clapper: true }, null, { bass: N.A2, qin: [N.E4] }, { xiao: N.A4 }, null,
        { bass: N.G2, qin: [N.G4] }, null, { qin: [N.F4] }, null, { qin: [N.D4] }, { xiao: N.F4 }, { clapper: true }, null,
      ],
    },
    ending: {
      beatMs: 1000,
      steps: [
        { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.F4 }, null, { bass: N.G2, qin: [N.G3, N.D4] }, null, { qin: [N.D4] }, null,
      ],
    },
  },
};

const THEME_BGM_URLS: Partial<Record<BgmTheme, string>> = {
  'snow-palace': '/audio/bgm/zhuying.mp3?v=l1',
  'rain-alley': '/audio/bgm/shiwuguan.mp3?v=l1',
  'court-mist': '/audio/bgm/hongwan.mp3?v=l1',
  'qin-desert': '/audio/bgm/c4_bgm_loop.mp3?v=l1',
  'changan-dawn': '/audio/bgm/c5_bgm_loop.mp3?v=l1',
  'tang-palace': '/audio/bgm/c6_bgm_loop.mp3?v=l2',
  fengboting: '/audio/bgm/c7_bgm_loop.mp3?v=l1',
  'lianghuai-salt': '/audio/bgm/bgm_lianghuai.mp3?v=l1',
  'donghai-drought': '/audio/bgm/bgm_donghai.mp3?v=l1',
  'jinling-rain': '/audio/bgm/bgm_chengyibo.mp3?v=l1',
  'chaocuo-snow': '/audio/bgm/bgm_chaocuo.mp3?v=l1',
  'jinglong-palace': '/audio/bgm/bgm_jinglong.mp3?v=l1',
  'tongzhou-rain': '/audio/bgm/bgm_tongzhou.mp3?v=l1',
  'bianjing-market': '/audio/bgm/bgm_kanpixue.mp3?v=l1',
  'shanyang-snow': '/audio/bgm/bgm_shanyang.mp3?v=l1',
  'wutai-rain': '/audio/bgm/bgm_wutai.mp3?v=l1',
  'yuqian-sleet': '/audio/bgm/bgm_yuqian.mp3?v=l1',
  'hongfuyuan-rain': '/audio/bgm/bgm_hongfuyuan.mp3?v=l1',
  'zhenping-rain': '/audio/bgm/bgm_zhenping.mp3?v=l1',
  'hongdong-mist': '/audio/bgm/bgm_hongdong.mp3?v=l1',
  'yingtai-rain': '/audio/bgm/bgm_yingtai.mp3?v=l1',
  'beique-sleet': '/audio/bgm/bgm_beique.mp3?v=l1',
  'ayun-rain': '/audio/bgm/bgm_ayun.mp3?v=l1',
  'yanzhi-mist': '/audio/bgm/bgm_yanzhi.mp3?v=l1',
  'panyu-rain': '/audio/bgm/bgm_panyu.mp3?v=l1',
  'kongyin-rain': '/audio/bgm/bgm_kongyin.mp3?v=l1',
  'wupenji-rain': '/audio/bgm/bgm_wupenji.mp3?v=l1',
  'yangnaiwu-snow': '/audio/bgm/bgm_yangnaiwu.mp3?v=l1',
  'shenxiaoxia-snow': '/audio/bgm/bgm_shenxiaoxia.mp3?v=l1',
  'dingyou-sleet': '/audio/bgm/bgm_dingyou.mp3?v=l1',
  'gaopingling-snow': '/audio/bgm/bgm_gaopingling.mp3?v=l1',
  'cima-rain': '/audio/bgm/bgm_cima.mp3?v=l1',
};

const safeDisconnect = (nodes: (AudioNode | null | undefined)[]) => {
  for (const node of nodes) {
    if (!node) continue;
    try {
      node.disconnect();
    } catch {
      // 节点已断开时忽略
    }
  }
};

export function resolveInitialMasterVolume(rawStored: string | null | undefined, fallback = 0.85): number {
  if (rawStored === null || rawStored === undefined || rawStored.trim() === '') {
    return fallback;
  }
  const parsed = Number(rawStored);
  if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
    return parsed;
  }
  return fallback;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private activeVoiceSrc: AudioBufferSourceNode | null = null;
  private spaceBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private wind: AudioBufferSourceNode | null = null;
  private bgmSrc: AudioBufferSourceNode | null = null;
  private bgmFileTheme: BgmTheme | null = null;
  private bgmCache = new Map<string, AudioBuffer>();
  private bgmLoadSeq = 0;
  private timer: number | null = null;
  private step = 0;
  private nextNoteTime = 0;
  private cue: BgmCue | null = null;
  private theme: BgmTheme | null = null;
  private pluckCache = new Map<string, AudioBuffer>();
  private lastSfxAt = 0;
  private visibilityHooked = false;
  private ducked = false;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      this.ctx = ctx;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.masterVolume;
      this.master.connect(ctx.destination);

      // 轻量立体声双延迟残响：替代长脉冲卷积，兼顾殿堂空间感与低 CPU 占用
      this.spaceBus = ctx.createGain();
      this.spaceBus.gain.value = 1;
      const wet = ctx.createGain();
      wet.gain.value = 0.28;
      wet.connect(this.master);

      const merger = ctx.createChannelMerger(2);
      merger.connect(wet);

      const buildDelayTap = (delaySec: number, filterHz: number, feedback: number, channel: 0 | 1) => {
        const delay = ctx.createDelay(0.5);
        delay.delayTime.value = delaySec;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = filterHz;
        const fb = ctx.createGain();
        fb.gain.value = feedback;
        this.spaceBus!.connect(delay);
        delay.connect(lp);
        lp.connect(fb);
        fb.connect(delay);
        lp.connect(merger, 0, channel);
      };
      buildDelayTap(0.16, 1600, 0.26, 0);
      buildDelayTap(0.24, 1500, 0.24, 1);

      // 共享 1 秒白噪声缓冲，供箫声气音与音效复用
      const nLen = Math.max(1, Math.floor(ctx.sampleRate));
      const nb = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nd = nb.getChannelData(0);
      for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0;
      this.musicBus.connect(this.master);
      this.musicBus.connect(this.spaceBus);

      // 独立人声干声通道：直连输出不受音乐开关静音影响，清晰透亮由配音开关与主音量控制
      this.voiceBus = ctx.createGain();
      this.voiceBus.gain.value = 1.15 * this.masterVolume;
      this.voiceBus.connect(ctx.destination);

      this.hookVisibility();
    }
    if (this.ctx.state === 'suspended' && !document.hidden) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private hookVisibility() {
    if (this.visibilityHooked || typeof document === 'undefined') return;
    this.visibilityHooked = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) {
        if (this.ctx.state === 'running') void this.ctx.suspend();
      } else if (this.cue && !this.muted) {
        this.nextNoteTime = this.ctx.currentTime + 0.1;
        if (this.ctx.state === 'suspended') void this.ctx.resume();
      }
    });
  }

  /** Karplus-Strong 古琴拨弦，按频率缓存预渲染结果（1.8s 轻量缓冲） */
  private pluck(freq: number, seconds = 1.8): AudioBuffer {
    const key = `${freq.toFixed(2)}-${seconds}`;
    const hit = this.pluckCache.get(key);
    if (hit) return hit;
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    const period = Math.max(2, Math.round(sr / freq));
    const ring = new Float32Array(period);
    // 初始激励：带低通的噪声，模拟指肚拨弦
    let prev = 0;
    for (let i = 0; i < period; i++) {
      const n = Math.random() * 2 - 1;
      prev = prev * 0.55 + n * 0.45;
      ring[i] = prev;
    }
    const damping = freq < 150 ? 0.9985 : freq < 300 ? 0.997 : 0.9955;
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const next = (idx + 1) % period;
      const v = ring[idx];
      ring[idx] = damping * 0.5 * (v + ring[next]);
      out[i] = v;
      idx = next;
    }
    // 柔和起音与尾段淡出，避免硬截断
    const fadeIn = Math.min(64, len);
    for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
    const fadeOut = Math.min(Math.floor(sr * 0.25), len);
    for (let i = 0; i < fadeOut; i++) out[len - 1 - i] *= i / fadeOut;

    this.pluckCache.set(key, buf);
    return buf;
  }

  private playQin(freq: number, at: number, vol: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.pluck(freq);
    // 古琴吟猱（音高微颤）
    src.playbackRate.setValueAtTime(1, at);
    src.playbackRate.linearRampToValueAtTime(1.004, at + 0.55);
    src.playbackRate.linearRampToValueAtTime(0.998, at + 1.25);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = Math.min(4200, freq * 9);
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(tone).connect(g).connect(dest);
    src.onended = () => safeDisconnect([src, tone, g]);
    src.start(at);
  }

  private playXiao(freq: number, at: number, dur: number, vol: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0, at);
    vibDepth.gain.linearRampToValueAtTime(freq * 0.006, at + dur * 0.5);
    vib.connect(vibDepth).connect(osc.frequency);

    const h2 = ctx.createOscillator();
    h2.type = 'sine';
    h2.frequency.value = freq * 2;
    const h2g = ctx.createGain();
    h2g.gain.value = 0.12;

    // 复用共享白噪声缓冲模拟吹奏气声
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq * 2;
    bp.Q.value = 2.5;
    const ng = ctx.createGain();
    ng.gain.value = 0.05;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(vol, at + dur * 0.35);
    env.gain.setValueAtTime(vol, at + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    osc.connect(env);
    h2.connect(h2g).connect(env);
    noise.connect(bp).connect(ng).connect(env);
    env.connect(dest);

    const stopAt = at + dur + 0.05;
    osc.onended = () => safeDisconnect([osc, vib, vibDepth, h2, h2g, noise, bp, ng, env]);
    [osc, h2, vib, noise].forEach((n) => {
      n.start(at);
      n.stop(stopAt);
    });
  }

  /** 江南琵琶清脆轮拨（更短余韵 + 亮高频滤波，与古琴厚重低沉形成鲜明反差） */
  private playPipa(freq: number, at: number, vol: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.pluck(freq, 0.95);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = Math.min(340, freq * 0.65);
    const bp = ctx.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = Math.min(3200, freq * 3.5);
    bp.gain.value = 4.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 0.85);
    src.connect(hp).connect(bp).connect(g).connect(dest);
    src.onended = () => safeDisconnect([src, hp, bp, g]);
    src.start(at);
  }

  /** 江南竹笛（明澈泛音 + 轻快颤音） */
  private playDizi(freq: number, at: number, dur: number, vol: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const vib = ctx.createOscillator();
    vib.frequency.value = 6.4;
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0, at);
    vibDepth.gain.linearRampToValueAtTime(freq * 0.009, at + dur * 0.3);
    vib.connect(vibDepth).connect(osc.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(4600, freq * 4.5);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(vol, at + dur * 0.22);
    env.gain.setValueAtTime(vol * 0.9, at + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    osc.connect(lp).connect(env).connect(dest);
    const stopAt = at + dur + 0.05;
    osc.onended = () => safeDisconnect([osc, vib, vibDepth, lp, env]);
    [osc, vib].forEach((n) => {
      n.start(at);
      n.stop(stopAt);
    });
  }

  /** 更夫木梆子（远景清脆双敲，烘托江南雨夜三更氛围） */
  private playClapper(at: number, dest: AudioNode) {
    const ctx = this.ctx!;
    [0, 0.16].forEach((offset, idx) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(idx === 0 ? 1180 : 920, at + offset);
      o.frequency.exponentialRampToValueAtTime(idx === 0 ? 840 : 680, at + offset + 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.11 : 0.08, at + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, at + offset + 0.06);
      o.connect(g).connect(dest);
      o.onended = () => safeDisconnect([o, g]);
      o.start(at + offset);
      o.stop(at + offset + 0.07);
    });
  }

  private startAmbience(theme: BgmTheme) {
    const ctx = this.ctx!;
    if (this.wind) {
      try {
        this.wind.stop();
      } catch {
        // 已停止
      }
      this.wind = null;
    }
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    const isRainTheme =
      theme === 'rain-alley' ||
      theme === 'jinling-rain' ||
      theme === 'tongzhou-rain' ||
      theme === 'wutai-rain' ||
      theme === 'hongfuyuan-rain' ||
      theme === 'zhenping-rain' ||
      theme === 'yingtai-rain' ||
      theme === 'ayun-rain' ||
      theme === 'panyu-rain' ||
      theme === 'kongyin-rain' ||
      theme === 'wupenji-rain';
    if (isRainTheme) {
      // 江南细雨沙沙声（粉红滤噪 + 轻微檐滴颗粒感）
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.95 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2 + w * 0.08) * 1.4;
      }
    } else {
      // 北宋寒宫深沉风雪声
      let b = 0;
      for (let i = 0; i < len; i++) {
        b = b * 0.985 + (Math.random() * 2 - 1) * 0.015;
        d[i] = b * 5.5;
      }
    }
    const fadeLen = Math.min(Math.floor(ctx.sampleRate * 0.15), Math.floor(len / 4));
    for (let i = 0; i < fadeLen; i++) {
      const k = i / fadeLen;
      d[i] = d[i] * k + d[len - fadeLen + i] * (1 - k);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = isRainTheme ? 'bandpass' : 'lowpass';
    filt.frequency.value = isRainTheme ? 1900 : 500;
    if (isRainTheme) filt.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.value = isRainTheme ? 0.12 : 0.15;
    src.connect(filt).connect(g).connect(this.musicBus!);
    src.onended = () => safeDisconnect([src, filt, g]);
    src.start();
    this.wind = src;
  }

  private masterVolume = (() => {
    try {
      if (typeof localStorage !== 'undefined') {
        return resolveInitialMasterVolume(localStorage.getItem('rashomon_master_vol'), 0.85);
      }
    } catch {
      // 忽略存储读取受限
    }
    return 0.85;
  })();

  public isMuted() {
    return this.muted;
  }

  public getMasterVolume() {
    return this.masterVolume;
  }

  public setMasterVolume(v: number) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.85));
    this.masterVolume = clamped;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('rashomon_master_vol', String(clamped));
    } catch {
      // 忽略无痕模式写入受限
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.master && !this.muted) {
        this.master.gain.setTargetAtTime(clamped, now, 0.05);
      }
      if (this.voiceBus) {
        this.voiceBus.gain.setTargetAtTime(1.15 * clamped, now, 0.05);
      }
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : this.masterVolume, this.ctx.currentTime, 0.08);
    }
  }

  /** NPC 语音播报或玩家说话录音时自动压低背景古琴声，结束后平滑恢复 */
  public setVoiceDucking(active: boolean) {
    this.ducked = active;
    if (this.ctx && this.musicBus && this.cue !== null) {
      this.musicBus.gain.setTargetAtTime(active ? 0.16 : 0.55, this.ctx.currentTime, 0.12);
    }
  }

  /** 在用户手势内提前唤醒音频上下文，保障异步对质返回后人声自动播放不被移动端拦截 */
  public unlockAudio() {
    this.ensure();
  }

  /** 立即停止当前人声播放 */
  public stopVoiceBuffer() {
    if (!this.activeVoiceSrc) return;
    const src = this.activeVoiceSrc;
    this.activeVoiceSrc = null;
    try {
      src.onended = null;
      src.stop();
    } catch {
      // 忽略已停止节点
    }
    safeDisconnect([src]);
  }

  /** 通过已解锁的 Web Audio 上下文解码播放服务端 WAV/MP3 人声 */
  public async playVoiceBuffer(wavBytes: ArrayBuffer, onEnded: () => void, playbackRate = 1): Promise<boolean> {
    const ctx = this.ensure();
    if (!ctx || !this.voiceBus) return false;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => undefined);
      }
      const audioBuf = await ctx.decodeAudioData(wavBytes.slice(0));
      this.stopVoiceBuffer();
      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.playbackRate.value = playbackRate;
      src.connect(this.voiceBus);
      this.activeVoiceSrc = src;
      src.onended = () => {
        safeDisconnect([src]);
        if (this.activeVoiceSrc === src) {
          this.activeVoiceSrc = null;
          onEnded();
        }
      };
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  /** 停止当前正在播放的 Lyria 静态背景音轨 */
  private stopBgmFile() {
    if (!this.bgmSrc) return;
    const src = this.bgmSrc;
    this.bgmSrc = null;
    this.bgmFileTheme = null;
    try {
      src.onended = null;
      src.stop();
    } catch {
      // 已停止
    }
    safeDisconnect([src]);
  }

  /** 尝试加载并循环播放该卷宗专属的 Lyria 3 Pro 器乐 BGM；加载成功则静音程序化乐器以避免叠音 */
  private async startLyriaBgm(theme: BgmTheme, seq: number): Promise<boolean> {
    const url = THEME_BGM_URLS[theme];
    if (!url || typeof fetch === 'undefined') return false;
    const ctx = this.ensure();
    if (!ctx || !this.musicBus) return false;
    try {
      let decoded = this.bgmCache.get(url);
      if (!decoded) {
        const resp = await fetch(url);
        if (!resp.ok || this.bgmLoadSeq !== seq) return false;
        const bytes = await resp.arrayBuffer();
        if (this.bgmLoadSeq !== seq || !this.ctx) return false;
        decoded = await this.ctx.decodeAudioData(bytes.slice(0));
        this.bgmCache.set(url, decoded);
      }
      if (this.bgmLoadSeq !== seq || !this.ctx || !this.musicBus) return false;
      // 停掉程序化排程器与环境风声，改由 Lyria 3 Pro 真器乐独占音乐总线
      if (this.timer !== null) {
        clearInterval(this.timer);
        this.timer = null;
      }
      if (this.wind) {
        try {
          this.wind.stop();
        } catch {
          // 忽略
        }
        this.wind = null;
      }
      this.stopBgmFile();
      const src = this.ctx.createBufferSource();
      src.buffer = decoded;
      src.loop = true;
      src.connect(this.musicBus);
      src.onended = () => safeDisconnect([src]);
      src.start(0);
      this.bgmSrc = src;
      this.bgmFileTheme = theme;
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(this.ducked ? 0.16 : 0.62, now, 0.7);
      return true;
    } catch {
      return false;
    }
  }

  /** 按公案主题启动对质配乐 */
  public startBgm(theme: BgmTheme = 'snow-palace') {
    this.playCue('play', theme);
  }

  /** 按卷宗主题切换专属配乐（优先播放 Lyria 3 Pro 专属音轨，离线/无音轨时自动降级为多乐器程序化编曲） */
  public playCue(cue: BgmCue, theme: BgmTheme = 'snow-palace') {
    const ctx = this.ensure();
    if (!ctx || !this.musicBus) return;
    // 同卷宗 Lyria 专属音轨正在流畅循环时，阶段切换保持不断音
    if (this.bgmSrc && this.bgmFileTheme === theme) {
      this.cue = cue;
      return;
    }
    if (this.cue === cue && this.theme === theme && this.timer !== null) return;
    const themeChanged = this.theme !== theme;
    this.cue = cue;
    this.theme = theme;
    this.step = 0;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (themeChanged) {
      this.stopBgmFile();
    }

    const mySeq = ++this.bgmLoadSeq;
    // 若该卷宗有 Lyria 专属 MP3，异步加载；加载期间若无缓存先不叠程序化音，失败时立即无缝切回程序化古风编曲
    if (THEME_BGM_URLS[theme]) {
      void this.startLyriaBgm(theme, mySeq).then((ok) => {
        if (!ok && this.bgmLoadSeq === mySeq && this.cue !== null) {
          this.startProceduralCue(cue, theme);
        }
      });
      return;
    }
    this.startProceduralCue(cue, theme);
  }

  private startProceduralCue(cue: BgmCue, theme: BgmTheme) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    this.startAmbience(theme);

    const now = ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(this.ducked ? 0.16 : 0.55, now, 0.8);
    this.nextNoteTime = now + 0.12;

    const cfg = (THEME_CUES[theme] ?? THEME_CUES['snow-palace'])[cue];
    const beatSec = cfg.beatMs / 1000;
    const scheduleAheadSec = 0.26;

    const tick = () => {
      if (!this.ctx || !this.musicBus || this.cue !== cue || this.theme !== theme) return;
      if (this.ctx.state !== 'running') return;
      const cur = this.ctx.currentTime;
      if (this.nextNoteTime < cur - 0.4) {
        this.nextNoteTime = cur + 0.08;
      }
      while (this.nextNoteTime < cur + scheduleAheadSec) {
        const s = cfg.steps[this.step % cfg.steps.length];
        const at = this.nextNoteTime;
        if (s) {
          if (s.bass) this.playQin(s.bass, at, 0.52, this.musicBus);
          s.qin?.forEach((f, i) => this.playQin(f, at + i * 0.045, 0.42, this.musicBus!));
          s.pipa?.forEach((f, i) => this.playPipa(f, at + i * 0.055, 0.38, this.musicBus!));
          if (s.xiao) this.playXiao(s.xiao, at, beatSec * 3.2, 0.12, this.musicBus);
          if (s.dizi) this.playDizi(s.dizi, at, beatSec * 2.6, 0.11, this.musicBus);
          if (s.clapper) this.playClapper(at, this.musicBus);
        }
        this.nextNoteTime += beatSec;
        this.step += 1;
      }
    };

    tick();
    this.timer = window.setInterval(tick, 100);
  }

  public stopBgm() {
    this.bgmLoadSeq += 1;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.cue = null;
    this.theme = null;
    this.stopBgmFile();
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    }
    try {
      this.wind?.stop(this.ctx ? this.ctx.currentTime + 1.5 : 0);
    } catch {
      // 已停止
    }
    this.wind = null;
  }

  private sfxReady(gapMs: number): AudioContext | null {
    const now = performance.now();
    if (now - this.lastSfxAt < gapMs) return null;
    this.lastSfxAt = now;
    return this.ensure();
  }

  private burst(at: number, dur: number, freq: number, q: number, vol: number, toSpace = false) {
    const ctx = this.ctx!;
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(bp).connect(g).connect(this.master!);
    if (toSpace && this.spaceBus) g.connect(this.spaceBus);
    src.onended = () => safeDisconnect([src, bp, g]);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  private thump(at: number, from: number, to: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.master!);
    if (this.spaceBus) g.connect(this.spaceBus);
    o.onended = () => safeDisconnect([o, g]);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /** 翻纸轻响 */
  public playSelect() {
    const ctx = this.sfxReady(40);
    if (!ctx) return;
    this.burst(ctx.currentTime, 0.09, 3200, 0.8, 0.22);
  }

  /** 惊堂木：木质脆响 + 低频闷击；命中真矛盾更重 */
  public playClash(isCoreHit: boolean) {
    const ctx = this.sfxReady(80);
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(t, 0.12, 1700, 6, isCoreHit ? 1.4 : 0.8, true);
    this.thump(t, isCoreHit ? 150 : 110, 45, 0.32, isCoreHit ? 0.7 : 0.4);
  }

  /** 撬开密档：编钟般的非谐波泛音 */
  public playUnlock() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 1318.5, 2093].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16 / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4 - i * 0.5);
      o.connect(g).connect(this.master!);
      if (this.spaceBus) g.connect(this.spaceBus);
      o.onended = () => safeDisconnect([o, g]);
      o.start(t);
      o.stop(t + 2.5);
    });
  }

  /** 朱砂落印：厚重闷响 */
  public playStamp() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.thump(t, 120, 38, 0.45, 0.9);
    this.burst(t, 0.08, 600, 1.2, 0.6, true);
  }

  /**
   * 烛火消耗与更鼓警示音效
   * - 乘胜追击免耗烛火：清越铜磬双泛音
   * - 常规耗 1 烛：轻柔吹熄气音 + 远景木梆轻点
   * - 问非所问骤燃 2 烛：双声熄烛嘶响 + 沉重更鼓闷击
   * - 残烛告急（<=2）：追加五更急促双更鼓脉冲
   */
  public playCandleBurn(cost: number, remaining: number, piercedBluff = false) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;

    if (cost <= 0 && piercedBluff) {
      [659.25, 987.77].forEach((freq, idx) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq;
        const g = ctx.createGain();
        const at = t + idx * 0.08;
        g.gain.setValueAtTime(0.11, at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
        o.connect(g).connect(this.master!);
        if (this.spaceBus) g.connect(this.spaceBus);
        o.onended = () => safeDisconnect([o, g]);
        o.start(at);
        o.stop(at + 0.58);
      });
      return;
    }

    if (cost >= 1) {
      // 烛芯熄灭短气音
      this.burst(t, 0.13, 2500, 1.8, 0.24, true);
      if (cost >= 2) {
        // 问非所问多烧一支：二次熄灭 + 沉闷惊鼓
        this.burst(t + 0.14, 0.16, 2100, 1.5, 0.3, true);
        this.thump(t + 0.04, 108, 42, 0.34, 0.58);
      } else {
        this.thump(t + 0.03, 92, 48, 0.18, 0.24);
      }
    }

    // 五更将晓（残烛 <= 2 且未尽）：补一声双拍更鼓
    if (remaining > 0 && remaining <= 2) {
      const drumAt = t + (cost >= 2 ? 0.3 : 0.2);
      this.thump(drumAt, 88, 36, 0.28, 0.52);
      this.thump(drumAt + 0.22, 82, 34, 0.34, 0.62);
    }
  }

  /** 三方插嘴互咬轻音效（零增音方案：按情绪播放拍案/急拨/冷哼木响，不抢占主讲人原声） */
  public playInterject(tone: 'angry' | 'panic' | 'scoff') {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    if (tone === 'angry') {
      this.burst(t, 0.08, 1400, 4.5, 0.55, true);
      this.thump(t, 135, 52, 0.16, 0.42);
    } else if (tone === 'panic') {
      this.playPipa(587.33, t, 0.24, this.master);
      this.playPipa(659.25, t + 0.09, 0.2, this.master);
    } else {
      this.burst(t, 0.06, 2600, 5.5, 0.24, false);
    }
  }
}

export const soundEngine = new SoundEngine();
