import { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Sparkles, Sun, Sunrise, Users, Utensils } from 'lucide-react';
import { playBubbleSound, playTapSound, playWaterDropSound } from '../lib/sound';
import type { PublicProfile } from '../types';

type LightingMood = 'morning' | 'sunset' | 'night';

interface FishEntity {
  id: number;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  baseSpeed: number;
  size: number;
  phase: number;
  bodyColor: string;
  finColor: string;
  bellyColor: string;
  happyUntil: number;
  sayText: string | null;
  sayUntil: number;
  nextBlinkAt: number;
  blinkUntil: number;
}

interface FoodPellet {
  x: number;
  y: number;
  vy: number;
  vx: number;
  radius: number;
  eaten: boolean;
}

interface Bubble {
  x: number;
  y: number;
  vy: number;
  radius: number;
  wobblePhase: number;
  alpha: number;
}

interface WaterRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface SeaPlant {
  xRatio: number;
  heightRatio: number;
  blades: number;
  phase: number;
}

interface Pebble {
  xRatio: number;
  rx: number;
  ry: number;
  yOffset: number;
  shade: 'dark' | 'mid' | 'light';
}

const FISH_PALETTES = [
  { bodyColor: '#171717', finColor: '#C8F55A', bellyColor: '#F5F5F2' },
  { bodyColor: '#C8F55A', finColor: '#171717', bellyColor: '#FFFFFF' },
  { bodyColor: '#FFE75C', finColor: '#171717', bellyColor: '#FFFFFF' },
  { bodyColor: '#A3A3A3', finColor: '#C8F55A', bellyColor: '#FFFFFF' },
  { bodyColor: '#2B2B2B', finColor: '#FFE75C', bellyColor: '#F5F5F2' },
  { bodyColor: '#B8EC3B', finColor: '#FFE75C', bellyColor: '#FFFFFF' },
  { bodyColor: '#F6D93B', finColor: '#C8F55A', bellyColor: '#FFFFFF' },
  { bodyColor: '#525252', finColor: '#C8F55A', bellyColor: '#F5F5F2' },
];

const GREET_LINES = [
  'blub blub!',
  'hai juga!',
  'laperr bg',
  'udah baca suratnya?',
  'makasih udah mampir',
  'sini main lagi!',
  'happy new year!',
  'airnya seger nih',
];

const SEA_PLANTS: SeaPlant[] = [
  { xRatio: 0.06, heightRatio: 0.44, blades: 3, phase: 0.2 },
  { xRatio: 0.12, heightRatio: 0.29, blades: 2, phase: 1.4 },
  { xRatio: 0.31, heightRatio: 0.23, blades: 2, phase: 2.3 },
  { xRatio: 0.69, heightRatio: 0.25, blades: 2, phase: 0.9 },
  { xRatio: 0.85, heightRatio: 0.42, blades: 3, phase: 1.8 },
  { xRatio: 0.94, heightRatio: 0.31, blades: 2, phase: 2.9 },
];

const PEBBLES: Pebble[] = [
  { xRatio: 0.09, rx: 14, ry: 7, yOffset: 10, shade: 'mid' },
  { xRatio: 0.17, rx: 9, ry: 5, yOffset: 8, shade: 'dark' },
  { xRatio: 0.28, rx: 18, ry: 8, yOffset: 11, shade: 'light' },
  { xRatio: 0.41, rx: 11, ry: 6, yOffset: 9, shade: 'mid' },
  { xRatio: 0.56, rx: 16, ry: 7, yOffset: 10, shade: 'dark' },
  { xRatio: 0.66, rx: 10, ry: 5, yOffset: 8, shade: 'light' },
  { xRatio: 0.78, rx: 13, ry: 6, yOffset: 10, shade: 'mid' },
  { xRatio: 0.91, rx: 15, ry: 7, yOffset: 9, shade: 'dark' },
];

