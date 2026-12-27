import { FC, useEffect, useRef, useState } from "react";
import { Level } from "../../hooks/audioUtils";
import type { Mood } from "./Flame";
import face from "./ember.jpg";

// Ember's picture, moved in the graphics card. All places are pixels of a 768 x 768 cut around the face, measured once.
// ember.jpg is the whole picture (1320 x 1401, stored square). It is a character made with AI.
const PAINT = `
precision highp float;
uniform sampler2D photo;
uniform vec2 size;
uniform float open, hiss, round_, blink, loud, spin, busy, turn;
uniform vec2 shift, gaze;
uniform float brow, breath;
uniform vec3 mood, view;

const vec2 MOUTH = vec2(411.0, 525.0);
const vec2 ALONG = vec2(0.9827, -0.1852);
const vec2 DOWN = vec2(0.1852, 0.9827);

vec2 eye(vec2 p, vec2 at, float angle, float wide, float top, float low, float brow) {
  vec2 a = vec2(cos(angle), sin(angle)), d = vec2(-a.y, a.x), q = p - at;
  float u = dot(q, a), v = dot(q, d), arch = max(0.0, 1.0 - u * u / (wide * wide));
  float up = top * arch, lid = mix(up, low * arch, blink), gap = lid - v;
  if (arch <= 0.0 || v < brow || gap < 0.0) return p;
  // The lashes keep their size and the skin above them stretches.
  float lash = 6.0 * arch;
  float from = gap < lash ? up - gap : up - lash - (gap - lash) * (up - lash - brow) / max(lid - lash - brow, 1.0);
  return at + a * u + d * from;
}

// The iris looks a little to the side. The eyelids stay where they are.
vec2 look(vec2 p, vec2 at) {
  vec2 q = (p - at) / vec2(36.0, 17.0);
  return p - gaze * (1.0 - smoothstep(0.15, 1.0, dot(q, q)));
}

vec2 lift(vec2 p, vec2 at) {
  vec2 q = (p - at) / vec2(62.0, 24.0);
  return p + vec2(0.0, brow * exp(-dot(q, q)));
}

void main() {
  vec2 uv = gl_FragCoord.xy / size;
  uv.y = 1.0 - uv.y;
  vec2 c = (uv - 0.5) * 2.0;
  float r = length(c), pixel = 2.0 / size.x;
  vec2 p = view.xy + c * view.z;

  float head = 1.0 - smoothstep(0.62, 1.12, length((p - vec2(400.0, 380.0)) / vec2(290.0, 330.0)));
  vec2 q = p - vec2(420.0, 660.0) - shift;
  float s = sin(turn), k = cos(turn);
  p = mix(p, vec2(420.0, 660.0) + vec2(k * q.x + s * q.y, -s * q.x + k * q.y), head);

  // Breathing raises the shoulders and hair more than the face.
  p.y += breath * mix(1.0, 0.35, head);
  p = lift(lift(p, vec2(285.0, 348.0)), vec2(445.0, 316.0));

  if (blink > 0.001) {
    p = eye(p, vec2(297.0, 398.0), -0.047, 43.0, -19.0, 6.0, -35.0);
    p = eye(p, vec2(455.0, 366.0), -0.356, 40.0, -21.0, 6.0, -38.0);
  }

  p = look(look(p, vec2(297.0, 396.0)), vec2(455.0, 364.0));

  vec3 inside = vec3(0.0);
  float hole = 0.0;
  vec2 m = p - MOUTH;
  float u = dot(m, ALONG), v = dot(m, DOWN);
  float near = exp(-(u * u) / 9000.0 - (v - 14.0) * (v - 14.0) / 3600.0);
  u *= 1.0 + round_ * 0.2 * near;
  float line = 16.0 * sqrt(max(0.0, 1.0 - u * u / 4900.0));
  float part = open * pow(max(0.0, 1.0 - u * u / 3700.0), 0.65);
  float up = part * 0.2, down = part * 0.8, d = v - line;
  if (d > down) {
    float jaw = mix(down, open * 0.8 * exp(-(u * u) / 9000.0), smoothstep(0.0, 45.0, d - down));
    d -= jaw * (1.0 - smoothstep(55.0, 200.0, d));
  } else if (d < -up) {
    d += up * (1.0 - smoothstep(0.0, 34.0, -d - up));
  } else {
    float tall = up + down, y = d + up, side = 1.0 - smoothstep(18.0, 58.0, abs(u));
    float edge = min(y, tall - y);
    inside = mix(vec3(0.20, 0.045, 0.04), vec3(0.09, 0.015, 0.015), smoothstep(0.0, 14.0, edge));
    float tongue = smoothstep(tall * 0.62, tall, y + u * u * 0.004) * side;
    inside = mix(inside, vec3(0.47, 0.16, 0.14), tongue * 0.75);
    float teeth = min(10.0, tall * mix(0.42, 0.8, hiss));
    float white = (1.0 - smoothstep(teeth - 2.5, teeth, y + u * u * 0.0022)) * side;
    inside = mix(inside, vec3(0.80, 0.73, 0.67) * (0.62 + 0.38 * smoothstep(0.0, 5.0, y)), white * 0.9);
    hole = smoothstep(0.0, 2.2, edge) * smoothstep(0.5, 3.0, tall);
    d = d > 0.0 ? 0.0 : d * 0.2;
  }
  p = MOUTH + ALONG * u + DOWN * (line + d);

  vec3 color = mix(texture2D(photo, (vec2(220.0, 10.0) + p * 1.1198) / vec2(1320.0, 1401.0)).rgb, inside, hole);
  // The lights behind Ember take the colour of what is going on. The face keeps its own.
  float light = max(color.r, max(color.g, color.b));
  vec3 behind = mood * (light * 1.25 + 0.16 + 0.12 * loud) + vec3(0.25) * smoothstep(0.75, 1.0, light);
  // So do the neck and the shirt with the logo.
  float neck = 1.0 - smoothstep(0.7, 1.1, length((p - vec2(470.0, 725.0)) / vec2(135.0, 175.0)));
  float shirt = 1.0 - smoothstep(0.72, 1.08, length((p - vec2(400.0, 1010.0)) / vec2(250.0, 340.0)));
  color = mix(color, behind, 0.92 * (1.0 - max(head, max(neck, shirt))));

  float disc = 1.0 - smoothstep(0.88 - pixel, 0.88 + pixel, r);
  float around = atan(c.y, c.x);
  float sweep = mix(1.0, 0.25 + 0.75 * pow(0.5 + 0.5 * cos(around - spin), 3.0), busy);
  float ring = (1.0 - smoothstep(0.012, 0.012 + 2.0 * pixel, abs(r - 0.905))) * sweep;
  float glow = (1.0 - smoothstep(0.90, 1.0, r)) * step(0.88, r) * (0.22 + 0.6 * loud) * sweep;
  float alpha = max(disc, max(ring, glow));
  gl_FragColor = vec4(color * disc + mood * max(ring, glow * (1.0 - disc)), alpha);
}`;

