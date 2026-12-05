import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();

function createCachedTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeat?: boolean; srgb?: boolean }
): THREE.CanvasTexture {
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  if (opts?.srgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (opts?.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cache.set(key, tex);
  return tex;
}

export function getSnowRoadTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    'snow_road',
    512,
    512,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#d8e7ff');
      grad.addColorStop(0.14, '#eef5ff');
      grad.addColorStop(0.5, '#f6faff');
      grad.addColorStop(0.86, '#eef5ff');
      grad.addColorStop(1, '#d8e7ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft blue snow-carve speed grooves
      ctx.strokeStyle = 'rgba(176, 205, 248, 0.42)';
      for (let i = 0; i < 42; i++) {
        const x = ((i * 37) % w) + 4;
        ctx.lineWidth = 2 + (i % 3);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Three distinct lane runner tracks (Left, Center, Right)
      const laneCenters = [w * 0.2, w * 0.5, w * 0.8];
      for (const cx of laneCenters) {
        // Soft recessed center bed
        const laneGrad = ctx.createLinearGradient(cx - 46, 0, cx + 46, 0);
        laneGrad.addColorStop(0, 'rgba(182, 208, 250, 0)');
        laneGrad.addColorStop(0.5, 'rgba(186, 212, 252, 0.34)');
        laneGrad.addColorStop(1, 'rgba(182, 208, 250, 0)');
        ctx.fillStyle = laneGrad;
        ctx.fillRect(cx - 46, 0, 92, h);

        // Twin sled runner grooves per lane
        for (const offset of [-18, 18]) {
          ctx.fillStyle = 'rgba(155, 190, 245, 0.55)';
          ctx.fillRect(cx + offset - 3, 0, 6, h);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.fillRect(cx + offset + 3, 0, 3, h);
        }
      }

      // Subtle snowbanks & sparkles
      for (let i = 0; i < 180; i++) {
        const x = (i * 97) % w;
        const y = (i * 151) % h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(198,220,255,0.5)';
        ctx.beginPath();
        ctx.arc(x, y, 1.5 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: true }
  );
}

export function getGingerbreadTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    'gingerbread',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#b5652a';
      ctx.fillRect(0, 0, w, h);

      // Warm baked cookie grain
      for (let i = 0; i < 650; i++) {
        const x = (i * 73) % w;
        const y = (i * 139) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 64, 18, 0.25)' : 'rgba(222, 146, 78, 0.22)';
        ctx.fillRect(x, y, 3, 3);
      }

      // White piped royal-icing scallop bands
      ctx.strokeStyle = '#fff9f0';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      for (const bandY of [42, 134, 220]) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 32) {
          ctx.arc(x + 16, bandY, 16, 0, Math.PI, false);
        }
        ctx.stroke();
      }

      // Colorful gumdrop dots
      const colors = ['#ef4444', '#22c55e', '#facc15', '#38bdf8'];
      for (let row = 0; row < 3; row++) {
        const y = 78 + row * 82;
        for (let col = 0; col < 6; col++) {
          const x = 22 + col * 42;
          ctx.fillStyle = colors[(row + col) % colors.length];
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.beginPath();
          ctx.arc(x - 2, y - 2, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    { repeat: true }
  );
}

export function getGlowingWindowTexture(): THREE.CanvasTexture {
  return createCachedTexture('glowing_window', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // Outer white royal-icing frame
    ctx.fillStyle = '#fff8ee';
    ctx.beginPath();
    ctx.arc(w / 2, 102, 92, Math.PI, 0, false);
    ctx.lineTo(w / 2 + 92, 226);
    ctx.lineTo(w / 2 - 92, 226);
    ctx.closePath();
    ctx.fill();

    // Warm golden glowing window pane
    const glow = ctx.createRadialGradient(w / 2, 124, 16, w / 2, 130, 108);
    glow.addColorStop(0, '#fff7b2');
    glow.addColorStop(0.45, '#ffe875');
    glow.addColorStop(1, '#ff9e2c');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(w / 2, 102, 76, Math.PI, 0, false);
    ctx.lineTo(w / 2 + 76, 212);
    ctx.lineTo(w / 2 - 76, 212);
    ctx.closePath();
    ctx.fill();

    // Wooden muntins (cross bars)
    ctx.strokeStyle = '#7c3a14';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w / 2, 26);
    ctx.lineTo(w / 2, 212);
    ctx.moveTo(w / 2 - 76, 128);
    ctx.lineTo(w / 2 + 76, 128);
    ctx.stroke();

    // White icing window sill
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(22, 212, w - 44, 22);
  });
}

