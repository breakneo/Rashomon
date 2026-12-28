import { splitClauseRedaction, type ChronicleDocument, type VerdictMarkKind } from '../engine/chronicle';
import { generateQrMatrix } from '../engine/qrcode';
import type { SharePosterVariant } from '../services/metricsClient';

const BRUSH_BODY_FONT = "'RashomonBrush', 'RashomonKaiFallback', 'Kaiti SC', 'STKaiti', 'BiauKai', 'DFKai-SB', 'KaiTi', 'Songti SC', serif";
const BRUSH_TITLE_FONT = "'RashomonBrush', 'RashomonKaiFallback', 'Kaiti SC', 'STKaiti', 'BiauKai', 'KaiTi', 'Songti SC', 'STSong', serif";
const SERIF_FONT = "'Songti SC', 'STSong', 'RashomonBrush', 'RashomonKaiFallback', 'Kaiti SC', serif";
const MONO_FONT = "ui-monospace, 'SFMono-Regular', Menlo, monospace";

export const PURE_SEAL_CAPTION = '实录院勘印';
export const PURE_SEAL_COLOPHON_TEXT = '羅生門 · 实录院勘印';

export function resolveSharePosterVariant(redacted: boolean, pureSeal: boolean): SharePosterVariant {
  if (redacted && pureSeal) return 'ink_smear_pure_seal';
  if (redacted) return 'ink_smear';
  if (pureSeal) return 'pure_seal';
  return 'full';
}

/** 汇总定稿卷宗中实际出现的去重字符，便于精准触发 unicode-range 字体分片加载 */
export function collectChronicleFontSample(doc: ChronicleDocument): string {
  const raw = [
    '羅生門古风历史公案实录扫码重勘此夜执笔定稿朱批实录院勘印',
    doc.categoryLabel,
    doc.caseTitle,
    doc.docHeader,
    doc.docTitle,
    doc.eraCode,
    doc.authorRole,
    doc.redGloss,
    doc.commentaryLabel,
    doc.commentary,
    doc.hook,
    doc.grade,
    doc.stamp.join(''),
    ...doc.clauses.map((c) => c.clause),
  ].join('');
  return Array.from(new Set(raw)).join('');
}

/**
 * 渲染 Canvas 分享长图前等待同源马善政毛笔楷书 'RashomonBrush' 与生僻字微补丁加载就绪（带超时兜底，防止弱网阻塞导出）
 */
export async function ensureChronicleFontLoaded(
  sampleText = '羅生門定稿卷宗',
  timeoutMs = 3000
): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts?.load) {
    return false;
  }
  const probeText = sampleText.trim().length > 0 ? sampleText : '羅生門定稿卷宗';
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const loadPromise = Promise.all([
      document.fonts.load('400 24px "RashomonBrush"', probeText),
      document.fonts.load('700 24px "RashomonBrush"', probeText),
      document.fonts.load('400 24px "RashomonKaiFallback"', probeText),
      document.fonts.ready,
    ]);
    const timeoutPromise = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, Math.max(200, timeoutMs));
    });
    await Promise.race([loadPromise, timeoutPromise]);
  } catch {
    // 弱网或受限环境下容错降级，不阻断导出
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
  try {
    return document.fonts.check('16px "RashomonBrush"');
  } catch {
    return false;
  }
}

const ROTATE_VERTICAL_CHARS = new Set(['「', '」', '『', '』', '《', '》', '（', '）', '—', '…', '·']);
const RIGHT_OFFSET_WIDE_PUNCT = new Set(['。', '、']);
const RIGHT_OFFSET_MID_PUNCT = new Set(['，', '；', '：']);