const NAMES = ["size", "open", "hiss", "round_", "blink", "loud", "spin", "busy", "turn", "shift", "mood", "gaze", "brow", "breath", "view"] as const;
// Blue works, orange waits for the person to talk, red is paused, violet speaks, gold needs an answer.
const COLORS: Record<Mood, [number, number, number]> = {
  off: [0.29, 0.35, 0.5], ready: [0.95, 0.13, 0.13], listening: [1, 0.5, 0.06],
  working: [0.05, 0.45, 1], speaking: [0.62, 0.32, 1], asking: [1, 0.8, 0.2],
};
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ramp = (low: number, high: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

const setUp = (canvas: HTMLCanvasElement, image: HTMLImageElement) => {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [kind, code] of [[gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }"], [gl.FRAGMENT_SHADER, PAINT]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(`avatar: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, "a");
  gl.vertexAttribPointer(gl.getAttribLocation(program, "a"), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const at = Object.fromEntries(NAMES.map(name => [name, gl.getUniformLocation(program, name)])) as Record<(typeof NAMES)[number], WebGLUniformLocation>;
  return { gl, at };
};

type FaceProps = { mood: Mood; voice: Level; you: Level };

// Ember with a face. The mouth follows the sound that is really played. It breathes, looks around and nods along while somebody talks. Paused, only a blink is drawn.
export const EmberFace: FC<FaceProps> = ({ mood, voice, you }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    let request = 0, stopped = false;
    let made: ReturnType<typeof setUp> = null;
    const now = { open: 0, hiss: 0, round: 0, loud: 0, live: 0, busy: 0, brow: 0, nod: 0, gazeX: 0, gazeY: 0, color: [...COLORS[moodRef.current]] };
    let last = 0, clock = 0, spin = 0, blinkAt = performance.now() + 2500, rest = 0, lookAt = 0, goalX = 0, goalY = 0;
    const lost = (e: Event) => {
      e.preventDefault();
      setPlain(true);
    };
    canvas.addEventListener("webglcontextlost", lost);

    const frame = (time: number) => {
      request = requestAnimationFrame(frame);
      if (!made || time - last < 30 || !canvas.clientWidth) return;
      const mood = moodRef.current;
      const passed = Math.min((time - last) / 1000, 0.06);
      last = time;
      const ease = (speed: number) => 1 - Math.exp(-passed * speed);
      const to = (key: "open" | "hiss" | "round" | "loud" | "live" | "busy" | "brow" | "nod" | "gazeX" | "gazeY", goal: number, speed: number) => (now[key] += (goal - now[key]) * ease(speed));

      const talking = mood === "speaking";
      const { loud, pitch } = voice.now();
      const said = talking ? ramp(0.5, 0.95, loud) : 0;
      const hiss = ramp(2200, 4500, pitch);
      const goal = said * (1 - 0.6 * hiss) * 34;
      const moving = mood !== "ready" && mood !== "off";
      to("open", goal, goal > now.open ? 30 : 16);
      to("hiss", talking ? hiss : 0, 25);
      to("round", said * (1 - ramp(350, 900, pitch)), 14);
      to("loud", talking ? voice.get() : mood === "listening" ? you.get() : 0, 12);
      to("live", moving && !calm ? 1 : 0, 3);
      to("busy", mood === "working" ? 1 : 0, 6);
      COLORS[mood].forEach((v, i) => (now.color[i] += (v - now.color[i]) * ease(6)));
      // Eyes jump and then rest. Mostly at the person, more to the side at work.
      if (time > lookAt) {
        const away = moving && !calm && Math.random() < (mood === "working" ? 0.75 : 0.4) ? 1 : 0;
        goalX = away * (Math.random() * 2 - 1) * 6;
        goalY = away * (mood === "working" ? 1.5 + Math.random() * 1.5 : Math.random() * 2 - 1);
        lookAt = time + (away ? 500 + Math.random() * 900 : 1200 + Math.random() * 2600);
      }
      to("gazeX", moving ? goalX : 0, 28);
      to("gazeY", moving ? goalY : 0, 28);
      to("brow", calm ? 0 : talking ? ramp(0.72, 1, voice.get()) * 6 : mood === "asking" ? 5 : 0, 7);
      to("nod", calm ? 0 : talking ? ramp(0.6, 1, voice.get()) * 5 : mood === "listening" ? ramp(0.45, 0.95, you.get()) * 6 : 0, 4);
      clock += passed * now.live;
      if (!calm) spin += passed * 3.2 * now.busy;

      const since = time - blinkAt;
      if (since > 260) blinkAt = time + 2200 + Math.random() * 3800;
      const blink = calm || since < 0 || mood === "off" ? 0 : since < 90 ? ramp(0, 90, since) : 1 - ramp(110, 250, since);
      const settled = COLORS[mood].every((v, i) => Math.abs(v - now.color[i]) < 0.006) && now.open < 0.05 && now.busy < 0.01 && now.loud < 0.01 && now.live < 0.02 && Math.abs(now.gazeX) + Math.abs(now.gazeY) + now.brow + now.nod < 0.05;
      rest = moving || blink > 0 || since > 0 || !settled ? 0 : rest + 1;
      if (rest > 3) return;

      const { gl, at } = made;
      const pixels = Math.round(canvas.clientWidth * (window.devicePixelRatio || 1));
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
      gl.viewport(0, 0, pixels, pixels);
      gl.uniform2f(at.size, pixels, pixels);
      // The small one in the header shows only the face.
      if (canvas.clientWidth < 90) gl.uniform3f(at.view, 384, 402, 420);
      else gl.uniform3f(at.view, 392, 600, 610);
      gl.uniform1f(at.open, now.open);
      gl.uniform1f(at.hiss, now.hiss);
      gl.uniform1f(at.round_, now.round);
      gl.uniform1f(at.blink, blink);
      gl.uniform1f(at.loud, now.loud);
      gl.uniform1f(at.spin, spin);
      gl.uniform1f(at.busy, now.busy);
      gl.uniform1f(at.turn, (Math.sin(clock * 0.9) * 0.016 + Math.sin(clock * 2.3) * 0.007) * (talking ? 1.25 : 0.8));
      gl.uniform2f(at.shift, Math.sin(clock * 0.7) * 4, Math.sin(clock * 1.7) * 2.5 - now.open * 0.08 + now.nod);
      gl.uniform2f(at.gaze, now.gazeX, now.gazeY);
      gl.uniform1f(at.brow, now.brow);
      gl.uniform1f(at.breath, Math.sin(clock * 1.5) * 3);
      gl.uniform3f(at.mood, now.color[0], now.color[1], now.color[2]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const image = new Image();
    image.onload = () => {
      if (stopped) return;
      made = setUp(canvas, image);
      if (!made) setPlain(true);
    };
    image.src = face;
    const again = new ResizeObserver(() => (rest = 0));
    again.observe(canvas);
    request = requestAnimationFrame(frame);
    return () => {
      stopped = true;
      cancelAnimationFrame(request);
      again.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
    };
  }, [voice, you]);

  return (
    <span className="relative block h-full w-full">
      <canvas ref={canvasRef} className={`h-full w-full ${plain ? "invisible" : ""}`} aria-hidden data-look="avatar" />
      {plain && <img src={face} alt="" className="absolute inset-[6%] h-[88%] w-[88%] rounded-full object-cover" />}
    </span>
  );
};
