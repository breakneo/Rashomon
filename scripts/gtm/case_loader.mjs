/**
 * 《罗生门》宣发工厂卷宗与本地素材加载器（零额外依赖）
 * - 支持按任意 caseId（含下划线别名如 zhuying_fusheng -> zhuying-fusheng）加载完整卷宗定义
 * - 自动解析 public/art/、public/audio/voice/、public/audio/bgm/ 对应物理文件路径
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '../..');
export const PUBLIC_DIR = path.join(REPO_ROOT, 'public');

const CASE_FILE_MAP = [
  'zhuying.ts',
  'shiwuguan.ts',
  'hongwan.ts',
  'shaqiu.ts',
  'xuanwumen.ts',
  'ganlu.ts',
  'fengboting.ts',
  'lianghuai.ts',
  'donghai.ts',
  'chengyibo.ts',
  'chaocuo.ts',
  'jinglong.ts',
  'tongzhou.ts',
  'kanpixue.ts',
  'shanyang.ts',
  'wutai.ts',
  'yuqian.ts',
  'hongfuyuan.ts',
  'zhenping.ts',
  'hongdong.ts',
  'yingtai.ts',
  'beique.ts',
  'ayun.ts',
  'yanzhi.ts',
  'panyu.ts',
  'kongyin.ts',
  'wupenji.ts',
  'yangnaiwu.ts',
  'shenxiaoxia.ts',
  'dingyou.ts',
  'gaopingling.ts',
  'cima.ts',
];

function evalTranspiledTsExports(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const mod = { exports: {} };
  const fn = vm.runInNewContext(`(function(exports, require, module) {\n${transpiled.outputText}\n})`);
  fn(mod.exports, () => ({}), mod);
  return mod.exports;
}

export function normalizeCaseKey(raw) {
  return String(raw || '').trim().toLowerCase().replace(/_/g, '-');
}

export function loadCaseDefinition(rawCaseId) {
  const target = normalizeCaseKey(rawCaseId);
  if (!target) {
    throw new Error('请通过 --case <caseId> 指定卷宗 ID（例如 zhuying_fusheng 或 zhuying-fusheng）');
  }

  for (const filename of CASE_FILE_MAP) {
    const fullPath = path.join(REPO_ROOT, 'src/cases', filename);
    if (!fs.existsSync(fullPath)) continue;
    const exportsObj = evalTranspiledTsExports(fullPath);
    for (const val of Object.values(exportsObj)) {
      if (val && typeof val === 'object' && typeof val.id === 'string' && Array.isArray(val.npcs)) {
        if (normalizeCaseKey(val.id) === target || filename.replace(/\.ts$/, '') === target) {
          return val;
        }
      }
    }
  }

  throw new Error(`未找到卷宗 "${rawCaseId}"，请检查 src/cases/ 中的卷宗 ID`);
}

export function loadStaticVoiceMap() {
  const fullPath = path.join(REPO_ROOT, 'src/audio/staticVoiceMap.ts');
  const exportsObj = evalTranspiledTsExports(fullPath);
  return {
    voiceMap: exportsObj.STATIC_VOICE_MAP || {},
    cutsceneMap: exportsObj.STATIC_CUTSCENE_VOICE_MAP || {},
  };
}

export function loadBgmThemeMap() {
  const soundEnginePath = path.join(REPO_ROOT, 'src/audio/soundEngine.ts');
  const content = fs.readFileSync(soundEnginePath, 'utf8');
  const match = content.match(/const THEME_BGM_URLS[\s\S]*?=\s*\{([\s\S]*?)\};/);
  const result = {};
  if (!match) return result;
  const lineRe = /['"]?([a-z0-9-]+)['"]?\s*:\s*['"]([^'"]+)['"]/gi;
  let m;
  while ((m = lineRe.exec(match[1])) !== null) {
    result[m[1]] = m[2].split('?')[0];
  }
  return result;
}

export function resolveArtFile(artKey) {
  if (!artKey) return null;
  const clean = String(artKey).replace(/^\/+/, '').replace(/^art\//, '');
  const candidates = [
    path.join(PUBLIC_DIR, 'art', `${clean}.jpg`),
    path.join(PUBLIC_DIR, 'art', `${clean}.png`),
    path.join(PUBLIC_DIR, 'art', `${clean}.webp`),
    path.join(PUBLIC_DIR, 'art', clean),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function resolvePortraitFile(portraitKey, mood = 'calm') {
  return (
    resolveArtFile(`${portraitKey}_${mood}`) ||
    resolveArtFile(`${portraitKey}_calm`) ||
    resolveArtFile(portraitKey)
  );
}

export function resolvePublicAudioFile(relUrl) {
  if (!relUrl) return null;
  const clean = String(relUrl).split('?')[0].replace(/^\/+/, '');
  const full = path.join(PUBLIC_DIR, clean);
  return fs.existsSync(full) ? full : null;
}

function normalizeVoiceText(text) {
  return String(text || '')
    .replace(/^[“「『]+|[”」』]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findVoiceAudioForLine(maps, { npcId, text, cutsceneKey }) {
  if (cutsceneKey && maps.cutsceneMap[cutsceneKey]) {
    const file = resolvePublicAudioFile(maps.cutsceneMap[cutsceneKey]);
    if (file) return file;
  }
  if (npcId && text) {
    const cleaned = normalizeVoiceText(text);
    const directKey = `${npcId}:${cleaned}`;
    if (maps.voiceMap[directKey]) {
      const file = resolvePublicAudioFile(maps.voiceMap[directKey]);
      if (file) return file;
    }
    // 兼容含括号注音/微调空格的静态文本
    const compact = cleaned.replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, '');
    for (const [k, url] of Object.entries(maps.voiceMap)) {
      if (!k.startsWith(`${npcId}:`)) continue;
      const candidate = k.slice(npcId.length + 1).replace(/\s+/g, '');
      if (candidate === compact || candidate.includes(compact.slice(0, 14))) {
        const file = resolvePublicAudioFile(url);
        if (file) return file;
      }
    }
  }
  return null;
}

export function resolveCaseBgmFile(caseDef) {
  const bgmMap = loadBgmThemeMap();
  const rel = bgmMap[caseDef.bgmTheme];
  if (rel) {
    const file = resolvePublicAudioFile(rel);
    if (file) return file;
  }
  const fallback = path.join(PUBLIC_DIR, 'audio/bgm/zhuying.mp3');
  return fs.existsSync(fallback) ? fallback : null;
}

/**
 * 加载某卷宗的精修浅文言定稿与墨涂词元（供 Cover B 浓墨涂黑卷宗封面使用）
 */