interface VerticalChar {
  ch: string;
  redacted: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

const NO_LINE_START_PUNCT = new Set(['，', '。', '、', '；', '：', '！', '？', '”', '’', '」', '』', '》', '）', '】']);

function wrapHorizontalLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let line = '';
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      // 避头点：若当前字符是句末标点，把上一行末字带到下一行，避免标点孤立起行
      if (NO_LINE_START_PUNCT.has(ch) && line.length > 1) {
        const lastChar = line.slice(-1);
        lines.push(line.slice(0, -1));
        line = lastChar + ch;
      } else {
        lines.push(line);
        line = ch;
      }
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawMaterialBase(
  ctx: CanvasRenderingContext2D,
  materialId: ChronicleDocument['material']['id'],
  x: number,
  y: number,
  w: number,
  h: number
) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (materialId === 'bamboo') {
    grad.addColorStop(0, '#b98d52');
    grad.addColorStop(0.5, '#c99d60');
    grad.addColorStop(1, '#b3864a');
  } else if (materialId === 'tang') {
    grad.addColorStop(0, '#e7c87e');
    grad.addColorStop(0.55, '#dfb96a');
    grad.addColorStop(1, '#d3a855');
  } else if (materialId === 'ming') {
    grad.addColorStop(0, '#ece3d0');
    grad.addColorStop(0.58, '#e1d5bd');
    grad.addColorStop(1, '#d6c7aa');
  } else if (materialId === 'qing') {
    grad.addColorStop(0, '#f8ecc4');
    grad.addColorStop(0.58, '#f1dfaa');
    grad.addColorStop(1, '#e8d08e');
  } else {
    grad.addColorStop(0, '#f5ecd8');
    grad.addColorStop(0.62, '#ede0c4');
    grad.addColorStop(1, '#e6d5b4');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle paper/scroll warm highlight
  if (materialId === 'song' || materialId === 'tang') {
    const rad = ctx.createRadialGradient(x + w * 0.2, y + h * 0.2, 10, x + w * 0.2, y + h * 0.2, w * 0.65);
    rad.addColorStop(0, materialId === 'song' ? 'rgba(255,252,244,0.52)' : 'rgba(255,238,182,0.36)');
    rad.addColorStop(1, 'rgba(255,252,244,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(x, y, w, h);
  }
}

function drawGridLinesRightAligned(
  ctx: CanvasRenderingContext2D,
  materialId: ChronicleDocument['material']['id'],
  left: number,
  top: number,
  width: number,
  height: number,
  colW: number
) {
  const rightEdge = left + width;
  const colCount = Math.ceil(width / colW);

  if (materialId === 'bamboo') {
    for (let k = 0; k < colCount; k++) {
      const colRight = rightEdge - k * colW;
      const colLeft = Math.max(left, colRight - colW);
      const slatW = colRight - colLeft;
      const slatGrad = ctx.createLinearGradient(colRight, 0, colLeft, 0);
      slatGrad.addColorStop(0, '#c89c5e');
      slatGrad.addColorStop(0.22, '#ddb97e');
      slatGrad.addColorStop(0.68, '#d4ac6e');
      slatGrad.addColorStop(0.91, '#bd9052');
      slatGrad.addColorStop(0.95, '#68431b');
      slatGrad.addColorStop(0.985, '#462a0e');
      slatGrad.addColorStop(1, '#9d723b');
      ctx.fillStyle = slatGrad;
      ctx.fillRect(colLeft, top, slatW, height);
    }
    return;
  }

  const lineColor =
    materialId === 'tang'
      ? 'rgba(112, 68, 22, 0.34)'
      : materialId === 'ming'
        ? 'rgba(42, 36, 30, 0.28)'
        : materialId === 'qing'
          ? 'rgba(184, 51, 39, 0.36)'
          : 'rgba(168, 58, 46, 0.32)';

  for (let k = 1; k <= colCount; k++) {
    const lineX = rightEdge - k * colW;
    if (lineX <= left + 1) break;

    // 清代折页立体阴影，精确落在 4 列红格线上（绝不压字）
    if (materialId === 'qing' && k % 4 === 0) {
      const creaseGrad = ctx.createLinearGradient(lineX + 5, 0, lineX - 1, 0);
      creaseGrad.addColorStop(0, 'rgba(110, 74, 22, 0)');
      creaseGrad.addColorStop(0.85, 'rgba(110, 74, 22, 0.16)');
      creaseGrad.addColorStop(1, 'rgba(255, 250, 226, 0.48)');
      ctx.fillStyle = creaseGrad;
      ctx.fillRect(lineX - 1, top, 6, height);
    }

    ctx.fillStyle = lineColor;
    ctx.fillRect(lineX - 0.5, top, 1, height);
  }
}

function drawBambooCord(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.fillStyle = '#4a2c11';
  ctx.fillRect(x, y, w, h);
  for (let sx = x; sx < x + w; sx += 12) {
    ctx.fillStyle = '#7a5126';
    ctx.fillRect(sx + 2, y, 4, h);
    ctx.fillStyle = '#3b220c';
    ctx.fillRect(sx + 6, y, 3, h);
  }
  ctx.fillStyle = 'rgba(255, 224, 170, 0.32)';
  ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.fillRect(x, y + h, w, 1.5);
  ctx.restore();
}

function drawVerticalGlyph(
  ctx: CanvasRenderingContext2D,
  ch: string,
  cx: number,
  cy: number,
  fontSize: number
) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (ROTATE_VERTICAL_CHARS.has(ch)) {
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(ch, 0, 0);
  } else if (RIGHT_OFFSET_WIDE_PUNCT.has(ch)) {
    ctx.fillText(ch, cx + fontSize * 0.32, cy - fontSize * 0.16);
  } else if (RIGHT_OFFSET_MID_PUNCT.has(ch)) {
    ctx.fillText(ch, cx + fontSize * 0.18, cy - fontSize * 0.14);
  } else {
    ctx.fillText(ch, cx, cy);
  }
  ctx.restore();
}

function drawRedSeal(
  ctx: CanvasRenderingContext2D,
  stamp: [string, string, string, string],
  cx: number,
  cy: number,
  size: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-5 * Math.PI) / 180);
  const half = size / 2;

  drawRoundedRect(ctx, -half, -half, size, size, 3);
  ctx.fillStyle = 'rgba(181, 39, 26, 0.07)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#b5271a';
  ctx.stroke();

  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(181, 39, 26, 0.38)';
  ctx.strokeRect(-half + 3, -half + 3, size - 6, size - 6);

  ctx.fillStyle = '#b5271a';
  ctx.font = `900 ${Math.round(size * 0.31)}px ${SERIF_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const q = size * 0.23;
  // 2x2 田字排列（与 HTML .seal-big 保持一致）
  ctx.fillText(stamp[0], -q, -q);
  ctx.fillText(stamp[1], q, -q);
  ctx.fillText(stamp[2], -q, q);
  ctx.fillText(stamp[3], q, q);
  ctx.restore();
}

function drawQrCard(
  ctx: CanvasRenderingContext2D,
  url: string,
  x: number,
  y: number,
  cardSize: number
) {
  const qr = generateQrMatrix(url);
  const pad = 6;
  const captionH = 15;
  const qrArea = cardSize - pad * 2;
  const totalH = cardSize + captionH;

  ctx.save();
  drawRoundedRect(ctx, x, y, cardSize, totalH, 5);
  ctx.fillStyle = '#f5ecd8';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#c69a4b';
  ctx.stroke();

  // Quiet zone = 2 modules on each side for reliable scanning
  const quiet = 2;
  const totalMods = qr.size + quiet * 2;
  const modSize = qrArea / totalMods;
  const originX = x + pad;
  const originY = y + pad;

  ctx.fillStyle = '#20140a';
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        const mx = originX + (c + quiet) * modSize;
        const my = originY + (r + quiet) * modSize;
        ctx.fillRect(mx, my, Math.ceil(modSize * 100) / 100 + 0.08, Math.ceil(modSize * 100) / 100 + 0.08);
      }
    }
  }

  // 紧凑朱红中心「門」小印（占矩阵宽度 <= 14%，M 级纠错可轻松容错直扫）
  const badgeOuter = qrArea * 0.16;
  const badgeInner = badgeOuter - 3;
  const bx = originX + qrArea / 2;
  const by = originY + qrArea / 2;
  drawRoundedRect(ctx, bx - badgeOuter / 2, by - badgeOuter / 2, badgeOuter, badgeOuter, 2.5);
  ctx.fillStyle = '#f5ecd8';
  ctx.fill();
  drawRoundedRect(ctx, bx - badgeInner / 2, by - badgeInner / 2, badgeInner, badgeInner, 1.8);
  ctx.fillStyle = '#b92b1e';
  ctx.fill();
  ctx.fillStyle = '#fff7e6';
  ctx.font = `700 ${Math.max(8, Math.round(badgeInner * 0.72))}px ${SERIF_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('門', bx, by + 0.5);

  // Caption
  ctx.fillStyle = '#4b2d18';
  ctx.font = `700 9.5px ${BRUSH_BODY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('扫码重勘此夜', x + cardSize / 2, y + cardSize + captionH / 2 - 1);
  ctx.restore();
}

/**
 * 无码纯净印章版右下角朱砂勘印（零二维码、零网址，适配社交平台无损晒图）
 */
function drawPureSealCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cardSize: number
) {
  const captionH = 15;
  const totalH = cardSize + captionH;
  ctx.save();
  drawRoundedRect(ctx, x, y, cardSize, totalH, 5);
  ctx.fillStyle = '#201610';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(214, 169, 87, 0.56)';
  ctx.stroke();

  drawRoundedRect(ctx, x + 4, y + 4, cardSize - 8, totalH - 8, 3);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(185, 43, 30, 0.42)';
  ctx.stroke();

  // 朱砂 2x2 方印：实录院勘
  const sealSize = Math.round(cardSize * 0.62);
  const cx = x + cardSize / 2;
  const cy = y + cardSize / 2 + 1;
  drawRedSeal(ctx, ['实', '录', '院', '勘'], cx, cy, sealSize);

  ctx.fillStyle = '#e8cfa0';
  ctx.font = `700 9.5px ${BRUSH_BODY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(PURE_SEAL_CAPTION, x + cardSize / 2, y + cardSize + captionH / 2 - 2);
  ctx.restore();
}

const MARK_STYLES: Record<VerdictMarkKind, { ch: string; bg: string; fg: string; bd: string }> = {
  truth: { ch: '实', bg: '#3f8f7b', fg: '#f3fffb', bd: '#6ad1b7' },
  official: { ch: '曲', bg: '#9b732e', fg: '#fff6dc', bd: '#e2b866' },
  scapegoat: { ch: '代', bg: '#9d3024', fg: '#ffebe8', bd: '#e46e60' },
  doubt: { ch: '疑', bg: '#3d3935', fg: '#cbd5e1', bd: '#78716c' },
};

const POSTER_LOGO_URL = '/favicon.svg';
let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;
let cachedLogoImg: HTMLImageElement | null = null;

/**
 * 预加载同源官方徽标 /favicon.svg（带缓存与超时兜底，避免 Canvas 导出漏画或跨域污染）
 */
export async function ensurePosterLogoLoaded(timeoutMs = 1500): Promise<HTMLImageElement | null> {
  if (cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
    return cachedLogoImg;
  }
  if (typeof Image === 'undefined') {
    return null;
  }
  if (!cachedLogoPromise) {
    cachedLogoPromise = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      let settled = false;
      const done = (result: HTMLImageElement | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (result) cachedLogoImg = result;
        else cachedLogoPromise = null;
        resolve(result);
      };
      const timer = setTimeout(() => done(null), Math.max(200, timeoutMs));
      img.onload = () => done(img.naturalWidth > 0 ? img : null);
      img.onerror = () => done(null);
      img.src = POSTER_LOGO_URL;
    });
  }
  return cachedLogoPromise;
}

