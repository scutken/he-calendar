/**
 * @heshe/theme/atmosphere — 克制而精细的中国风天象与岁时氛围引擎（Canvas 2D · 零依赖）
 *
 * 设计哲学：少而精，不喧宾夺主，细细琢磨见物理细节。
 * 仅在精选的 5 大节气 + 4 大传统节令 + 2 款隐藏秘色触发，其余节气与静态色保持静谧留白：
 * - 节气（5）：惊蛰（远雷桃夭）/ 清明（三层烟雨与溅起水花涟漪）/ 大暑（呼吸流萤）/ 寒露（空气动力学落枫）/ 大雪（三层景深静雪）
 * - 节令（4）：岁朝（升空垂柳烟花）/ 上元（三层景深孔明灯海）/ 端午（烟波水纹与艾叶）/ 中秋（云掩明月银边与金桂）
 * - 秘色（2）：千里江山（青绿岚烟与泥金微芒）/ 汝窑天青（蝉翼开片与釉面流光）
 */

export const CURATED_ATMOSPHERE_MAP = {
  'solar-jingzhe': 'jingzhe',
  'solar-qingming': 'qingming',
  'solar-dashu': 'dashu',
  'solar-hanlu': 'hanlu',
  'solar-daxue': 'daxue',
  'fest-spring': 'spring',
  'fest-lantern': 'lantern',
  'fest-dragon': 'dragon',
  'fest-midautumn': 'midautumn',
  'easter-qianli': 'qianli',
  'easter-ruyao': 'ruyao',
};

export function resolveAtmosphereScene(paletteOrId) {
  if (!paletteOrId) return null;
  if (typeof paletteOrId === 'string') {
    return CURATED_ATMOSPHERE_MAP[paletteOrId] || null;
  }
  const key = paletteOrId.cssId || paletteOrId.id;
  return CURATED_ATMOSPHERE_MAP[key] || null;
}

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 偏向左右留白边缘取 X 坐标，避免大元素遮挡中央正文 */
function randEdgeX(width, edgeBand = 0.26) {
  if (Math.random() < 0.5) return rand(width * 0.02, width * edgeBand);
  return rand(width * (1 - edgeBand), width * 0.98);
}

/** 构造汝窑蝉翼开片折线分支 */
function buildCrackleSegments(ox, oy, baseAngle, depth = 0) {
  const segs = [];
  let x = ox;
  let y = oy;
  let ang = baseAngle;
  const steps = depth === 0 ? Math.floor(rand(6, 10)) : Math.floor(rand(3, 6));
  for (let i = 0; i < steps; i++) {
    const len = rand(22, 48) * (depth === 0 ? 1 : 0.68);
    ang += rand(-0.42, 0.42);
    const nx = x + Math.cos(ang) * len;
    const ny = y + Math.sin(ang) * len;
    segs.push({ x1: x, y1: y, x2: nx, y2: ny, secondary: depth > 0 });
    if (depth < 1 && Math.random() < 0.52) {
      const side = Math.random() < 0.5 ? 1 : -1;
      segs.push(...buildCrackleSegments(nx, ny, ang + side * rand(0.55, 1.08), depth + 1));
    }
    x = nx;
    y = ny;
  }
  return segs;
}

/** 绘制逼真五裂枫叶剪影 */
function drawMapleLeaf(ctx, size) {
  ctx.beginPath();
  // 叶柄起点
  ctx.moveTo(0, size * 0.65);
  ctx.lineTo(0, size * 0.3);
  // 左下小裂
  ctx.lineTo(-size * 0.42, size * 0.34);
  ctx.lineTo(-size * 0.28, size * 0.12);
  // 左中主裂
  ctx.lineTo(-size * 0.78, -size * 0.04);
  ctx.lineTo(-size * 0.36, -size * 0.14);
  // 顶中主裂
  ctx.lineTo(-size * 0.44, -size * 0.48);
  ctx.lineTo(-size * 0.16, -size * 0.34);
  ctx.lineTo(0, -size * 0.92);
  ctx.lineTo(size * 0.16, -size * 0.34);
  ctx.lineTo(size * 0.44, -size * 0.48);
  // 右中主裂
  ctx.lineTo(size * 0.36, -size * 0.14);
  ctx.lineTo(size * 0.78, -size * 0.04);
  // 右下小裂
  ctx.lineTo(size * 0.28, size * 0.12);
  ctx.lineTo(size * 0.42, size * 0.34);
  ctx.lineTo(0, size * 0.3);
  ctx.closePath();
}

/** 绘制带微缺口的真实桃花瓣 */
function drawPeachPetal(ctx, size) {
  ctx.beginPath();
  ctx.moveTo(0, size * 0.65);
  ctx.bezierCurveTo(-size * 0.62, size * 0.25, -size * 0.58, -size * 0.42, -size * 0.12, -size * 0.62);
  ctx.quadraticCurveTo(0, -size * 0.42, size * 0.12, -size * 0.62);
  ctx.bezierCurveTo(size * 0.58, -size * 0.42, size * 0.62, size * 0.25, 0, size * 0.65);
  ctx.closePath();
}

/** 绘制精细六角雪晶（用于极稀疏近景雪花） */
function drawSnowCrystal(ctx, r) {
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x2 = Math.cos(a) * r;
    const y2 = Math.sin(a) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(x2, y2);
    // 枝杈
    const bx = Math.cos(a) * r * 0.58;
    const by = Math.sin(a) * r * 0.58;
    const br = r * 0.32;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.65) * br, by + Math.sin(a + 0.65) * br);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.65) * br, by + Math.sin(a - 0.65) * br);
  }
}

/**
 * 创建中国风天象氛围渲染器（支持二态开/关 setEnabled，关闭时彻底停帧清空、零开销）。
 * @param {HTMLCanvasElement} canvas
 * @param {{ enabled?: boolean, respectReducedMotion?: boolean }} [options]
 */