export function loadChronicleProfile(caseId) {
  const fullPath = path.join(REPO_ROOT, 'src/data/chronicleClauses.ts');
  if (!fs.existsSync(fullPath)) return null;
  const exportsObj = evalTranspiledTsExports(fullPath);
  const profiles = exportsObj.CASE_CHRONICLE_PROFILES || {};
  const target = normalizeCaseKey(caseId);
  for (const [k, val] of Object.entries(profiles)) {
    if (normalizeCaseKey(k) === target) return val;
  }
  return null;
}

let cachedPythonBin = '';

/**
 * 自动定位本机已安装 Pillow (PIL) 的 Python 解释器
 */
export function resolvePythonWithPil() {
  if (cachedPythonBin) return cachedPythonBin;
  const candidates = [
    process.env.PYTHON_BIN,
    'python3',
    '/opt/homebrew/bin/python3.14',
    '/opt/homebrew/bin/python3.13',
    '/opt/homebrew/bin/python3.12',
    '/opt/homebrew/bin/python3.11',
    '/usr/bin/python3',
  ].filter(Boolean);

  for (const bin of candidates) {
    try {
      execFileSync(bin, ['-c', 'import PIL'], { stdio: 'ignore' });
      cachedPythonBin = bin;
      return bin;
    } catch {
      // 尝试下一个解释器
    }
  }
  throw new Error('未找到已安装 Pillow (PIL) 的 Python3 解释器，请设置 PYTHON_BIN 或安装 Pillow');
}