/**
 * 同步矢量绘制《羅生門》官方重檐宫门朱砂徽标（与 Emblem.tsx / public/favicon.svg 几何一致，2x Retina 无损清晰）
 */
export function drawRashomonLogoVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void {
  const s = size / 48;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // 朱砂印框与深漆底
  drawRoundedRect(ctx, 2.5, 2.5, 43, 43, 5);
  ctx.fillStyle = '#1d1611';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#c63b2b';
  ctx.stroke();

  // 上层屋檐
  ctx.fillStyle = '#c63b2b';
  ctx.beginPath();
  ctx.moveTo(10, 17);
  ctx.quadraticCurveTo(24, 9, 38, 17);
  ctx.lineTo(35, 18.6);
  ctx.quadraticCurveTo(24, 13.4, 13, 18.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(15, 18.4, 18, 3);

  // 下层屋檐
  ctx.beginPath();
  ctx.moveTo(7, 25);
  ctx.quadraticCurveTo(24, 17.5, 41, 25);
  ctx.lineTo(37.6, 26.8);
  ctx.quadraticCurveTo(24, 21.6, 10.4, 26.8);
  ctx.closePath();
  ctx.fill();

  // 双立柱
  ctx.fillRect(13, 26.5, 2.6, 13);
  ctx.fillRect(32.4, 26.5, 2.6, 13);

  // 门缝暖金烛光晕
  const glow = ctx.createRadialGradient(24, 34, 0.5, 24, 34, 9);
  glow.addColorStop(0, 'rgba(255, 216, 138, 0.58)');
  glow.addColorStop(1, 'rgba(255, 154, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(24, 34, 9, 0, Math.PI * 2);
  ctx.fill();

  // 半掩朱门与透光门缝
  ctx.fillStyle = '#c63b2b';
  ctx.fillRect(17.6, 27.5, 5.6, 12);
  ctx.fillRect(25.6, 27.5, 4.8, 12);
  ctx.fillStyle = '#ffd88a';
  ctx.fillRect(23.2, 27.5, 2.4, 12);

  // 台阶
  ctx.fillStyle = '#c63b2b';
  ctx.fillRect(10, 39.6, 28, 2.2);

  ctx.restore();
}

function drawPosterBrandLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  logoImage?: HTMLImageElement | null
): void {
  const img = logoImage ?? cachedLogoImg;
  if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
    try {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x, y, size, size);
      ctx.restore();
      return;
    } catch {
      // 图片不可绘制时无缝回退至同款矢量徽标
    }
  }
  drawRashomonLogoVector(ctx, x, y, size);
}