export function createAtmosphere(canvas, options = {}) {
  const { enabled: initialEnabled = true, respectReducedMotion = true } = options;
  const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  const reduced =
    respectReducedMotion &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!canvas || !ctx || reduced) {
    return {
      setScene() {},
      setEnabled() {},
      isEnabled: () => false,
      burst() {},
      destroy() {},
      getScene: () => null,
    };
  }

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let enabled = Boolean(initialEnabled);
  let activeScene = null;
  let desiredScene = null;
  let isDark = false;
  let sceneOpacity = 0;
  let fadeTarget = 0;
  let pendingScene = null;
  let raf = 0;
  let lastTs = 0;
  let state = {};
  let celebrationBursts = [];

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (enabled && (activeScene || celebrationBursts.length > 0) && !raf && document.hidden) {
      renderOnce();
    }
  }
  resize();
  window.addEventListener('resize', resize);

  /* ================= 场景初始化 ================= */

  function initScene(scene) {
    if (scene === 'qingming') {
      // 三层景深江南烟雨 + 落点水花 + 涟漪
      const drops = [];
      for (let i = 0; i < 64; i++) {
        const z = i < 28 ? rand(0.2, 0.45) : i < 54 ? rand(0.45, 0.78) : rand(0.78, 1.0);
        drops.push({
          x: rand(-80, width + 140),
          y: rand(-height, height),
          z,
          len: 14 + z * 28,
          speed: 320 + z * 420,
          hitHeader: z > 0.55 && Math.random() < 0.22,
        });
      }
      state = { drops, splashes: [], ripples: [], mistPhase: 0 };
    } else if (scene === 'jingzhe') {
      // 远天柔和春雷 + 7 瓣 3D 翻滚桃花瓣
      const petals = [];
      for (let i = 0; i < 8; i++) {
        const z = i < 2 ? rand(0.35, 0.55) : i < 6 ? rand(0.58, 0.85) : rand(0.9, 1.05);
        petals.push({
          x: rand(-40, width + 40),
          y: rand(-40, height),
          z,
          size: 5.5 + z * 5.5,
          vx: 14 + z * 24,
          vy: 12 + z * 18,
          rot: rand(0, Math.PI * 2),
          vrot: rand(-1.3, 1.3),
          flip: rand(0, Math.PI * 2),
          vflip: rand(1.4, 2.8),
          phase: rand(0, Math.PI * 2),
        });
      }
      state = {
        petals,
        lightningCooldown: rand(4.5, 8.5),
        lightningGlow: 0,
        lightningSecond: 0,
        lightningX: width * 0.78,
      };
    } else if (scene === 'dashu') {
      // 腐草为萤：有机航迹 + 真实生物呼吸频闪 + 景深散景
      const flies = [];
      for (let i = 0; i < 16; i++) {
        const z = i < 6 ? rand(0.35, 0.58) : i < 13 ? rand(0.6, 0.88) : rand(0.92, 1.15);
        flies.push({
          x: z > 0.9 ? randEdgeX(width, 0.28) : rand(width * 0.04, width * 0.96),
          y: rand(height * 0.16, height * 0.92),
          z,
          angle: rand(0, Math.PI * 2),
          turnVel: rand(-0.4, 0.4),
          speed: 8 + z * 14,
          cycle: rand(3.2, 5.8),
          phase: rand(0, 6),
        });
      }
      state = { flies };
    } else if (scene === 'hanlu') {
      // 寒露丹枫：7 片空气动力学摆动五裂枫叶
      const leaves = [];
      for (let i = 0; i < 7; i++) {
        const z = i < 2 ? rand(0.45, 0.65) : i < 6 ? rand(0.68, 0.92) : 1.05;
        leaves.push({
          x: i === 6 ? randEdgeX(width, 0.22) : rand(0, width),
          y: rand(-40, height),
          z,
          size: 8 + z * 7.5,
          swingAmp: rand(32, 62),
          swingFreq: rand(0.85, 1.35),
          phase: rand(0, Math.PI * 2),
          fallSpeed: 16 + z * 16,
          driftX: rand(6, 16),
          hueShift: rand(-10, 14),
        });
      }
      state = { leaves };
    } else if (scene === 'daxue') {
      // 大雪素雪：三层景深飘雪 + 极稀疏 4 朵六角冰晶 + 落地轻融
      const flakes = [];
      for (let i = 0; i < 42; i++) {
        const z = i < 20 ? rand(0.2, 0.46) : i < 38 ? rand(0.48, 0.82) : rand(0.88, 1.1);
        flakes.push({
          x: z > 0.88 ? randEdgeX(width, 0.28) : rand(0, width),
          y: rand(0, height),
          z,
          crystal: i >= 38,
          r: i >= 38 ? rand(5.5, 8.2) : 1.1 + z * 2.4,
          vy: 14 + z * 26,
          swayAmp: rand(8, 22),
          swayFreq: rand(0.45, 0.95),
          rot: rand(0, Math.PI * 2),
          vrot: rand(-0.45, 0.45),
          phase: rand(0, Math.PI * 2),
        });
      }
      state = { flakes };
    } else if (scene === 'spring') {
      // 岁朝朱金：升空拖尾 + 垂柳金菊烟花 + 轻柔金箔
      const foils = [];
      for (let i = 0; i < 16; i++) {
        foils.push({
          x: randEdgeX(width, 0.34),
          y: rand(0, height),
          vx: rand(-7, 7),
          vy: rand(10, 22),
          size: rand(2.2, 4.0),
          rot: rand(0, Math.PI * 2),
          vrot: rand(-1.5, 1.5),
          phase: rand(0, Math.PI * 2),
          gold: Math.random() < 0.72,
        });
      }
      state = {
        foils,
        rockets: [],
        shells: [],
        launchCooldown: 0.4,
      };
    } else if (scene === 'lantern') {
      // 上元灯火：三层景深孔明灯海（远景星灯 + 中景纸灯 + 左右留白偶现近景虚化灯）
      const lanterns = [];
      for (let i = 0; i < 22; i++) {
        const layer = i < 12 ? 0 : i < 20 ? 1 : 2;
        const z = layer === 0 ? rand(0.24, 0.44) : layer === 1 ? rand(0.55, 0.85) : rand(1.05, 1.3);
        lanterns.push({
          layer,
          z,
          x: layer === 2 ? randEdgeX(width, 0.18) : rand(width * 0.04, width * 0.96),
          y: rand(height * 0.06, height * 1.02),
          vy: -(8 + z * 18),
          swayAmp: 6 + z * 14,
          swayFreq: rand(0.45, 0.85),
          phase: rand(0, Math.PI * 2),
        });
      }
      state = { lanterns };
    } else if (scene === 'dragon') {
      // 端午艾青：底部青绿水面同心涟漪 + 稀疏艾蒲细叶
      const ripples = [];
      for (let i = 0; i < 6; i++) {
        ripples.push({
          x: rand(width * 0.08, width * 0.92),
          y: rand(height * 0.72, height * 0.96),
          r: rand(10, 70),
          maxR: rand(75, 135),
          speed: rand(12, 20),
        });
      }
      const leaves = [];
      for (let i = 0; i < 6; i++) {
        leaves.push({
          x: randEdgeX(width, 0.32),
          y: rand(0, height * 0.8),
          vx: rand(26, 48),
          vy: rand(12, 24),
          len: rand(16, 28),
          rot: rand(-0.4, 0.4),
          vrot: rand(-0.8, 0.8),
          phase: rand(0, Math.PI * 2),
        });
      }
      state = { ripples, leaves };
    } else if (scene === 'midautumn') {
      // 中秋桂魄：满月（带月海微影）+ 飘过月面泛银边的薄云 + 稀疏金桂四瓣花
      const clouds = [
        { x: width * 0.72, y: height * 0.17, w: 210, h: 36, vx: 9, alpha: 0.42 },
        { x: width * 0.94, y: height * 0.21, w: 165, h: 28, vx: 6.5, alpha: 0.34 },
      ];
      const blossoms = [];
      for (let i = 0; i < 16; i++) {
        blossoms.push({
          x: rand(width * 0.08, width * 0.98),
          y: rand(0, height),
          vx: rand(-14, -5),
          vy: rand(12, 24),
          size: rand(2.5, 4.2),
          rot: rand(0, Math.PI * 2),
          vrot: rand(-1.6, 1.6),
          phase: rand(0, Math.PI * 2),
        });
      }
      state = { clouds, blossoms };
    } else if (scene === 'qianli') {
      // 千里江山：三层缓慢横移青绿水墨岚烟 + 侧光微闪的矿物泥金粉
      const mists = [
        { x: width * 0.15, y: height * 0.28, rx: 320, ry: 72, vx: 11, hue: 'jade' },
        { x: width * 0.75, y: height * 0.56, rx: 360, ry: 86, vx: -8, hue: 'gold' },
        { x: width * 0.42, y: height * 0.82, rx: 300, ry: 68, vx: 7, hue: 'jade' },
      ];
      const motes = [];
      for (let i = 0; i < 26; i++) {
        motes.push({
          x: rand(0, width),
          y: rand(0, height),
          vx: rand(4, 12),
          vy: rand(-5, 4),
          r: rand(0.9, 2.2),
          phase: rand(0, Math.PI * 2),
          gold: Math.random() < 0.78,
        });
      }
      state = { mists, motes };
    } else if (scene === 'ruyao') {
      // 汝窑天青：边角徐徐生长的蟹爪蝉翼开片 + 偶尔拂过的珍珠釉光带
      state = {
        networks: [spawnCrackleNetwork(), spawnCrackleNetwork()],
        sheenProgress: -0.4,
        sheenCooldown: rand(3.5, 6.5),
      };
    } else {
      state = {};
    }
  }

  function spawnCrackleNetwork() {
    const corners = [
      [rand(0, width * 0.11), rand(64, height * 0.22), rand(0.22, 0.88)],
      [rand(width * 0.89, width), rand(64, height * 0.26), rand(2.26, 2.92)],
      [rand(0, width * 0.13), rand(height * 0.76, height), rand(-0.88, -0.22)],
      [rand(width * 0.87, width), rand(height * 0.74, height), rand(-2.92, -2.26)],
    ];
    const [ox, oy, ang] = corners[Math.floor(Math.random() * corners.length)];
    return {
      segs: buildCrackleSegments(ox, oy, ang, 0),
      progress: 0,
      life: 0,
      maxLife: rand(8, 12),
      growRate: rand(0.22, 0.34),
    };
  }

  function spawnSpringRocket() {
    const x = randEdgeX(width, 0.25);
    const targetY = rand(height * 0.16, height * 0.34);
    state.rockets.push({
      x,
      y: height * 0.68,
      vx: rand(-14, 14),
      vy: -rand(240, 310),
      targetY,
      trail: [],
    });
  }

  function explodeWillowShell(cx, cy, targetList, palette) {
    const count = Math.floor(rand(28, 38));
    const colors = palette || (isDark
      ? ['#F8D57E', '#F07D6E', '#FFEAB0', '#E59A54']
      : ['#C4382E', '#C98F24', '#B22E24', '#D9A438']);
    const sparks = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + rand(-0.07, 0.07);
      const speed = rand(52, 118);
      sparks.push({
        x: cx,
        y: cy,
        px: cx,
        py: cy,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        color: colors[i % colors.length],
        r: rand(1.1, 2.1),
        age: 0,
        maxAge: rand(1.8, 2.6),
        twinklePhase: rand(0, Math.PI * 2),
      });
    }
    targetList.push({ sparks, flash: 1 });
  }

  /* ================= 逐场景精细绘制 ================= */

  function drawQingming(dt) {
    // 顶部极淡江南水雾
    const mistGrad = ctx.createLinearGradient(0, 0, 0, height * 0.38);
    mistGrad.addColorStop(0, isDark ? 'rgba(130, 178, 162, 0.09)' : 'rgba(109, 168, 139, 0.08)');
    mistGrad.addColorStop(1, 'rgba(109, 168, 139, 0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, 0, width, height * 0.38);

    const windRatio = -0.17; // 约 10° 轻风斜雨
    const floorY = height - 18;
    const headerY = 61;

    for (const d of state.drops) {
      d.y += d.speed * dt;
      d.x += d.speed * windRatio * dt;

      // 雨滴撞击书眉下沿产生微溅水珠
      if (d.hitHeader && d.y >= headerY && d.y - d.speed * dt < headerY && state.splashes.length < 24) {
        for (let k = 0; k < 2; k++) {
          state.splashes.push({
            x: d.x,
            y: headerY,
            vx: rand(-34, 24),
            vy: -rand(24, 56),
            age: 0,
            maxAge: rand(0.28, 0.46),
            r: rand(0.9, 1.5),
          });
        }
      }

      // 雨滴落至底部水面：溅起微水珠 + 扩散椭圆涟漪
      if (d.y > floorY) {
        if (d.z > 0.5 && state.ripples.length < 18 && Math.random() < 0.42) {
          state.ripples.push({
            x: clamp(d.x, 12, width - 12),
            y: rand(height - 54, height - 12),
            r: 2,
            maxR: 16 + d.z * 26,
            alpha: 0.2 + d.z * 0.22,
          });
          for (let k = 0; k < 3; k++) {
            state.splashes.push({
              x: d.x,
              y: height - 22,
              vx: rand(-40, 40),
              vy: -rand(40, 88) * d.z,
              age: 0,
              maxAge: rand(0.32, 0.52),
              r: rand(0.9, 1.6),
            });
          }
        }
        d.y = rand(-120, -10);
        d.x = rand(-40, width + 180);
      }

      const alpha = (isDark ? 0.12 : 0.11) + d.z * (isDark ? 0.24 : 0.2);
      ctx.strokeStyle = isDark
        ? `rgba(176, 224, 206, ${alpha})`
        : `rgba(56, 114, 92, ${alpha})`;
      ctx.lineWidth = 0.65 + d.z * 0.75;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * windRatio, d.y - d.len);
      ctx.stroke();
    }

    // 绘制微水花抛物线弹跳
    for (let i = state.splashes.length - 1; i >= 0; i--) {
      const s = state.splashes[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        state.splashes.splice(i, 1);
        continue;
      }
      s.vy += 260 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const a = (1 - s.age / s.maxAge) * (isDark ? 0.55 : 0.46);
      ctx.fillStyle = isDark ? `rgba(190, 232, 214, ${a})` : `rgba(56, 114, 92, ${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 绘制底部透视椭圆涟漪
    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const r = state.ripples[i];
      r.r += 26 * dt;
      if (r.r >= r.maxR) {
        state.ripples.splice(i, 1);
        continue;
      }
      const a = (1 - r.r / r.maxR) * r.alpha;
      ctx.strokeStyle = isDark ? `rgba(176, 224, 206, ${a})` : `rgba(56, 114, 92, ${a})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawJingzhe(dt, t) {
    // 远天云层深处极柔的春雷微光（双脉冲闷雷，克制不刺眼）
    state.lightningCooldown -= dt;
    if (state.lightningCooldown <= 0) {
      state.lightningGlow = 1;
      state.lightningSecond = 0.24;
      state.lightningX = rand(width * 0.62, width * 0.9);
      state.lightningCooldown = rand(8.5, 13.5);
    }
    if (state.lightningSecond > 0) {
      state.lightningSecond -= dt;
      if (state.lightningSecond <= 0) state.lightningGlow = Math.max(state.lightningGlow, 0.72);
    }
    if (state.lightningGlow > 0.01) {
      const rg = ctx.createRadialGradient(state.lightningX, height * 0.06, 10, state.lightningX, height * 0.06, width * 0.36);
      const peak = (isDark ? 0.16 : 0.12) * state.lightningGlow;
      rg.addColorStop(0, isDark ? `rgba(255, 232, 238, ${peak})` : `rgba(255, 244, 246, ${peak})`);
      rg.addColorStop(1, 'rgba(255, 232, 238, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, width, height * 0.52);
      state.lightningGlow *= Math.pow(0.03, dt);
    }

    // 3D 翻滚桃花瓣
    for (const p of state.petals) {
      p.x += (p.vx + Math.sin(t * 1.2 + p.phase) * 14) * dt;
      p.y += (p.vy + Math.cos(t * 0.9 + p.phase) * 5) * dt;
      p.rot += p.vrot * dt;
      p.flip += p.vflip * dt;
      if (p.y > height + 24 || p.x > width + 24) {
        p.y = rand(-30, height * 0.25);
        p.x = rand(-30, width * 0.75);
      }
      const scaleY = 0.28 + Math.abs(Math.cos(p.flip)) * 0.72;
      const shade = Math.cos(p.flip) > 0;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, scaleY);
      const baseAlpha = 0.26 + p.z * 0.26;
      ctx.fillStyle = shade
        ? isDark ? `rgba(247, 178, 194, ${baseAlpha})` : `rgba(232, 134, 154, ${baseAlpha})`
        : isDark ? `rgba(218, 128, 148, ${baseAlpha * 0.85})` : `rgba(198, 96, 118, ${baseAlpha * 0.85})`;
      drawPeachPetal(ctx, p.size);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawDashu(dt, t) {
    // 腐草为萤：有机航迹 + 生物发光曲线 + 景深光斑
    for (const f of state.flies) {
      f.turnVel += rand(-0.9, 0.9) * dt;
      f.turnVel = clamp(f.turnVel, -0.75, 0.75);
      f.angle += f.turnVel * dt;
      f.x += Math.cos(f.angle) * f.speed * dt;
      f.y += Math.sin(f.angle) * f.speed * dt;
      if (f.x < -20) f.x = width + 20;
      if (f.x > width + 20) f.x = -20;
      if (f.y < 64) f.angle = Math.abs(f.angle);
      if (f.y > height - 24) f.angle = -Math.abs(f.angle);

      // 生物脉冲发光包络（暗滑时间长，亮起短促柔和）
      const wave = 0.5 + 0.5 * Math.sin(((t + f.phase) / f.cycle) * Math.PI * 2);
      const pulse = 0.08 + 0.92 * Math.pow(wave, 3.6);
      const haloR = (6 + f.z * 14) * (0.75 + 0.35 * pulse);
      const alpha = pulse * (isDark ? 0.68 : 0.44) * (0.55 + f.z * 0.45);

      const rg = ctx.createRadialGradient(f.x, f.y, 0.5, f.x, f.y, haloR);
      rg.addColorStop(0, isDark ? `rgba(246, 236, 150, ${alpha})` : `rgba(198, 162, 42, ${alpha})`);
      rg.addColorStop(0.35, isDark ? `rgba(214, 206, 92, ${alpha * 0.42})` : `rgba(182, 148, 36, ${alpha * 0.35})`);
      rg.addColorStop(1, 'rgba(214, 206, 92, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(f.x, f.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 萤虫暖亮内核
      if (pulse > 0.35) {
        ctx.fillStyle = isDark
          ? `rgba(255, 252, 210, ${alpha * 1.15})`
          : `rgba(235, 198, 72, ${alpha * 1.1})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 1.1 + f.z * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawHanlu(dt, t) {
    // 寒露落枫：空气动力学摆动 + 五裂真实枫叶剪影
    for (const l of state.leaves) {
      const swayPhase = t * l.swingFreq + l.phase;
      const swayVel = Math.cos(swayPhase) * l.swingAmp;
      // 摆到端点时垂直速度变慢（真实滑翔停顿感）
      const glideFactor = 0.52 + 0.48 * Math.abs(Math.cos(swayPhase));
      l.x += (swayVel + l.driftX) * dt;
      l.y += l.fallSpeed * glideFactor * dt;

      if (l.y > height + 30 || l.x > width + 40) {
        l.y = -24;
        l.x = rand(-20, width * 0.88);
      }

      const tilt = Math.sin(swayPhase) * 0.68;
      const foreshorten = 0.45 + 0.55 * Math.abs(Math.cos(swayPhase * 0.85));
      const a = 0.28 + l.z * 0.3;

      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(tilt);
      ctx.scale(1, foreshorten);
      ctx.fillStyle = isDark
        ? `rgba(228, ${Math.round(118 + l.hueShift)}, 96, ${a})`
        : `rgba(188, ${Math.round(68 + l.hueShift)}, 52, ${a})`;
      drawMapleLeaf(ctx, l.size);
      ctx.fill();

      // 细微叶脉
      ctx.strokeStyle = isDark ? `rgba(255, 210, 180, ${a * 0.35})` : `rgba(120, 34, 24, ${a * 0.28})`;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(0, l.size * 0.58);
      ctx.lineTo(0, -l.size * 0.62);
      ctx.moveTo(0, l.size * 0.1);
      ctx.lineTo(-l.size * 0.48, -sizeFactor(l.size, 0.04));
      ctx.moveTo(0, l.size * 0.1);
      ctx.lineTo(l.size * 0.48, -sizeFactor(l.size, 0.04));
      ctx.stroke();
      ctx.restore();
    }
  }

  function sizeFactor(s, k) {
    return s * k;
  }

  function drawDaxue(dt, t) {
    // 大雪静雪：三层景深飘雪 + 极稀疏六角冰晶 + 落地悄然融化
    for (const f of state.flakes) {
      f.y += f.vy * dt;
      f.x += Math.sin(t * f.swayFreq + f.phase) * f.swayAmp * dt;
      f.rot += f.vrot * dt;
      if (f.y > height + 16) {
        f.y = -16;
        f.x = f.z > 0.88 ? randEdgeX(width, 0.28) : rand(0, width);
      }

      // 接近视口底边 80px 时缓缓融化淡出
      const melt = clamp((height - f.y) / 80, 0, 1);
      const a = melt * ((isDark ? 0.22 : 0.18) + f.z * (isDark ? 0.44 : 0.36));

      if (f.crystal) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.strokeStyle = isDark ? `rgba(232, 242, 250, ${a})` : `rgba(104, 134, 150, ${a})`;
        ctx.lineWidth = 0.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        drawSnowCrystal(ctx, f.r);
        ctx.stroke();
        ctx.restore();
      } else {
        const rg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.5);
        rg.addColorStop(0, isDark ? `rgba(236, 245, 252, ${a})` : `rgba(126, 154, 170, ${a})`);
        rg.addColorStop(1, 'rgba(236, 245, 252, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawWillowShells(list, dt, t) {
    for (let i = list.length - 1; i >= 0; i--) {
      const shell = list[i];
      if (shell.flash > 0.02 && shell.sparks.length) {
        const s0 = shell.sparks[0];
        const fg = ctx.createRadialGradient(s0.x, s0.y, 0, s0.x, s0.y, 72);
        fg.addColorStop(0, `rgba(255, 232, 168, ${shell.flash * (isDark ? 0.22 : 0.14)})`);
        fg.addColorStop(1, 'rgba(255, 232, 168, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(s0.x, s0.y, 72, 0, Math.PI * 2);
        ctx.fill();
        shell.flash *= Math.pow(0.015, dt);
      }

      let alive = 0;
      for (const s of shell.sparks) {
        s.age += dt;
        if (s.age >= s.maxAge) continue;
        alive++;
        s.px = s.x;
        s.py = s.y;
        // 真实空气阻力 + 垂柳柔和重力
        s.vx *= Math.pow(0.22, dt);
        s.vy = s.vy * Math.pow(0.24, dt) + 34 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        const life = 1 - s.age / s.maxAge;
        const twinkle = s.age > s.maxAge * 0.55 ? 0.45 + 0.55 * Math.sin(t * 22 + s.twinklePhase) : 1;
        const alpha = life * twinkle * (isDark ? 0.85 : 0.72);

        // 细长拖尾丝
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = alpha * 0.58;
        ctx.lineWidth = Math.max(0.7, s.r * life);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.px, s.py);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        // 火星头
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (0.45 + 0.55 * life), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (alive === 0) list.splice(i, 1);
    }
  }

  function drawSpring(dt, t) {
    state.launchCooldown -= dt;
    if (state.launchCooldown <= 0 && state.rockets.length < 1 && state.shells.length < 2) {
      spawnSpringRocket();
      state.launchCooldown = rand(2.6, 4.2);
    }

    // 升空引信与柔和尾迹
    for (let i = state.rockets.length - 1; i >= 0; i--) {
      const r = state.rockets[i];
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 10) r.trail.shift();
      r.vy += 180 * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;

      for (let k = 0; k < r.trail.length; k++) {
        const pt = r.trail[k];
        const a = (k / r.trail.length) * (isDark ? 0.55 : 0.42);
        ctx.fillStyle = isDark ? `rgba(255, 224, 148, ${a})` : `rgba(202, 136, 36, ${a})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (r.y <= r.targetY || r.vy >= -25) {
        explodeWillowShell(r.x, r.y, state.shells);
        state.rockets.splice(i, 1);
      }
    }

    drawWillowShells(state.shells, dt, t);

    // 轻柔翻转金箔
    for (const f of state.foils) {
      f.x += (f.vx + Math.sin(t * 1.1 + f.phase) * 8) * dt;
      f.y += f.vy * dt;
      f.rot += f.vrot * dt;
      if (f.y > height + 12) {
        f.y = -12;
        f.x = randEdgeX(width, 0.34);
      }
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(t * 2.2 + f.phase)));
      ctx.fillStyle = f.gold
        ? isDark ? 'rgba(246, 212, 118, 0.46)' : 'rgba(208, 152, 38, 0.4)'
        : isDark ? 'rgba(238, 112, 98, 0.38)' : 'rgba(196, 52, 42, 0.3)';
      ctx.fillRect(-f.size / 2, -f.size / 2, f.size, f.size * 0.7);
      ctx.restore();
    }
  }

  function drawLantern(dt, t) {
    for (const l of state.lanterns) {
      l.y += l.vy * dt;
      const x = l.x + Math.sin(t * l.swayFreq + l.phase) * l.swayAmp;
      if (l.y < -50) {
        l.y = height + 40;
        l.x = l.layer === 2 ? randEdgeX(width, 0.18) : rand(width * 0.04, width * 0.96);
      }
      const flicker = 0.86 + Math.sin(t * 4.5 + l.phase) * 0.1 + Math.sin(t * 9.3 + l.phase) * 0.04;

      // 远景千灯：柔和星点暖光
      if (l.layer === 0) {
        const r = 6 + l.z * 14;
        const g = ctx.createRadialGradient(x, l.y, 0.5, x, l.y, r);
        g.addColorStop(0, isDark ? `rgba(255, 214, 128, ${0.52 * flicker})` : `rgba(226, 138, 42, ${0.36 * flicker})`);
        g.addColorStop(1, 'rgba(255, 190, 88, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, l.y, r, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      // 中景/近景孔明灯：暖光晕 + 纸灯轮廓 + 竹圈暗边 + 呼吸烛芯 + 微晃红穗
      const w = 13 * l.z;
      const h = 18 * l.z;
      const nearSoft = l.layer === 2 ? 0.78 : 1;

      const glow = ctx.createRadialGradient(x, l.y + h * 0.12, 1, x, l.y, 32 * l.z);
      glow.addColorStop(0, isDark ? `rgba(255, 206, 108, ${0.44 * flicker * nearSoft})` : `rgba(232, 146, 48, ${0.32 * flicker * nearSoft})`);
      glow.addColorStop(1, 'rgba(255, 180, 72, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, l.y, 32 * l.z, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(x, l.y);
      const bodyGrad = ctx.createLinearGradient(0, -h * 0.55, 0, h * 0.5);
      bodyGrad.addColorStop(0, isDark ? `rgba(214, 106, 44, ${0.78 * nearSoft})` : `rgba(196, 86, 32, ${0.62 * nearSoft})`);
      bodyGrad.addColorStop(0.65, isDark ? `rgba(248, 174, 72, ${0.86 * flicker * nearSoft})` : `rgba(232, 138, 46, ${0.72 * flicker * nearSoft})`);
      bodyGrad.addColorStop(1, isDark ? `rgba(255, 232, 160, ${0.9 * flicker * nearSoft})` : `rgba(248, 196, 104, ${0.82 * flicker * nearSoft})`);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(-w * 0.44, -h * 0.48);
      ctx.quadraticCurveTo(0, -h * 0.68, w * 0.44, -h * 0.48);
      ctx.quadraticCurveTo(w * 0.64, 0, w * 0.33, h * 0.48);
      ctx.lineTo(-w * 0.33, h * 0.48);
      ctx.quadraticCurveTo(-w * 0.64, 0, -w * 0.44, -h * 0.48);
      ctx.closePath();
      ctx.fill();

      // 底部细竹口框
      ctx.strokeStyle = isDark ? `rgba(120, 52, 22, ${0.55 * nearSoft})` : `rgba(130, 56, 20, ${0.42 * nearSoft})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-w * 0.32, h * 0.48);
      ctx.lineTo(w * 0.32, h * 0.48);
      ctx.stroke();

      // 呼吸烛芯
      ctx.fillStyle = `rgba(255, 250, 220, ${0.95 * flicker * nearSoft})`;
      ctx.beginPath();
      ctx.arc(0, h * 0.25, 2.1 * l.z, 0, Math.PI * 2);
      ctx.fill();

      // 细红灯穗
      ctx.strokeStyle = isDark ? `rgba(236, 102, 82, ${0.55 * nearSoft})` : `rgba(186, 58, 44, ${0.45 * nearSoft})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.48);
      ctx.lineTo(Math.sin(t * 2.2 + l.phase) * 2.4, h * 0.48 + 5.5 * l.z);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawDragon(dt, t) {
    // 底部烟波同心双环水纹
    for (const r of state.ripples) {
      r.r += r.speed * dt;
      if (r.r > r.maxR) {
        r.r = 8;
        r.x = rand(width * 0.08, width * 0.92);
        r.y = rand(height * 0.72, height * 0.96);
      }
      const fade = Math.sin((r.r / r.maxR) * Math.PI);
      const a = fade * (isDark ? 0.24 : 0.2);
      ctx.strokeStyle = isDark ? `rgba(136, 208, 174, ${a})` : `rgba(48, 118, 86, ${a})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (r.r > 22) {
        ctx.strokeStyle = isDark ? `rgba(136, 208, 174, ${a * 0.5})` : `rgba(48, 118, 86, ${a * 0.5})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.r * 0.65, r.r * 0.17, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 稀疏弯弧艾蒲/竹叶掠过边角
    for (const l of state.leaves) {
      l.x += l.vx * dt;
      l.y += (l.vy + Math.sin(t * 1.8 + l.phase) * 10) * dt;
      l.rot += l.vrot * dt;
      if (l.x > width + 36 || l.y > height + 36) {
        l.x = rand(-40, width * 0.45);
        l.y = rand(-20, height * 0.35);
      }
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.fillStyle = isDark ? 'rgba(130, 204, 168, 0.44)' : 'rgba(54, 126, 90, 0.36)';
      ctx.beginPath();
      ctx.moveTo(-l.len * 0.5, 0);
      ctx.quadraticCurveTo(0, -l.len * 0.24, l.len * 0.5, 0);
      ctx.quadraticCurveTo(0, l.len * 0.14, -l.len * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMidautumn(dt, t) {
    const mx = width * 0.88;
    const my = height * 0.18;
    const moonR = 26;
    const breathe = 0.94 + Math.sin(t * 0.7) * 0.06;

    // 三层瑞利大气月晕
    const halo = ctx.createRadialGradient(mx, my, moonR * 0.7, mx, my, moonR * 5.2 * breathe);
    halo.addColorStop(0, isDark ? 'rgba(255, 240, 186, 0.28)' : 'rgba(224, 184, 72, 0.22)');
    halo.addColorStop(0.35, isDark ? 'rgba(244, 214, 134, 0.12)' : 'rgba(224, 184, 72, 0.09)');
    halo.addColorStop(1, 'rgba(244, 214, 134, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, moonR * 5.2 * breathe, 0, Math.PI * 2);
    ctx.fill();

    // 满月本体 + 柔和月海暗影
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, moonR, 0, Math.PI * 2);
    ctx.clip();
    const moonBody = ctx.createRadialGradient(mx - 6, my - 6, 4, mx, my, moonR);
    moonBody.addColorStop(0, isDark ? 'rgba(255, 249, 224, 0.72)' : 'rgba(242, 212, 118, 0.52)');
    moonBody.addColorStop(1, isDark ? 'rgba(232, 204, 132, 0.56)' : 'rgba(212, 170, 64, 0.36)');
    ctx.fillStyle = moonBody;
    ctx.fillRect(mx - moonR, my - moonR, moonR * 2, moonR * 2);

    // 柔和月海影（桂影意象）
    ctx.fillStyle = isDark ? 'rgba(176, 152, 98, 0.18)' : 'rgba(164, 126, 44, 0.16)';
    ctx.beginPath();
    ctx.ellipse(mx - 5, my - 2, 11, 8, -0.3, 0, Math.PI * 2);
    ctx.ellipse(mx + 7, my + 6, 9, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 薄云缓缓横过月轮 —— 靠近月轮时边缘实时泛出暖银镶边（silver lining）！
    for (const c of state.clouds) {
      c.x += c.vx * dt;
      if (c.x - c.w > width + 40) c.x = width * 0.55 - c.w;
      const distToMoon = Math.hypot(c.x - mx, c.y - my);
      const proximity = clamp(1 - distToMoon / 170, 0, 1);

      const cg = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, c.w * 0.55);
      cg.addColorStop(0, isDark ? `rgba(26, 24, 20, ${c.alpha})` : `rgba(244, 238, 222, ${c.alpha * 1.1})`);
      cg.addColorStop(1, 'rgba(26, 24, 20, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.55, c.h * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // 月光银边高光
      if (proximity > 0.05) {
        const rimX = c.x + (mx - c.x) * 0.22;
        const rimY = c.y + (my - c.y) * 0.22;
        const rg = ctx.createRadialGradient(rimX, rimY, 2, rimX, rimY, c.w * 0.36);
        rg.addColorStop(0, isDark ? `rgba(255, 246, 204, ${0.26 * proximity})` : `rgba(255, 238, 170, ${0.24 * proximity})`);
        rg.addColorStop(1, 'rgba(255, 246, 204, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(rimX, rimY, c.w * 0.36, c.h * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 稀疏四瓣金桂飘落
    for (const p of state.blossoms) {
      p.x += (p.vx + Math.sin(t * 1.3 + p.phase) * 10) * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.y > height + 12 || p.x < -12) {
        p.y = -10;
        p.x = rand(width * 0.16, width + 24);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = isDark ? 'rgba(247, 218, 122, 0.52)' : 'rgba(202, 148, 32, 0.42)';
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(p.size * 0.46, 0, p.size * 0.44, p.size * 0.25, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawQianli(dt, t) {
    // 青绿水墨云岚缓缓横向渗流
    for (const m of state.mists) {
      m.x += m.vx * dt;
      if (m.vx > 0 && m.x - m.rx > width + 40) m.x = -m.rx;
      if (m.vx < 0 && m.x + m.rx < -40) m.x = width + m.rx;

      const mg = ctx.createRadialGradient(m.x, m.y, 10, m.x, m.y, m.rx);
      if (m.hue === 'jade') {
        mg.addColorStop(0, isDark ? 'rgba(95, 179, 170, 0.13)' : 'rgba(59, 138, 130, 0.1)');
      } else {
        mg.addColorStop(0, isDark ? 'rgba(220, 178, 92, 0.1)' : 'rgba(200, 142, 56, 0.085)');
      }
      mg.addColorStop(1, 'rgba(59, 138, 130, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, m.rx, m.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 侧光下微微反光的矿物泥金微尘
    for (const p of state.motes) {
      p.x += p.vx * dt;
      p.y += (p.vy + Math.sin(t * 0.9 + p.phase) * 5) * dt;
      if (p.x > width + 10) p.x = -10;
      if (p.y < -10) p.y = height + 10;
      if (p.y > height + 10) p.y = -10;

      const glint = Math.pow(0.5 + 0.5 * Math.sin(t * 2.2 + p.phase), 2.5);
      const a = 0.12 + 0.52 * glint;
      ctx.fillStyle = p.gold
        ? isDark ? `rgba(244, 206, 118, ${a})` : `rgba(196, 138, 42, ${a * 0.85})`
        : isDark ? `rgba(128, 214, 202, ${a * 0.8})` : `rgba(48, 132, 124, ${a * 0.72})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRuyao(dt) {
    // 边角徐徐生长的汝窑蝉翼开片（主裂纹 + 极淡双线高光）
    if (state.networks.length < 3 && Math.random() < dt * 0.3) {
      state.networks.push(spawnCrackleNetwork());
    }
    for (let i = state.networks.length - 1; i >= 0; i--) {
      const net = state.networks[i];
      net.life += dt;
      net.progress = Math.min(1, net.progress + net.growRate * dt);
      const fadeIn = Math.min(1, net.life / 0.9);
      const fadeOut = clamp(1 - Math.max(0, net.life - (net.maxLife - 2.6)) / 2.6, 0, 1);
      const alpha = fadeIn * fadeOut * (isDark ? 0.38 : 0.34);

      const count = Math.ceil(net.segs.length * net.progress);
      ctx.lineCap = 'round';
      for (let s = 0; s < count; s++) {
        const seg = net.segs[s];
        const segA = seg.secondary ? alpha * 0.55 : alpha;
        // 极细开片暗纹
        ctx.strokeStyle = isDark
          ? `rgba(176, 224, 232, ${segA})`
          : `rgba(54, 114, 125, ${segA})`;
        ctx.lineWidth = seg.secondary ? 0.75 : 1.1;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        // 伴生微弱珍珠釉边高光
        ctx.strokeStyle = isDark
          ? `rgba(240, 252, 255, ${segA * 0.35})`
          : `rgba(255, 255, 255, ${segA * 0.65})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(seg.x1 + 1, seg.y1 + 1);
        ctx.lineTo(seg.x2 + 1, seg.y2 + 1);
        ctx.stroke();
      }

      if (net.life >= net.maxLife) state.networks.splice(i, 1);
    }

    // 偶尔一道极柔的 45° 珍珠釉面反光轻轻拂过
    state.sheenCooldown -= dt;
    if (state.sheenCooldown <= 0 && state.sheenProgress < -0.2) {
      state.sheenProgress = -0.2;
      state.sheenCooldown = rand(7.5, 11.5);
    }
    if (state.sheenProgress >= -0.2 && state.sheenProgress <= 1.35) {
      state.sheenProgress += dt * 0.36;
      const cx = width * state.sheenProgress;
      const grad = ctx.createLinearGradient(cx - 160, 0, cx + 160, height * 0.65);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.5, isDark ? 'rgba(186, 232, 240, 0.055)' : 'rgba(255, 255, 255, 0.16)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      if (state.sheenProgress > 1.35) state.sheenProgress = -0.5;
    }
  }

  /* ================= 主循环与平滑淡入淡出 ================= */

  function drawFrame(ts) {
    if (!enabled) {
      ctx.clearRect(0, 0, width, height);
      raf = 0;
      return;
    }
    if (!activeScene && !pendingScene && celebrationBursts.length === 0 && sceneOpacity <= 0.005) {
      ctx.clearRect(0, 0, width, height);
      raf = 0;
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const t = ts / 1000;

    // 场景平滑交叉淡入淡出
    if (pendingScene !== null && sceneOpacity <= 0.02) {
      activeScene = pendingScene === '__none__' ? null : pendingScene;
      pendingScene = null;
      if (activeScene) {
        initScene(activeScene);
        fadeTarget = 1;
      } else {
        fadeTarget = 0;
      }
    }

    const fadeStep = dt * 2.2;
    if (sceneOpacity < fadeTarget) sceneOpacity = Math.min(fadeTarget, sceneOpacity + fadeStep);
    else if (sceneOpacity > fadeTarget) sceneOpacity = Math.max(fadeTarget, sceneOpacity - fadeStep);

    ctx.clearRect(0, 0, width, height);

    if (activeScene && sceneOpacity > 0.005) {
      ctx.save();
      ctx.globalAlpha = sceneOpacity;
      if (activeScene === 'qingming') drawQingming(dt);
      else if (activeScene === 'jingzhe') drawJingzhe(dt, t);
      else if (activeScene === 'dashu') drawDashu(dt, t);
      else if (activeScene === 'hanlu') drawHanlu(dt, t);
      else if (activeScene === 'daxue') drawDaxue(dt, t);
      else if (activeScene === 'spring') drawSpring(dt, t);
      else if (activeScene === 'lantern') drawLantern(dt, t);
      else if (activeScene === 'dragon') drawDragon(dt, t);
      else if (activeScene === 'midautumn') drawMidautumn(dt, t);
      else if (activeScene === 'qianli') drawQianli(dt, t);
      else if (activeScene === 'ruyao') drawRuyao(dt);
      ctx.restore();
    }

    if (celebrationBursts.length > 0) {
      drawWillowShells(celebrationBursts, dt, t);
    }

    raf = requestAnimationFrame(drawFrame);
  }

  function ensureRunning() {
    if (enabled && !raf && !document.hidden && (activeScene || pendingScene || celebrationBursts.length > 0)) {
      lastTs = 0;
      raf = requestAnimationFrame(drawFrame);
    }
  }

  function renderOnce() {
    if (pendingScene !== null) {
      activeScene = pendingScene === '__none__' ? null : pendingScene;
      pendingScene = null;
      if (activeScene) initScene(activeScene);
    }
    sceneOpacity = activeScene ? 1 : 0;
    fadeTarget = sceneOpacity;
    const now = performance.now();
    lastTs = now - 32;
    drawFrame(now);
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function onVisibility() {
    if (document.hidden && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else {
      ensureRunning();
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  function applyDesiredScene(darkChanged = false) {
    if (!enabled) {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      activeScene = null;
      pendingScene = null;
      sceneOpacity = 0;
      fadeTarget = 0;
      celebrationBursts = [];
      ctx.clearRect(0, 0, width, height);
      return;
    }

    if (desiredScene === activeScene && pendingScene === null) {
      if (darkChanged && activeScene && document.hidden) renderOnce();
      return;
    }

    if (!activeScene || sceneOpacity <= 0.05) {
      activeScene = desiredScene;
      pendingScene = null;
      if (activeScene) {
        initScene(activeScene);
        fadeTarget = 1;
        if (document.hidden) renderOnce();
        ensureRunning();
      } else {
        fadeTarget = 0;
        ctx.clearRect(0, 0, width, height);
      }
    } else {
      pendingScene = desiredScene || '__none__';
      fadeTarget = 0;
      if (document.hidden) renderOnce();
      ensureRunning();
    }
  }

  return {
    setScene(paletteOrScene, darkMode = false) {
      const darkChanged = isDark !== Boolean(darkMode);
      isDark = Boolean(darkMode);
      desiredScene =
        typeof paletteOrScene === 'string' && Object.values(CURATED_ATMOSPHERE_MAP).includes(paletteOrScene)
          ? paletteOrScene
          : resolveAtmosphereScene(paletteOrScene);
      applyDesiredScene(darkChanged);
    },

    setEnabled(nextEnabled) {
      const next = Boolean(nextEnabled);
      if (next === enabled) return;
      enabled = next;
      applyDesiredScene(false);
    },

    isEnabled() {
      return enabled;
    },

    burst(kind = 'easter') {
      if (!enabled) return;
      const pal =
        kind === 'easter'
          ? ['#3B8A82', '#C88E38', '#7CC6BE', '#F0D078']
          : undefined;
      explodeWillowShell(width * 0.2, height * 0.22, celebrationBursts, pal);
      explodeWillowShell(width * 0.8, height * 0.2, celebrationBursts, pal);
      ensureRunning();
    },

    getScene() {
      return enabled ? activeScene : null;
    },

    destroy() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      ctx.clearRect(0, 0, width, height);
    },
  };
}

/**
 * 一行绑定 ThemeManager 与天象画布：自动同步二态动效开关（motion !== 'off'）与当前配色天象。
 */
export function bindAtmosphere(manager, canvas, options = {}) {
  const controller = createAtmosphere(canvas, options);
  const unsub = manager.subscribe(
    (state) => {
      controller.setEnabled(state.motion !== 'off');
      controller.setScene(state.activePalette, state.isDark);
    },
    { immediate: true }
  );
  return {
    controller,
    destroy() {
      unsub();
      controller.destroy();
    },
  };
}