const MOOD_ORDER: LightingMood[] = ['morning', 'sunset', 'night'];
const MOOD_META: Record<LightingMood, { label: string; Icon: typeof Sun }> = {
  morning: { label: 'Pagi', Icon: Sun },
  sunset: { label: 'Sore', Icon: Sunrise },
  night: { label: 'Malam', Icon: Moon },
};

export function ScrapbookAquarium({
  profiles,
  embedded = false,
}: {
  profiles: PublicProfile[];
  embedded?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mood, setMood] = useState<LightingMood>('morning');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [fedCount, setFedCount] = useState(0);
  const [greetCount, setGreetCount] = useState(0);

  const moodRef = useRef<LightingMood>(mood);
  moodRef.current = mood;

  const stateRef = useRef<{
    width: number;
    height: number;
    fish: FishEntity[];
    foods: FoodPellet[];
    bubbles: Bubble[];
    ripples: WaterRipple[];
    sparks: SparkParticle[];
    pointer: { x: number; y: number; active: boolean; lastRippleAt: number };
    gatherTarget: { x: number; y: number; until: number } | null;
    hoveredFishId: number | null;
    reducedMotion: boolean;
  }>({
    width: 820,
    height: 300,
    fish: [],
    foods: [],
    bubbles: [],
    ripples: [],
    sparks: [],
    pointer: { x: 0, y: 0, active: false, lastRippleAt: 0 },
    gatherTarget: null,
    hoveredFishId: null,
    reducedMotion: false,
  });

  const fishNamesKey = profiles.map((p) => p.name).join('|');

  const initEntities = useCallback(
    (width: number, height: number) => {
      const names =
        profiles.length > 0
          ? profiles.slice(0, 8).map((p, idx) => ({ id: p.id || idx + 1, name: p.name }))
          : [
              { id: 1, name: 'Marco' },
              { id: 2, name: 'Miya' },
              { id: 3, name: 'Rebel' },
              { id: 4, name: 'Miki' },
              { id: 5, name: 'Sauth' },
            ];

      const existing = stateRef.current.fish;
      const now = performance.now();
      stateRef.current.fish = names.map((item, idx) => {
        const prev = existing[idx];
        const palette = FISH_PALETTES[idx % FISH_PALETTES.length];
        const goingRight = idx % 2 === 0;
        const baseSpeed = 0.72 + (idx % 3) * 0.16;
        return {
          id: item.id,
          name: item.name,
          x: prev ? Math.min(width - 42, Math.max(42, prev.x)) : ((idx + 1) / (names.length + 1)) * width,
          y: prev
            ? Math.min(height - 54, Math.max(42, prev.y))
            : height * (0.26 + ((idx * 17) % 48) / 100),
          vx: prev ? prev.vx : (goingRight ? 1 : -1) * baseSpeed,
          vy: prev ? prev.vy : (idx % 2 === 0 ? 0.14 : -0.11),
          angle: prev ? prev.angle : goingRight ? 0 : Math.PI,
          speed: baseSpeed,
          baseSpeed,
          size: 16 + (idx % 3) * 2,
          phase: idx * 1.15,
          ...palette,
          happyUntil: prev?.happyUntil ?? 0,
          sayText: prev?.sayText ?? null,
          sayUntil: prev?.sayUntil ?? 0,
          nextBlinkAt: prev?.nextBlinkAt ?? now + 2200 + idx * 700,
          blinkUntil: prev?.blinkUntil ?? 0,
        };
      });

      if (stateRef.current.bubbles.length === 0) {
        const initialBubbles: Bubble[] = [];
        for (let i = 0; i < 16; i++) {
          initialBubbles.push({
            x: ((i * 83 + 29) % Math.max(120, Math.floor(width))) || 80,
            y: Math.random() * height,
            vy: 0.45 + Math.random() * 0.65,
            radius: 2 + Math.random() * 3.5,
            wobblePhase: Math.random() * Math.PI * 2,
            alpha: 0.28 + Math.random() * 0.34,
          });
        }
        stateRef.current.bubbles = initialBubbles;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fishNamesKey]
  );

  const spawnSparks = useCallback((x: number, y: number, color = '#FFE75C', count = 7) => {
    const st = stateRef.current;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 0.7 + Math.random() * 1.1;
      st.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.35,
        life: 0,
        maxLife: 34 + Math.random() * 18,
        color,
        size: 2.5 + Math.random() * 2.2,
      });
    }
    if (st.sparks.length > 60) {
      st.sparks = st.sparks.slice(-60);
    }
  }, []);

  const dropFoodAt = useCallback((x: number, y: number, count = 4) => {
    const st = stateRef.current;
    for (let i = 0; i < count; i++) {
      st.foods.push({
        x: Math.min(st.width - 20, Math.max(20, x + (Math.random() - 0.5) * 42)),
        y: Math.min(st.height - 38, Math.max(18, y + (Math.random() - 0.5) * 16)),
        vx: (Math.random() - 0.5) * 0.35,
        vy: 0.55 + Math.random() * 0.35,
        radius: 3.4 + Math.random() * 1.4,
        eaten: false,
      });
    }
    st.ripples.push({
      x,
      y,
      radius: 4,
      maxRadius: 48,
      alpha: 0.55,
    });
    if (st.foods.length > 36) {
      st.foods = st.foods.slice(-36);
    }
  }, []);

  const spawnBubbleStream = useCallback((x?: number, count = 16) => {
    const st = stateRef.current;
    const baseX = x ?? st.width * 0.78;
    for (let i = 0; i < count; i++) {
      st.bubbles.push({
        x: Math.min(st.width - 16, Math.max(16, baseX + (Math.random() - 0.5) * (x ? 30 : st.width * 0.65))),
        y: st.height - 20 - Math.random() * 28,
        vy: 0.8 + Math.random() * 0.95,
        radius: 2.2 + Math.random() * 4.2,
        wobblePhase: Math.random() * Math.PI * 2,
        alpha: 0.38 + Math.random() * 0.36,
      });
    }
    if (st.bubbles.length > 64) {
      st.bubbles = st.bubbles.slice(-64);
    }
  }, []);

  const callAllFish = useCallback(() => {
    const st = stateRef.current;
    const cx = st.width / 2;
    const cy = st.height * 0.48;
    st.gatherTarget = { x: cx, y: cy, until: performance.now() + 2600 };
    st.ripples.push({ x: cx, y: cy, radius: 6, maxRadius: 88, alpha: 0.6 });
    st.ripples.push({ x: cx, y: cy, radius: 2, maxRadius: 56, alpha: 0.45 });
    spawnSparks(cx, cy, '#C8F55A', 10);
    setStatusMessage('Semua ikan lagi ngumpul di tengah!');
  }, [spawnSparks]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stateRef.current.reducedMotion = reducedMotion;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(300, Math.floor(rect.width));
      const height = width < 520 ? 270 : 320;
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      stateRef.current.width = width;
      stateRef.current.height = height;
      initEntities(width, height);
    };

    updateSize();
    const resizeObs = new ResizeObserver(() => updateSize());
    resizeObs.observe(container);

    let rafId = 0;
    const startTime = performance.now();
    let lastAirBubbleAt = startTime;

    const drawFrame = (nowMs: number, stepPhysics: boolean) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const st = stateRef.current;
      const { width, height } = st;
      const t = (nowMs - startTime) * 0.001;
      const activeMood = moodRef.current;
      const isNight = activeMood === 'night';
      const isSunset = activeMood === 'sunset';

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Fresh Lime / Sunny Yellow / Almost Black mood gradients
      const waterGrad = ctx.createLinearGradient(0, 0, 0, height);
      if (isNight) {
        waterGrad.addColorStop(0, '#171717');
        waterGrad.addColorStop(0.6, '#232323');
        waterGrad.addColorStop(1, '#2D2D2D');
      } else if (isSunset) {
        waterGrad.addColorStop(0, '#FFFDF2');
        waterGrad.addColorStop(0.55, '#FFF3B0');
        waterGrad.addColorStop(1, '#FFE75C');
      } else {
        waterGrad.addColorStop(0, '#FFFFFF');
        waterGrad.addColorStop(0.58, '#F5F5F2');
        waterGrad.addColorStop(1, '#E9F8C2');
      }
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Diagonal soft light shafts
      for (let i = 0; i < 4; i++) {
        const rayX = width * (0.12 + i * 0.25) + Math.sin(t * 0.35 + i) * 16;
        const rayGrad = ctx.createLinearGradient(rayX, 0, rayX + 46, height * 0.88);
        if (isNight) {
          rayGrad.addColorStop(0, 'rgba(200, 245, 90, 0.12)');
          rayGrad.addColorStop(1, 'rgba(200, 245, 90, 0)');
        } else if (isSunset) {
          rayGrad.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
          rayGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        } else {
          rayGrad.addColorStop(0, 'rgba(200, 245, 90, 0.22)');
          rayGrad.addColorStop(1, 'rgba(200, 245, 90, 0)');
        }
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(rayX - 26, 0);
        ctx.lineTo(rayX + 34, 0);
        ctx.lineTo(rayX + 98, height * 0.9);
        ctx.lineTo(rayX - 8, height * 0.9);
        ctx.closePath();
        ctx.fill();
      }

      // Soft night moon disc
      if (isNight) {
        const mx = width - 78;
        const my = 56;
        ctx.fillStyle = 'rgba(255, 231, 92, 0.18)';
        ctx.beginPath();
        ctx.arc(mx, my, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE75C';
        ctx.beginPath();
        ctx.arc(mx, my, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#171717';
        ctx.beginPath();
        ctx.arc(mx + 6, my - 3, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Top meniscus wave
      ctx.fillStyle = isNight ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let wx = 0; wx <= width; wx += 22) {
        const wy = 11 + Math.sin(wx * 0.025 + t * 1.5) * 2.5;
        ctx.lineTo(wx, wy);
      }
      ctx.lineTo(width, 0);
      ctx.closePath();
      ctx.fill();

      // 4. Swaying aquatic plants
      for (const plant of SEA_PLANTS) {
        const baseX = plant.xRatio * width;
        const baseY = height - 16;
        const plantH = plant.heightRatio * height;
        const color = isNight
          ? plant.phase > 1.5
            ? '#C8F55A'
            : '#4A5D23'
          : isSunset
          ? plant.phase > 1.5
            ? '#171717'
            : '#6E6E6E'
          : plant.phase > 1.5
          ? '#9FE034'
          : '#171717';

        for (let b = 0; b < plant.blades; b++) {
          const offsetAngle = (b - (plant.blades - 1) / 2) * 0.24;
          const sway = Math.sin(t * 1.25 + plant.phase + b) * 9;
          const tipX = baseX + offsetAngle * 34 + sway;
          const tipY = baseY - plantH * (0.78 + b * 0.09);
          const ctrlX = baseX + offsetAngle * 14 + sway * 0.45;
          const ctrlY = baseY - plantH * 0.48;

          ctx.strokeStyle = color;
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.globalAlpha = isNight ? 0.55 : 0.78;
          ctx.beginPath();
          ctx.moveTo(baseX, baseY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // 5. Floor band + pebbles + air stone
      ctx.fillStyle = isNight ? '#1E1E1E' : isSunset ? '#F4DA43' : '#F5F5F2';
      ctx.fillRect(0, height - 20, width, 20);
      ctx.strokeStyle = isNight ? '#3A3A3A' : '#171717';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, height - 20);
      ctx.lineTo(width, height - 20);
      ctx.stroke();

      for (const peb of PEBBLES) {
        ctx.fillStyle = isNight
          ? peb.shade === 'dark'
            ? '#333333'
            : peb.shade === 'mid'
            ? '#C8F55A'
            : '#555555'
          : peb.shade === 'dark'
          ? '#171717'
          : peb.shade === 'mid'
          ? '#A3A3A3'
          : '#C8F55A';
        ctx.beginPath();
        ctx.ellipse(peb.xRatio * width, height - peb.yOffset, peb.rx, peb.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Air stone emitter
      const airX = width * 0.78;
      ctx.fillStyle = '#FFE75C';
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 1.2;
      ctx.fillRect(airX - 13, height - 24, 26, 7);
      ctx.strokeRect(airX - 13, height - 24, 26, 7);

      if (stepPhysics && nowMs - lastAirBubbleAt > 420) {
        lastAirBubbleAt = nowMs;
        st.bubbles.push({
          x: airX + (Math.random() - 0.5) * 14,
          y: height - 24,
          vy: 0.75 + Math.random() * 0.45,
          radius: 1.8 + Math.random() * 2.2,
          wobblePhase: Math.random() * Math.PI * 2,
          alpha: isNight ? 0.55 : 0.42,
        });
        if (st.bubbles.length > 64) st.bubbles.shift();
      }

      // 6. Food pellets
      if (stepPhysics) {
        for (const food of st.foods) {
          if (food.eaten) continue;
          food.x += food.vx + Math.sin(t * 3 + food.y * 0.1) * 0.15;
          food.y += food.vy;
          if (food.y >= height - 24) {
            food.y = height - 24;
            food.vy = 0;
            food.vx = 0;
          }
        }
        st.foods = st.foods.filter((f) => !f.eaten);
      }

      for (const food of st.foods) {
        ctx.fillStyle = '#FFE75C';
        ctx.strokeStyle = '#171717';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(food.x, food.y, food.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 7. Water ripples
      if (stepPhysics) {
        for (const r of st.ripples) {
          r.radius += 1.35;
          r.alpha *= 0.94;
        }
        st.ripples = st.ripples.filter((r) => r.radius < r.maxRadius && r.alpha > 0.03);
      }
      for (const r of st.ripples) {
        ctx.strokeStyle = isNight
          ? `rgba(200, 245, 90, ${r.alpha.toFixed(3)})`
          : `rgba(23, 23, 23, ${r.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 8. Fish update & render
      for (const fish of st.fish) {
        if (stepPhysics) {
          if (nowMs >= fish.nextBlinkAt) {
            fish.blinkUntil = nowMs + 130;
            fish.nextBlinkAt = nowMs + 2800 + Math.random() * 3400;
          }

          let nearestFood: FoodPellet | null = null;
          let nearestFoodDist = 280;
          for (const food of st.foods) {
            if (food.eaten) continue;
            const d = Math.hypot(food.x - fish.x, food.y - fish.y);
            if (d < nearestFoodDist) {
              nearestFoodDist = d;
              nearestFood = food;
            }
          }

          let desiredVx = fish.vx;
          let desiredVy = fish.vy;
          let desiredSpeed = fish.baseSpeed;

          if (nearestFood) {
            const dx = nearestFood.x - fish.x;
            const dy = nearestFood.y - fish.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            desiredSpeed = fish.baseSpeed * 2.05;
            desiredVx = (dx / dist) * desiredSpeed;
            desiredVy = (dy / dist) * desiredSpeed;

            if (dist < fish.size * 0.98) {
              nearestFood.eaten = true;
              fish.happyUntil = nowMs + 1600;
              setFedCount((c) => c + 1);
              setStatusMessage(`${fish.name} lagi nyam-nyam!`);
              spawnSparks(fish.x, fish.y - 6, '#C8F55A', 6);
              st.bubbles.push({
                x: fish.x,
                y: fish.y - 8,
                vy: 0.95,
                radius: 3.4,
                wobblePhase: Math.random() * Math.PI * 2,
                alpha: 0.72,
              });
            }
          } else if (st.gatherTarget && nowMs < st.gatherTarget.until) {
            const dx = st.gatherTarget.x - fish.x + Math.cos(t * 2.2 + fish.phase) * 48;
            const dy = st.gatherTarget.y - fish.y + Math.sin(t * 2.2 + fish.phase) * 32;
            const dist = Math.max(1, Math.hypot(dx, dy));
            desiredSpeed = fish.baseSpeed * 1.9;
            desiredVx = (dx / dist) * desiredSpeed;
            desiredVy = (dy / dist) * desiredSpeed;
          } else if (st.pointer.active) {
            const dx = st.pointer.x - fish.x;
            const dy = st.pointer.y - fish.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 34 && dist < 210) {
              desiredSpeed = fish.baseSpeed * 1.3;
              desiredVx = fish.vx * 0.94 + (dx / dist) * desiredSpeed * 0.08;
              desiredVy = fish.vy * 0.94 + (dy / dist) * desiredSpeed * 0.08;
            } else if (dist <= 34 && dist > 1) {
              desiredVx = fish.vx * 0.92 - (dx / dist) * 0.14;
              desiredVy = fish.vy * 0.92 - (dy / dist) * 0.14;
            }
          } else {
            desiredVx += Math.cos(t * 0.7 + fish.phase) * 0.013;
            desiredVy += Math.sin(t * 1.1 + fish.phase) * 0.011;
          }

          fish.vx = fish.vx * 0.92 + desiredVx * 0.08;
          fish.vy = fish.vy * 0.92 + desiredVy * 0.08;

          const currSpeed = Math.hypot(fish.vx, fish.vy) || 0.01;
          const maxSpd =
            nearestFood || (st.gatherTarget && nowMs < st.gatherTarget.until)
              ? fish.baseSpeed * 2.15
              : fish.baseSpeed * 1.4;
          const minSpd = fish.baseSpeed * 0.58;
          if (currSpeed > maxSpd) {
            fish.vx = (fish.vx / currSpeed) * maxSpd;
            fish.vy = (fish.vy / currSpeed) * maxSpd;
          } else if (currSpeed < minSpd) {
            fish.vx = (fish.vx / currSpeed) * minSpd;
            fish.vy = (fish.vy / currSpeed) * minSpd;
          }

          fish.x += fish.vx;
          fish.y += fish.vy;

          const marginX = fish.size + 20;
          const marginTop = 28;
          const marginBottom = 38;
          if (fish.x < marginX) {
            fish.x = marginX;
            fish.vx = Math.abs(fish.vx);
          } else if (fish.x > width - marginX) {
            fish.x = width - marginX;
            fish.vx = -Math.abs(fish.vx);
          }
          if (fish.y < marginTop) {
            fish.y = marginTop;
            fish.vy = Math.abs(fish.vy) * 0.7;
          } else if (fish.y > height - marginBottom) {
            fish.y = height - marginBottom;
            fish.vy = -Math.abs(fish.vy) * 0.7;
          }

          fish.angle = Math.atan2(fish.vy, fish.vx);
        }

        const facingLeft = Math.abs(fish.angle) > Math.PI / 2;
        const isHappy = nowMs < fish.happyUntil;
        const isSpeaking = Boolean(fish.sayText && nowMs < fish.sayUntil);
        const isBlinking = nowMs < fish.blinkUntil;
        const wag = Math.sin(t * (isHappy ? 15 : 7.5) + fish.phase) * 0.35;
        const s = fish.size;

        ctx.save();
        ctx.translate(fish.x, fish.y + Math.sin(t * 2.4 + fish.phase) * 2.2);

        const drawScaleX = facingLeft ? -1 : 1;
        const tiltAngle = facingLeft
          ? Math.max(-0.35, Math.min(0.35, -fish.vy * 0.25))
          : Math.max(-0.35, Math.min(0.35, fish.vy * 0.25));
        ctx.rotate(tiltAngle);
        ctx.scale(drawScaleX, 1);

        // Tail fin
        ctx.save();
        ctx.translate(-s * 0.78, 0);
        ctx.rotate(wag);
        ctx.fillStyle = fish.finColor;
        ctx.strokeStyle = '#171717';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-s * 0.56, -s * 0.58, -s * 0.74, -s * 0.38);
        ctx.quadraticCurveTo(-s * 0.42, 0, -s * 0.74, s * 0.38);
        ctx.quadraticCurveTo(-s * 0.56, s * 0.58, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Dorsal fin
        ctx.fillStyle = fish.finColor;
        ctx.strokeStyle = '#171717';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-s * 0.25, -s * 0.45);
        ctx.quadraticCurveTo(s * 0.05, -s * 0.88, s * 0.3, -s * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Body
        const bodyFill = isNight && fish.bodyColor === '#171717' ? '#F5F5F2' : fish.bodyColor;
        ctx.fillStyle = bodyFill;
        ctx.strokeStyle = '#171717';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.92, s * 0.54, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Belly highlight
        ctx.fillStyle = fish.bellyColor;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.ellipse(s * 0.14, s * 0.18, s * 0.5, s * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Pectoral fin
        ctx.fillStyle = fish.finColor;
        ctx.beginPath();
        ctx.ellipse(-s * 0.08, s * 0.14, s * 0.26, s * 0.13, -0.45 + wag * 0.4, 0, Math.PI * 2);
        ctx.fill();

        // Eye with blink
        if (isBlinking) {
          ctx.strokeStyle = bodyFill === '#171717' || bodyFill === '#2B2B2B' ? '#FFFFFF' : '#171717';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(s * 0.34, -s * 0.11);
          ctx.lineTo(s * 0.56, -s * 0.11);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(s * 0.45, -s * 0.11, s * 0.18, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#171717';
          ctx.beginPath();
          ctx.arc(s * 0.49, -s * 0.11, s * 0.1, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(s * 0.52, -s * 0.15, s * 0.036, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // Pill speech bubble / name tag
        if (st.hoveredFishId === fish.id || isHappy || isSpeaking) {
          ctx.save();
          ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          const labelY = fish.y - s * 1.1;
          const labelText = isSpeaking ? `${fish.name}: ${fish.sayText}` : fish.name;
          const textW = ctx.measureText(labelText).width;
          const boxW = textW + 18;
          const boxH = 22;
          const boxX = Math.max(8, Math.min(width - boxW - 8, fish.x - boxW / 2));
          ctx.fillStyle = isSpeaking ? '#FFE75C' : isHappy ? '#C8F55A' : '#FFFFFF';
          ctx.beginPath();
          ctx.roundRect(boxX, labelY - 15, boxW, boxH, 999);
          ctx.fill();
          ctx.strokeStyle = '#171717';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = '#171717';
          ctx.fillText(labelText, boxX + boxW / 2, labelY);
          ctx.restore();
        }
      }

      // 9. Sparkle particles
      if (stepPhysics) {
        for (const sp of st.sparks) {
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.life += 1;
        }
        st.sparks = st.sparks.filter((sp) => sp.life < sp.maxLife);
      }
      for (const sp of st.sparks) {
        const a = Math.max(0, 1 - sp.life / sp.maxLife);
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 10. Bubbles
      if (stepPhysics) {
        for (const b of st.bubbles) {
          b.y -= b.vy;
          b.x += Math.sin(t * 2.5 + b.wobblePhase) * 0.28;
          if (b.y < 14) {
            b.y = height - 20;
            b.x = Math.random() * (width - 32) + 16;
          }
        }
      }

      for (const b of st.bubbles) {
        ctx.strokeStyle = isNight
          ? `rgba(200, 245, 90, ${Math.min(0.8, b.alpha + 0.15)})`
          : `rgba(23, 23, 23, ${(b.alpha * 0.45).toFixed(3)})`;
        ctx.fillStyle = isNight
          ? `rgba(255, 255, 255, ${(b.alpha * 0.2).toFixed(3)})`
          : `rgba(255, 255, 255, ${(b.alpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    };

    if (reducedMotion) {
      drawFrame(performance.now(), false);
    } else {
      const loop = (now: number) => {
        drawFrame(now, true);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
    };
  }, [initEntities]);

  function getRelativeCoords(e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;
    if ('touches' in e) {
      const touch = e.touches[0] || e.changedTouches[0];
      if (!touch) return null;
      clientX = touch.clientX;
      clientY = touch.clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  function handlePointerMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const pos = getRelativeCoords(e);
    if (!pos) return;
    const st = stateRef.current;
    st.pointer.x = pos.x;
    st.pointer.y = pos.y;
    st.pointer.active = true;

    const now = performance.now();
    if (now - st.pointer.lastRippleAt > 280) {
      st.pointer.lastRippleAt = now;
      st.ripples.push({
        x: pos.x,
        y: pos.y,
        radius: 3,
        maxRadius: 24,
        alpha: 0.22,
      });
    }

    let hovered: number | null = null;
    for (const f of st.fish) {
      if (Math.hypot(f.x - pos.x, f.y - pos.y) < f.size + 16) {
        hovered = f.id;
        break;
      }
    }
    st.hoveredFishId = hovered;
  }

  function handleCanvasClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const pos = getRelativeCoords(e);
    if (!pos) return;
    const st = stateRef.current;

    for (const f of st.fish) {
      if (Math.hypot(f.x - pos.x, f.y - pos.y) < f.size + 18) {
        playTapSound();
        const line = GREET_LINES[Math.floor(Math.random() * GREET_LINES.length)];
        f.sayText = line;
        f.sayUntil = performance.now() + 2600;
        f.happyUntil = performance.now() + 1800;
        spawnSparks(f.x, f.y - 8, '#FFE75C', 8);
        setGreetCount((c) => c + 1);
        setStatusMessage(`${f.name}: "${line}"`);
        return;
      }
    }

    playWaterDropSound();
    dropFoodAt(pos.x, pos.y, 4);
  }

  function cycleMood() {
    playTapSound();
    setMood((prev) => {
      const idx = MOOD_ORDER.indexOf(prev);
      return MOOD_ORDER[(idx + 1) % MOOD_ORDER.length];
    });
  }

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const CurrentMoodIcon = MOOD_META[mood].Icon;

  const inner = (
    <div
      className={
        embedded
          ? 'overflow-hidden'
          : 'bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[24px] overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.08)]'
      }
    >
      <div ref={containerRef} className="relative w-full">
        <canvas
          ref={canvasRef}
          onMouseMove={handlePointerMove}
          onMouseLeave={() => {
            stateRef.current.pointer.active = false;
            stateRef.current.hoveredFishId = null;
          }}
          onClick={handleCanvasClick}
          className="block w-full cursor-pointer touch-manipulation"
          role="img"
          aria-label="Akuarium digital interaktif. Klik air untuk memberi makan atau klik ikannya untuk menyapa."
        />
      </div>

      <div className="bg-[#F5F5F2] border-t-[1.5px] border-[#171717] px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
          <span className={statusMessage ? 'mix-bubble' : 'font-body text-xs sm:text-sm text-[#171717]'}>
            {statusMessage || 'Klik air buat kasih makan, atau klik ikannya buat nyapa.'}
          </span>
          <span className="ds-badge-soft border border-[#171717]/10 tabular-nums">
            Makan {fedCount} · Sapa {greetCount}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const st = stateRef.current;
              playWaterDropSound();
              dropFoodAt(st.width * (0.2 + Math.random() * 0.6), 28, 6);
            }}
            className="ds-btn-primary inline-flex items-center gap-1.5 min-h-[36px] px-3.5 text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kasih Makan</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              callAllFish();
            }}
            className="ds-btn-outline inline-flex items-center gap-1.5 min-h-[36px] px-3.5 text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Panggil</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playBubbleSound();
              spawnBubbleStream(undefined, 18);
            }}
            className="ds-btn-outline inline-flex items-center gap-1.5 min-h-[36px] px-3.5 text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Gelembung</span>
          </button>

          <button
            type="button"
            onClick={cycleMood}
            aria-label={`Ganti suasana akuarium (saat ini ${MOOD_META[mood].label})`}
            className="ds-btn-secondary inline-flex items-center gap-1.5 min-h-[36px] px-3.5 text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CurrentMoodIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{MOOD_META[mood].label}</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (embedded) {
    return inner;
  }

  return (
    <section aria-label="Akuarium interaktif From Gege to You" className="max-w-6xl mx-auto relative">
      {inner}
    </section>
  );
}
