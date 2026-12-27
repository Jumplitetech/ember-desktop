import { FC, useRef } from "react";
import { Level } from "../../hooks/audioUtils";
import { useCanvas } from "./useCanvas";

export type Mood = "off" | "ready" | "listening" | "working" | "speaking" | "asking";

type RGB = [number, number, number];
// height is a part of the box, speed 0 stands still. The colours go from the outside to the core.
type Look = { height: number; wild: number; speed: number; glow: number; sparks: number; colors: [RGB, RGB, RGB, RGB] };

const FIRE: Look["colors"] = [[200, 48, 16], [255, 106, 26], [255, 176, 32], [255, 244, 206]];
const LOOKS: Record<Mood, Look> = {
  off: { height: 0.3, wild: 0, speed: 0, glow: 0.05, sparks: 0, colors: [[38, 48, 80], [54, 66, 104], [74, 90, 128], [110, 126, 164]] },
  ready: { height: 0.36, wild: 0.3, speed: 0, glow: 0.16, sparks: 0, colors: [[120, 38, 22], [190, 72, 26], [236, 138, 48], [255, 214, 150]] },
  listening: { height: 0.56, wild: 0.45, speed: 0, glow: 0.3, sparks: 0, colors: FIRE },
  working: { height: 0.74, wild: 0.75, speed: 1.1, glow: 0.42, sparks: 0.6, colors: [[22, 62, 190], [18, 122, 240], [0, 212, 255], [226, 250, 255]] },
  speaking: { height: 0.66, wild: 1, speed: 1.7, glow: 0.46, sparks: 1, colors: FIRE },
  asking: { height: 0.6, wild: 0.5, speed: 0.6, glow: 0.4, sparks: 0, colors: [[176, 104, 0], [255, 160, 16], [255, 200, 70], [255, 248, 220]] },
};

const LAYERS = [
  { size: 1, tall: 1, alpha: 0.55, seed: 0 },
  { size: 0.78, tall: 0.93, alpha: 0.8, seed: 2.1 },
  { size: 0.55, tall: 0.73, alpha: 0.9, seed: 4.4 },
  { size: 0.3, tall: 0.34, alpha: 0.95, seed: 6.8 },
];
const POINTS = 16;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const css = (c: RGB, alpha: number) => `rgba(${c.map(Math.round).join(",")},${alpha})`;
const wave = (t: number, phase: number, seed: number) =>
  Math.sin(t * 4.2 - phase * 3.1 + seed) * 0.6 + Math.sin(t * 8.5 - phase * 5.3 + seed * 1.7) * 0.4;
const copy = (look: Look): Look => ({ ...look, colors: look.colors.map(c => [...c]) as Look["colors"] });

type FlameProps = { mood: Mood; voice: Level; you: Level };

// Ember itself. It dances with the voice, stands still to listen, and burns blue at work.
export const Flame: FC<FlameProps> = ({ mood, voice, you }) => {
  const now = useRef<Look>(copy(LOOKS[mood]));
  const phase = useRef(1.3);
  const last = useRef(0);
  const goal = LOOKS[mood];
  const heard = () => (mood === "speaking" ? voice.get() : mood === "listening" ? you.get() : 0);
  const settled = () =>
    Math.abs(now.current.height - goal.height) < 0.003 &&
    Math.abs(now.current.speed - goal.speed) < 0.01 &&
    now.current.colors.every((c, i) => c.every((v, j) => Math.abs(v - goal.colors[i][j]) < 1.5));

  const canvasRef = useCanvas((ctx, width, height) => {
    if (!width || !height) return;
    const time = performance.now();
    const passed = Math.min((time - last.current) / 1000, 0.06);
    last.current = time;

    const look = now.current;
    const k = calm ? 1 : 1 - Math.exp(-passed * 5);
    for (const key of ["height", "wild", "speed", "glow", "sparks"] as const) look[key] = mix(look[key], goal[key], k);
    look.colors.forEach((c, i) => c.forEach((v, j) => (c[j] = mix(v, goal.colors[i][j], k))));
    if (settled()) Object.assign(look, copy(goal)); // Arrived, so a resting fire is truly still.

    const loud = heard();
    const speaking = mood === "speaking";
    if (!calm) phase.current += passed * look.speed * (1 + (speaking ? loud * 0.9 : 0));
    const p = phase.current;

    const x = width / 2;
    const ground = height * 0.93;
    const tall = Math.min(height * 0.88, height * look.height * (1 + loud * (speaking ? 0.42 : 0.06)));
    const wide = Math.min(width * 0.34, height * 0.25) * (0.72 + look.height * 0.4 + (speaking ? loud * 0.12 : 0));

    const glow = Math.min(1, look.glow + loud * 0.4);
    const middle = ground - tall * 0.38;
    const light = ctx.createRadialGradient(x, middle, 0, x, middle, Math.min(width, height) * 0.5);
    light.addColorStop(0, css(look.colors[1], glow * 0.62));
    light.addColorStop(0.5, css(look.colors[0], glow * 0.2));
    light.addColorStop(1, css(look.colors[0], 0));
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);

    LAYERS.forEach(({ size, tall: part, alpha, seed }, i) => {
      const h = tall * part;
      const w = wide * size;
      const left: [number, number][] = [];
      const right: [number, number][] = [];
      for (let n = 0; n <= POINTS; n++) {
        const t = n / POINTS;
        // A round foot, widest near a quarter, then a long tip.
        const half = w * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.52))), 0.9) * (1 - t * 0.42);
        const sway = Math.pow(t, 1.5) * w * 0.62 * look.wild * wave(t, p, seed * 0.35);
        const lick = half * 0.2 * look.wild * t;
        const y = ground - h * t - (1 - size) * 3;
        left.push([x + sway - half + lick * wave(t, p * 1.3, seed + 1), y]);
        right.push([x + sway + half + lick * wave(t, p * 1.2, seed + 5), y]);
      }
      const edge = [...left, ...right.reverse()];
      ctx.beginPath();
      ctx.moveTo(...edge[0]);
      for (let n = 1; n < edge.length - 1; n++) {
        const [a, b] = [edge[n], edge[n + 1]];
        ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, ground, 0, ground - h);
      fill.addColorStop(0, css(look.colors[i], alpha));
      fill.addColorStop(0.55, css(look.colors[i], alpha * 0.92));
      fill.addColorStop(1, css(look.colors[Math.max(0, i - 1)], alpha * 0.35));
      ctx.fillStyle = fill;
      ctx.fill();
    });

    if (look.sparks > 0.02 && !calm) {
      for (let n = 0; n < 7; n++) {
        const life = (p * (0.21 + (n % 3) * 0.05) + n * 0.37) % 1;
        const drift = Math.sin(n * 12.9 + p * 0.9) * wide * (0.35 + life * 0.75);
        ctx.beginPath();
        ctx.arc(x + drift, ground - tall * 0.45 - life * height * 0.5, (1 - life) * 1.7 + 0.3, 0, 2 * Math.PI);
        ctx.fillStyle = css(look.colors[2], Math.sin(Math.PI * life) * 0.85 * look.sparks);
        ctx.fill();
      }
    }
  }, () => !settled() || (!calm && goal.speed > 0) || heard() > 0.01);
  return <canvas ref={canvasRef} className="h-full w-full" aria-hidden />;
};