export interface RenderPosterOptions {
  redacted?: boolean;
  pureSeal?: boolean;
  scale?: number;
  logoImage?: HTMLImageElement | null;
}

/**
 * 纯 Canvas 2D 程序化绘制 2× 高清严格 9:16（900×1600）竖屏定稿卷宗分享长图（100% 几何对齐、0 压线）
 */
export function renderSharePosterCanvas(
  doc: ChronicleDocument,
  options: RenderPosterOptions = {}
): HTMLCanvasElement {
  const redacted = Boolean(options.redacted);
  const pureSeal = Boolean(options.pureSeal);
  const scale = options.scale ?? 2;
  // 严格 9:16 比例：450 × 800（2× 输出 900 × 1600）
  const W = 450;
  const H = 800;
  const isBamboo = doc.material.id === 'bamboo';
  const frameMargin = isBamboo ? 0 : 12;
  const innerW = W - frameMargin * 2;
  const colW = isBamboo ? 36 : 34;
  const maxCols = Math.floor(innerW / colW);

  // 组装逐字列表（附防剧透标记）
  const bodyChars: VerticalChar[] = [];
  for (const item of doc.clauses) {
    const segs = splitClauseRedaction(item.clause, item.redact, redacted);
    for (const seg of segs) {
      for (const ch of seg.text) {
        bodyChars.push({ ch, redacted: seg.redacted });
      }
    }
  }

  // 测量底部按语与钩子所需高度，将剩余空间完整分配给古籍竖排格心，保证画布严格 450×800（9:16）
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = `500 12.5px ${BRUSH_BODY_FONT}`;
  const footTextW = innerW - 24 - 62; // 留出右侧朱印 48px + gap
  const commentFull = `${doc.commentaryLabel}${doc.commentary}`;
  const commentLines = wrapHorizontalLines(mctx, commentFull, footTextW);
  const signLine = `—— ${doc.authorRole} · 执笔定稿${doc.redGloss ? `  【朱批：${doc.redGloss}】` : ''}`;
  mctx.font = `500 11px ${BRUSH_BODY_FONT}`;
  const signLines = wrapHorizontalLines(mctx, signLine, footTextW);

  const ribbonH = 44;
  const docHeadH = isBamboo ? 48 : 38;
  const docFootH = Math.max(
    isBamboo ? 94 : 82,
    commentLines.length * 20 + signLines.length * 16 + (isBamboo ? 38 : 26)
  );

  mctx.font = `500 13px ${BRUSH_BODY_FONT}`;
  const hookLines = wrapHorizontalLines(mctx, `“${doc.hook}”`, W - 44);
  const hookH = hookLines.length * 20 + 4;
  const qrSize = 96;
  const colophonH = Math.max(176, 16 + hookH + 14 + (qrSize + 18) + 16);

  const docSectionH = H - ribbonH - colophonH;
  const vrlH = Math.max(280, docSectionH - frameMargin * 2 - docHeadH - docFootH);

  // 动态计算竖排字距与字号，确保任意长度卷宗都在严格 9:16 格心内舒展不溢出
  const availBodyCols = Math.max(1, maxCols - 1);
  const neededRowsForBody = Math.ceil((bodyChars.length + availBodyCols) / availBodyCols);
  const rowsPerCol = Math.max(15, neededRowsForBody);
  const bodyCharStep = Math.min(20.5, Math.max(14.5, (vrlH - 34) / rowsPerCol));
  const bodyFontSize = Math.min(16.5, Math.max(12.5, bodyCharStep * 0.84));
  const titleCharStep = Math.min(22, Math.max(16, (vrlH - 32) / Math.max(1, doc.docTitle.length)));
  const titleFontSize = Math.min(19, Math.max(14.5, titleCharStep * 0.86));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // 1. 顶部品牌缎带（左上角官方徽标 + 羅生門题字 + 副标题 + 右侧卷名签）
  ctx.fillStyle = '#16100b';
  ctx.fillRect(0, 0, W, ribbonH);
  ctx.fillStyle = 'rgba(214, 169, 87, 0.34)';
  ctx.fillRect(0, ribbonH - 1, W, 1);

  const logoSize = 24;
  const logoX = 12;
  const logoY = (ribbonH - logoSize) / 2;
  drawPosterBrandLogo(ctx, logoX, logoY, logoSize, options.logoImage);

  const titleStartX = logoX + logoSize + 8;
  ctx.fillStyle = '#f6e7c8';
  ctx.font = `700 16.5px ${SERIF_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const brandChars = ['羅', '生', '門'];
  const brandGap = 2.5;
  let brandCursorX = titleStartX;
  for (let i = 0; i < brandChars.length; i++) {
    const ch = brandChars[i];
    ctx.fillText(ch, brandCursorX, ribbonH / 2 + 0.5);
    brandCursorX += ctx.measureText(ch).width + (i < brandChars.length - 1 ? brandGap : 0);
  }

  const subStartX = brandCursorX + 8;
  const subText = '古风历史公案实录';
  ctx.fillStyle = '#d6a957';
  ctx.font = `500 10.5px ${SERIF_FONT}`;
  ctx.fillText(subText, subStartX, ribbonH / 2 + 1);
  const leftEdgeEnd = subStartX + ctx.measureText(subText).width;

  // 右侧门类与卷名标签（动态防碰撞，绝不与左侧副标题重叠）
  const catText = `${doc.categoryLabel} · 《${doc.caseTitle}》`;
  ctx.font = `500 11px ${BRUSH_BODY_FONT}`;
  const maxCatW = Math.max(106, W - 14 - (leftEdgeEnd + 10));
  const catW = Math.min(maxCatW, ctx.measureText(catText).width + 16);
  drawRoundedRect(ctx, W - 14 - catW, ribbonH / 2 - 12, catW, 24, 3);
  ctx.strokeStyle = 'rgba(214, 169, 87, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ebd096';
  ctx.textAlign = 'center';
  ctx.fillText(catText, W - 14 - catW / 2, ribbonH / 2 + 0.5, catW - 8);

  // 2. 古籍载体卷宗区
  const docTop = ribbonH;
  drawMaterialBase(ctx, doc.material.id, 0, docTop, W, docSectionH);

  const innerX = frameMargin;
  const innerY = docTop + frameMargin;
  const innerH = docSectionH - frameMargin * 2;

  // 非竹简双边线框
  if (!isBamboo) {
    const borderCol =
      doc.material.id === 'tang'
        ? 'rgba(108, 64, 20, 0.72)'
        : doc.material.id === 'ming'
          ? '#2b251f'
          : doc.material.id === 'qing'
            ? '#b83327'
            : '#a63a2e';
    const outerCol =
      doc.material.id === 'tang'
        ? 'rgba(108, 64, 20, 0.34)'
        : doc.material.id === 'ming'
          ? 'rgba(43, 37, 31, 0.42)'
          : doc.material.id === 'qing'
            ? 'rgba(184, 51, 39, 0.46)'
            : 'rgba(166, 58, 46, 0.42)';

    ctx.strokeStyle = outerCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(innerX - 3.5, innerY - 3.5, innerW + 7, innerH + 7);
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(innerX, innerY, innerW, innerH);
  }

  // 2a. 卷宗头栏（横排）
  ctx.fillStyle = isBamboo ? 'rgba(54, 32, 10, 0.16)' : 'rgba(255, 248, 232, 0.24)';
  ctx.fillRect(innerX, innerY, innerW, docHeadH);
  ctx.fillStyle = 'rgba(120, 80, 38, 0.28)';
  ctx.fillRect(innerX, innerY + docHeadH - 1, innerW, 1);

  const headCenterY = isBamboo ? innerY + docHeadH - 14 : innerY + docHeadH / 2;
  ctx.font = `700 11px ${BRUSH_BODY_FONT}`;
  const hdrW = ctx.measureText(doc.docHeader).width + 16;
  drawRoundedRect(ctx, innerX + 12, headCenterY - 10, hdrW, 20, 2);
  ctx.fillStyle = isBamboo ? 'rgba(54, 30, 10, 0.82)' : 'rgba(166, 58, 46, 0.08)';
  ctx.fill();
  ctx.strokeStyle = isBamboo ? '#9e733c' : 'rgba(140, 42, 28, 0.52)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = isBamboo ? '#f3d7a3' : '#7c2216';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(doc.docHeader, innerX + 12 + hdrW / 2, headCenterY + 0.5);

  ctx.fillStyle = isBamboo ? '#241508' : '#3b2816';
  ctx.font = `600 11px ${BRUSH_BODY_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(doc.eraCode, innerX + innerW - 12, headCenterY + 0.5);

  // 2b. 中间正文格心（右起竖排 + 严格列居中 0 压线！）
  const vrlTop = innerY + docHeadH;
  drawGridLinesRightAligned(ctx, doc.material.id, innerX, vrlTop, innerW, vrlH, colW);

  // 右边缘对齐基准
  const rightEdge = innerX + innerW;
  const inkColor = isBamboo ? '#1b1106' : '#19120c';

  // 列 0：篇题（右起第一列）
  ctx.save();
  ctx.fillStyle = '#120c07';
  ctx.font = `700 ${titleFontSize}px ${BRUSH_TITLE_FONT}`;
  ctx.shadowColor = 'rgba(24, 16, 10, 0.32)';
  ctx.shadowBlur = 1.2;
  ctx.shadowOffsetX = 0.4;
  ctx.shadowOffsetY = 0.4;
  const titleX = rightEdge - colW / 2;
  let ty = vrlTop + 18;
  for (const ch of doc.docTitle) {
    drawVerticalGlyph(ctx, ch, titleX, ty, titleFontSize);
    ty += titleCharStep;
  }
  ctx.restore();

  // 按列分字（带竖排避头点，避免逗号/句号落在新列首位）
  const bodyColumns: VerticalChar[][] = [];
  let cursor = 0;
  while (cursor < bodyChars.length && bodyColumns.length < availBodyCols) {
    let end = Math.min(bodyChars.length, cursor + rowsPerCol);
    // 若下一列首字是标点且本列富余，把末字移入下一列（保留至少 2 字）
    if (
      end < bodyChars.length &&
      NO_LINE_START_PUNCT.has(bodyChars[end].ch) &&
      end - cursor > 2 &&
      bodyColumns.length < availBodyCols - 1
    ) {
      end -= 1;
    }
    bodyColumns.push(bodyChars.slice(cursor, end));
    cursor = end;
  }

  // 列 1..N：四条浅文言正文（精确落于 colX = rightEdge - colIdx * colW - colW / 2）
  ctx.save();
  ctx.font = `500 ${bodyFontSize}px ${BRUSH_BODY_FONT}`;
  for (let i = 0; i < bodyColumns.length; i++) {
    const colIdx = i + 1;
    const colX = rightEdge - colIdx * colW - colW / 2;
    const colStartY = vrlTop + 20;
    const colSlice = bodyColumns[i];

    let runStart = -1;
    const flushRedactBar = (startRow: number, endRow: number) => {
      const barW = colW - 8;
      const barTop = colStartY + startRow * bodyCharStep - bodyCharStep / 2 + 1;
      const barH = (endRow - startRow) * bodyCharStep - 2;
      drawRoundedRect(ctx, colX - barW / 2, barTop, barW, barH, 2);
      ctx.fillStyle = '#1a1410';
      ctx.fill();
      ctx.strokeStyle = 'rgba(184, 51, 39, 0.72)';
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    for (let r = 0; r < colSlice.length; r++) {
      if (colSlice[r].redacted) {
        if (runStart < 0) runStart = r;
      } else {
        if (runStart >= 0) {
          flushRedactBar(runStart, r);
          runStart = -1;
        }
      }
    }
    if (runStart >= 0) flushRedactBar(runStart, colSlice.length);

    // 正常落墨文字（微洇墨质感）
    ctx.fillStyle = inkColor;
    ctx.shadowColor = isBamboo ? 'rgba(255, 232, 185, 0.25)' : 'rgba(24, 16, 10, 0.28)';
    ctx.shadowBlur = 1;
    ctx.shadowOffsetX = 0.3;
    ctx.shadowOffsetY = 0.4;
    for (let r = 0; r < colSlice.length; r++) {
      if (colSlice[r].redacted) continue;
      const cy = colStartY + r * bodyCharStep;
      drawVerticalGlyph(ctx, colSlice[r].ch, colX, cy, bodyFontSize);
    }
    ctx.shadowBlur = 0;
  }
  ctx.restore();

  // 2c. 卷宗尾栏（横排按语 + 落款 + 朱印）
  const footTop = vrlTop + vrlH;
  ctx.fillStyle = isBamboo ? 'rgba(54, 32, 10, 0.14)' : 'rgba(255, 248, 232, 0.2)';
  ctx.fillRect(innerX, footTop, innerW, docFootH);
  ctx.fillStyle = 'rgba(120, 80, 38, 0.28)';
  ctx.fillRect(innerX, footTop, innerW, 1);

  let cyText = footTop + 18;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < commentLines.length; i++) {
    const line = commentLines[i];
    if (i === 0 && line.startsWith(doc.commentaryLabel)) {
      ctx.font = `700 12px ${BRUSH_BODY_FONT}`;
      ctx.fillStyle = '#8f2218';
      ctx.fillText(doc.commentaryLabel, innerX + 12, cyText);
      const lblW = ctx.measureText(doc.commentaryLabel).width;
      ctx.font = `500 12px ${BRUSH_BODY_FONT}`;
      ctx.fillStyle = inkColor;
      ctx.fillText(line.slice(doc.commentaryLabel.length), innerX + 12 + lblW, cyText);
    } else {
      ctx.font = `500 12px ${BRUSH_BODY_FONT}`;
      ctx.fillStyle = inkColor;
      ctx.fillText(line, innerX + 12, cyText);
    }
    cyText += 19;
  }

  cyText += 2;
  ctx.font = `500 10.5px ${BRUSH_BODY_FONT}`;
  for (const sLine of signLines) {
    const glossIdx = doc.redGloss ? sLine.indexOf('【朱批：') : -1;
    if (glossIdx >= 0) {
      const before = sLine.slice(0, glossIdx);
      const after = sLine.slice(glossIdx);
      ctx.fillStyle = 'rgba(25, 18, 12, 0.72)';
      ctx.fillText(before, innerX + 12, cyText);
      const bw = ctx.measureText(before).width;
      ctx.fillStyle = '#b5271a';
      ctx.font = `700 10.5px ${BRUSH_BODY_FONT}`;
      ctx.fillText(after, innerX + 12 + bw, cyText);
      ctx.font = `500 10.5px ${BRUSH_BODY_FONT}`;
    } else {
      ctx.fillStyle = 'rgba(25, 18, 12, 0.72)';
      ctx.fillText(sLine, innerX + 12, cyText);
    }
    cyText += 15;
  }

  // 右下方形朱砂篆印
  const sealCx = innerX + innerW - 34;
  const sealCy = footTop + (isBamboo ? docFootH - 36 : docFootH / 2);
  drawRedSeal(ctx, doc.stamp, sealCx, sealCy, 44);

  // 竹简上下韦编麻绳（置于头尾外缘，绝不遮字）
  if (isBamboo) {
    drawBambooCord(ctx, 0, docTop + 8, W, 6);
    drawBambooCord(ctx, 0, docTop + docSectionH - 14, W, 6);
  }

  // 3. 底部牌记战绩区 + 真实可扫二维码
  const colTop = docTop + docSectionH;
  const colGrad = ctx.createLinearGradient(0, colTop, 0, H);
  colGrad.addColorStop(0, '#1d1610');
  colGrad.addColorStop(1, '#130e0a');
  ctx.fillStyle = colGrad;
  ctx.fillRect(0, colTop, W, colophonH);
  ctx.fillStyle = 'rgba(214, 169, 87, 0.45)';
  ctx.fillRect(0, colTop, W, 2);

  // 钩子金句
  const hookTop = colTop + 16;
  ctx.fillStyle = '#c63b2b';
  ctx.fillRect(16, hookTop, 2.5, hookH - 2);
  ctx.fillStyle = '#f4dfae';
  ctx.font = `500 13px ${BRUSH_BODY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  hookLines.forEach((line, i) => {
    ctx.fillText(line, 26, hookTop + 9 + i * 20);
  });

  // 左下战绩 + 右下二维码 / 无码纯净印章（96×111 逻辑尺寸 -> 2× 192px，缩至 400px 仍极清可扫）
  const statsTop = hookTop + hookH + 14;
  const qrX = W - 16 - qrSize;
  if (pureSeal) {
    drawPureSealCard(ctx, qrX, statsTop - 2, qrSize);
  } else {
    drawQrCard(ctx, doc.shareUrl, qrX, statsTop - 2, qrSize);
  }

  // 疑点定稿四字印格
  ctx.fillStyle = 'rgba(239, 228, 204, 0.68)';
  ctx.font = `500 11.5px ${SERIF_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('疑点定稿', 16, statsTop + 12);

  let sqX = 72;
  for (const cl of doc.clauses) {
    const st = MARK_STYLES[cl.kind];
    drawRoundedRect(ctx, sqX, statsTop + 3, 18, 18, 2);
    ctx.fillStyle = st.bg;
    ctx.fill();
    ctx.strokeStyle = st.bd;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = st.fg;
    ctx.font = `800 10px ${SERIF_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(st.ch, sqX + 9, statsTop + 12.5);
    sqX += 22;
  }

  ctx.fillStyle = '#f5d58b';
  ctx.font = `700 12px ${SERIF_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`还原 ${doc.truthCount}/${doc.totalFacts}`, sqX + 6, statsTop + 12.5);

  // 统计胶囊
  const shortGrade = doc.grade.split(' · ')[0] || doc.grade;
  const pills = [
    `勘破 ${doc.rulesCleared}/${doc.totalRules} (${doc.coveragePct}%)`,
    `对质 ${doc.turns} 回`,
    `余烛 ${doc.candles} 支`,
    shortGrade,
  ];
  let px = 16;
  let py = statsTop + 32;
  const maxPillRight = qrX - 12;
  ctx.font = `500 11px ${SERIF_FONT}`;
  for (const p of pills) {
    const pw = ctx.measureText(p).width + 14;
    if (px + pw > maxPillRight && px > 16) {
      px = 16;
      py += 25;
    }
    drawRoundedRect(ctx, px, py, pw, 21, 4);
    ctx.fillStyle = 'rgba(214, 169, 87, 0.13)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(214, 169, 87, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e8d4ab';
    ctx.textAlign = 'center';
    ctx.fillText(p, px + pw / 2, py + 11);
    px += pw + 6;
  }

  // 短链文字（无码纯净印章版彻底移除网址，改为朱砂勘印牌记）
  const urlY = Math.max(py + 34, statsTop + 92);
  ctx.textAlign = 'left';
  if (pureSeal) {
    ctx.fillStyle = 'rgba(226, 184, 102, 0.92)';
    ctx.font = `600 11.5px ${BRUSH_BODY_FONT}`;
    ctx.fillText(PURE_SEAL_COLOPHON_TEXT, 16, urlY, qrX - 28);
  } else {
    ctx.fillStyle = 'rgba(214, 169, 87, 0.88)';
    ctx.font = `500 10px ${MONO_FONT}`;
    ctx.fillText(doc.shortShareUrl, 16, urlY, qrX - 28);
  }

  return canvas;
}
