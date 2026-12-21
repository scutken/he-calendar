/**
 * 色彩解析、预计算与感知空间（OKLab）平滑插值工具。
 * 用于构建期预编译静态 CSS 变量、运行时业务派生变量（兼容 uTools，不依赖 color-mix()）
 * 以及 24 节气 30 秒连续流转动画的自然过渡。
 */

export function parseColor(color) {
  if (color && typeof color === 'object') {
    return {
      r: Number(color.r) || 0,
      g: Number(color.g) || 0,
      b: Number(color.b) || 0,
      a: color.a === undefined ? 1 : Number(color.a),
    };
  }

  const value = String(color || '').trim();

  if (value.startsWith('#')) {
    let hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex
        .split('')
        .map((ch) => ch + ch)
        .join('');
    }
    if (hex.length === 6) {
      const int = Number.parseInt(hex, 16);
      return {
        r: (int >> 16) & 255,
        g: (int >> 8) & 255,
        b: int & 255,
        a: 1,
      };
    }
    if (hex.length === 8) {
      const int = Number.parseInt(hex, 16);
      return {
        r: (int >>> 24) & 255,
        g: (int >>> 16) & 255,
        b: (int >>> 8) & 255,
        a: (int & 255) / 255,
      };
    }
  }

  const match = value.match(/rgba?\(([^)]+)\)/i);
  if (match) {
    const [r, g, b, a = '1'] = match[1].split(',').map((part) => part.trim());
    return {
      r: Number.parseFloat(r) || 0,
      g: Number.parseFloat(g) || 0,
      b: Number.parseFloat(b) || 0,
      a: Number.parseFloat(a),
    };
  }

  if (value.toLowerCase() === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  return { r: 0, g: 0, b: 0, a: 1 };
}

export function toRgba({ r, g, b, a = 1 }) {
  const rr = Math.max(0, Math.min(255, Math.round(r)));
  const gg = Math.max(0, Math.min(255, Math.round(g)));
  const bb = Math.max(0, Math.min(255, Math.round(b)));
  const aa = Math.max(0, Math.min(1, Number(a)));
  const alphaStr = Number(aa.toFixed(3)).toString();
  return `rgba(${rr}, ${gg}, ${bb}, ${alphaStr})`;
}

export function toHex(color) {
  const { r, g, b } = parseColor(color);
  const hex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export function mixColors(color1, color2, weight = 0.5) {
  const c1 = parseColor(color1);
  const c2 = parseColor(color2);
  const w1 = Math.max(0, Math.min(1, weight));
  const w2 = 1 - w1;

  return toRgba({
    r: c1.r * w1 + c2.r * w2,
    g: c1.g * w1 + c2.g * w2,
    b: c1.b * w1 + c2.b * w2,
    a: c1.a * w1 + c2.a * w2,
  });
}

function srgbToLinear(c) {
  const v = Math.max(0, Math.min(255, c)) / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(v) {
  const clamped = Math.max(0, Math.min(1, v));
  const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

function rgbToOklab({ r, g, b }) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function oklabToRgb({ L, a, b }) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return {
    r: linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

/**
 * 在 OKLab 感知均匀色彩空间内平滑插值（t=0 返回 colorA，t=1 返回 colorB）。
 * 相比直接 RGB 插值，跨色相过渡（如黄→绿→桃红→蓝）不发灰、明度过渡更自然。
 */
export function mixColorsOklab(colorA, colorB, t = 0.5) {
  const c1 = parseColor(colorA);
  const c2 = parseColor(colorB);
  const k = Math.max(0, Math.min(1, t));
  const lab1 = rgbToOklab(c1);
  const lab2 = rgbToOklab(c2);

  const mixed = oklabToRgb({
    L: lab1.L + (lab2.L - lab1.L) * k,
    a: lab1.a + (lab2.a - lab1.a) * k,
    b: lab1.b + (lab2.b - lab1.b) * k,
  });

  const alpha = c1.a + (c2.a - c1.a) * k;
  if (alpha >= 0.999) {
    return toHex(mixed);
  }
  return toRgba({ ...mixed, a: alpha });
}

export function withAlpha(color, alpha) {
  const parsed = parseColor(color);
  return toRgba({ ...parsed, a: alpha });
}

export function relativeLuminance(color) {
  const { r, g, b } = parseColor(color);
  const linear = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(color1, color2) {
  const l1 = relativeLuminance(color1);
  const l2 = relativeLuminance(color2);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

/**
 * 将带透明度的前景色合成到不透明底色上，用于准确计算半透明徽章底色的实际对比度。
 */
export function compositeOver(fg, bg) {
  const f = parseColor(fg);
  const b = parseColor(bg);
  const a = Math.max(0, Math.min(1, f.a));
  return toHex({
    r: f.r * a + b.r * (1 - a),
    g: f.g * a + b.g * (1 - a),
    b: f.b * a + b.b * (1 - a),
    a: 1,
  });
}

/**
 * 在 OKLab 空间内最小幅度压深或提亮前景色，保证对指定底色达到目标 WCAG 对比度（默认 AA 4.5:1）。
 */
export function ensureContrast(fg, bg, minRatio = 4.5, goalColor = null) {
  if (contrastRatio(fg, bg) >= minRatio) {
    return toHex(fg);
  }
  const goal = goalColor || (relativeLuminance(bg) > 0.25 ? '#121110' : '#ffffff');
  let lo = 0;
  let hi = 1;
  let best = goal;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    const candidate = mixColorsOklab(fg, goal, mid);
    if (contrastRatio(candidate, bg) >= minRatio) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

/**
 * 按 WCAG 对比度自动选择更清晰的深/浅前景色。
 * 默认比较 dark 与 light 各自对底色的真实对比度（数学最优分界点 L≈0.20）；
 * 如显式传入 threshold，则回退为按相对亮度阈值判断。
 */
export function readableOn(color, dark = '#1c1917', light = '#ffffff', threshold = null) {
  if (typeof threshold === 'number') {
    return relativeLuminance(color) > threshold ? dark : light;
  }
  return contrastRatio(color, dark) >= contrastRatio(color, light) ? dark : light;
}