export function getCandyCaneTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    'candy_cane',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#e81e30';
      const stripeW = 42;
      for (let i = -h; i < w + h; i += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + stripeW, 0);
        ctx.lineTo(i + stripeW - h, h);
        ctx.lineTo(i - h, h);
        ctx.closePath();
        ctx.fill();
      }

      // Glossy peppermint sheen
      const sheen = ctx.createLinearGradient(0, 0, w, 0);
      sheen.addColorStop(0, 'rgba(255,255,255,0.25)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
      sheen.addColorStop(1, 'rgba(255,255,255,0.2)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);
    },
    { repeat: true }
  );
}

export function getWoodSlatTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    'wood_slat',
    256,
    256,
    (ctx, w, h) => {
      const planks = 4;
      const pw = w / planks;
      for (let p = 0; p < planks; p++) {
        const g = ctx.createLinearGradient(p * pw, 0, (p + 1) * pw, 0);
        g.addColorStop(0, '#96511c');
        g.addColorStop(0.35, '#c47735');
        g.addColorStop(0.75, '#b26527');
        g.addColorStop(1, '#7c3d10');
        ctx.fillStyle = g;
        ctx.fillRect(p * pw, 0, pw, h);

        // Wood grain streaks
        ctx.strokeStyle = 'rgba(92, 42, 10, 0.24)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const x = p * pw + 8 + i * 9;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.bezierCurveTo(x + 4, h * 0.35, x - 4, h * 0.65, x + 2, h);
          ctx.stroke();
        }

        // Plank seam
        ctx.fillStyle = '#4e2308';
        ctx.fillRect(p * pw, 0, 3, h);
      }
    },
    { repeat: true }
  );
}

export function getGoldCoinTexture(): THREE.CanvasTexture {
  return createCachedTexture('gold_coin', 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;

    const grad = ctx.createRadialGradient(cx - 26, cy - 30, 12, cx, cy, 124);
    grad.addColorStop(0, '#fff7a8');
    grad.addColorStop(0.42, '#ffd83d');
    grad.addColorStop(0.84, '#f59e0b');
    grad.addColorStop(1, '#b45309');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();

    // Inner beveled rim
    ctx.strokeStyle = '#fff19c';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#c26706';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 90, 0, Math.PI * 2);
    ctx.stroke();

    // Raised 5-point golden star emblem
    const drawStar = (radiusOuter: number, radiusInner: number, dy: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? radiusOuter : radiusInner;
        const x = cx + Math.cos(angle) * r;
        const y = cy + dy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };

    drawStar(64, 28, 5, '#b45309');
    drawStar(62, 27, 0, '#fff4a3');
  });
}

export function getChocolateTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    'chocolate',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#fff5e6';
      ctx.fillRect(0, 0, w, h);

      const rows = 4;
      const cols = 4;
      const bh = h / rows;
      const bw = w / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * bw + offset;
          const y = r * bh;
          ctx.fillStyle = (r + c) % 2 === 0 ? '#4e2613' : '#66331b';
          ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);

          // Bevel highlight
          ctx.fillStyle = 'rgba(255, 224, 190, 0.14)';
          ctx.fillRect(x + 5, y + 5, bw - 10, 7);
        }
      }
    },
    { repeat: true }
  );
}

export function getLollipopSwirlTexture(): THREE.CanvasTexture {
  return createCachedTexture('lollipop_swirl', 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const palette = ['#ef4444', '#ffffff', '#34d399', '#ffffff', '#facc15', '#ffffff'];
    const slices = palette.length;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    for (let s = 0; s < slices; s++) {
      ctx.fillStyle = palette[s];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const baseAngle = (s / slices) * Math.PI * 2;
      const nextAngle = ((s + 1) / slices) * Math.PI * 2;
      for (let r = 0; r <= 128; r += 4) {
        const twist = r * 0.032;
        ctx.lineTo(cx + Math.cos(baseAngle + twist) * r, cy + Math.sin(baseAngle + twist) * r);
      }
      for (let r = 128; r >= 0; r -= 4) {
        const twist = r * 0.032;
        ctx.lineTo(cx + Math.cos(nextAngle + twist) * r, cy + Math.sin(nextAngle + twist) * r);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Glossy candy highlight
    const gloss = ctx.createRadialGradient(cx - 34, cy - 36, 8, cx, cy, 120);
    gloss.addColorStop(0, 'rgba(255,255,255,0.55)');
    gloss.addColorStop(0.5, 'rgba(255,255,255,0)');
    gloss.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = gloss;
    ctx.fillRect(0, 0, w, h);
  });
}

export function getSnowSpriteTexture(): THREE.CanvasTexture {
  return createCachedTexture('snow_sprite', 64, 64, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.45, 'rgba(235, 246, 255, 0.85)');
    grad.addColorStop(1, 'rgba(220, 238, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}
