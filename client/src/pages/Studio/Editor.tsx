import { FC, PointerEvent as Drag, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button/Button";
import { Edits, Item, ItemKind, Opened, Video } from "../../protocol/types";
import { StudioProps, title } from "./Studio";

const LABEL: Record<ItemKind, string> = {
  text: "Text", cover: "Hidden area", mute: "Silence", cut: "Removed part", picture: "Picture", clip: "Added clip", sound: "Added sound",
};
const COLOR: Record<ItemKind, string> = {
  text: "#00d4ff", cover: "#9fb0d8", mute: "#ffb020", cut: "#ff5a5a", picture: "#5be08a", clip: "#c08bff", sound: "#ff8a3a",
};
const TEXT_COLORS = { White: "#ffffff", Cyan: "#00d4ff", Amber: "#ffb020", Red: "#ff5a5a" };
const LIMIT = 50;

const stamp = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const isPoint = (kind: ItemKind) => kind === "clip" || kind === "sound";
const isPlaced = (kind: ItemKind) => kind === "text" || kind === "cover" || kind === "picture";

const seconds = (edits: Edits) => {
  let keep: [number, number][] = [[edits.start, edits.end]];
  for (const cut of edits.items.filter(i => i.kind === "cut"))
    keep = keep.flatMap(([a, b]) => ([[a, Math.min(b, cut.from)], [Math.max(a, cut.to), b]] as [number, number][]).filter(p => p[1] > p[0]));
  return keep.reduce((sum, [a, b]) => sum + b - a, 0) + edits.items.filter(i => i.kind === "clip").reduce((sum, i) => sum + (i.length ?? 0), 0);
};

const Seconds: FC<{ label: string; value: number; max: number; now: number; set: (value: number) => void }> = ({ label, value, max, now, set }) => (
  <div className="flex flex-wrap items-center gap-2 text-sm">
    <label className="flex flex-1 items-center gap-2">
      <span className="w-12 text-dim">{label}</span>
      <input
        type="number" min={0} max={max} step={0.1} value={Number(value.toFixed(1))}
        onChange={e => e.target.value !== "" && set(within(Number(e.target.value), 0, max))}
        className="w-16 rounded-lg border border-line bg-navy px-2 py-1"
      />
      <span className="text-dim">s</span>
    </label>
    <Button className="whitespace-nowrap px-2 py-1 text-xs" title="Use the moment that is on screen" onClick={() => set(now)}>Use {stamp(now)}</Button>
  </div>
);

const Slide: FC<{ label: string; value: number; min: number; max: number; set: (value: number) => void }> = ({ label, value, min, max, set }) => (
  <label className="flex items-center gap-2 text-sm">
    <span className="w-12 text-dim">{label}</span>
    <input type="range" min={min} max={max} step={(max - min) / 100} value={value} onChange={e => set(Number(e.target.value))} className="flex-1 accent-cyan" />
  </label>
);

type Props = StudioProps & { video: Video; opened: Opened; back: () => void; open: (id: string) => void };

// Watch a video, mark what should change, and save it as a new file.
export const Editor: FC<Props> = ({ state, video, opened, talking, send, listen, ask, back, open }) => {
  const length = opened.duration;
  const [edits, setEdits] = useState<Edits>(() => opened.edits ?? { start: 0, end: length, items: [] });
  const [past, setPast] = useState<Edits[]>([]);
  const [picked, setPicked] = useState("");
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [wish, setWish] = useState("");
  const player = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const latest = useRef(edits);
  latest.current = edits;
  const step = useRef({ at: 0, what: "" });

  // One undo step for each change. Moving a slider is one change, not a hundred.
  const change = useCallback((next: Edits, what: string) => {
    const same = step.current.what === what && Date.now() - step.current.at < 800;
    step.current = { at: Date.now(), what };
    const before = latest.current;
    if (!same) setPast(old => [...old.slice(1 - LIMIT), before]);
    latest.current = next;
    setEdits(next);
  }, []);
  const undo = () => {
    const before = past[past.length - 1];
    if (!before) return;
    step.current.what = "";
    setPast(past.slice(0, -1));
    setEdits(before);
  };
  const add = useCallback((kind: ItemKind, more: Partial<Item> = {}) => {
    const from = within(player.current?.currentTime ?? 0, 0, Math.max(0, length - 0.2));
    const item: Item = {
      id: `${Date.now()}`, kind, from, to: isPoint(kind) ? from : Math.min(length, from + (kind === "cut" || kind === "mute" ? 1 : 3)),
      x: 0.5, y: kind === "text" ? 0.25 : 0.5, w: 0.5, h: 0.1, ...more,
    };
    change({ ...latest.current, items: [...latest.current.items, item] }, `add ${item.id}`);
    setPicked(item.id);
    player.current?.pause();
  }, [change, length]);
  const set = (id: string, values: Partial<Item>) =>
    change({ ...latest.current, items: latest.current.items.map(i => (i.id === id ? { ...i, ...values } : i)) }, `${id} ${Object.keys(values)}`);

  // A file from the Windows dialog. Only one that arrives while this video is open.
  const lastPicked = useRef(state.picked);
  useEffect(() => {
    const file = state.picked;
    if (!file || file === lastPicked.current) return;
    lastPicked.current = file;
    add(file.kind, { file: file.file, name: file.name, url: file.url, shape: file.shape, length: file.duration, volume: 1, w: 0.4 });
  }, [state.picked, add]);

  // The work is kept, also when the app is closed.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => send({ do: "draft", id: video.id, edits }), 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edits]);
  useEffect(() => () => {
    send({ do: "draft", id: video.id, edits: latest.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ember would hear the video as if the person spoke, so the microphone rests while it plays.
  const rested = useRef(false);
  const talk = useRef({ talking, listen });
  talk.current = { talking, listen };
  useEffect(() => {
    if (playing && talk.current.talking) {
      rested.current = true;
      talk.current.listen(false);
    } else if (!playing && rested.current) {
      rested.current = false;
      talk.current.listen(true);
    }
  }, [playing]);
  useEffect(() => () => {
    if (rested.current) talk.current.listen(true);
  }, []);

  // Playing skips what was removed.
  useEffect(() => {
    if (!playing) return;
    let request = 0;
    const tick = () => {
      request = requestAnimationFrame(tick);
      const el = player.current;
      if (!el) return;
      const { start, end, items } = latest.current;
      const t = el.currentTime;
      const cut = items.find(i => i.kind === "cut" && t >= i.from && t < i.to - 0.02);
      if (t < start - 0.05) el.currentTime = start;
      else if (t >= end) el.pause();
      else if (cut) el.currentTime = Math.min(cut.to, length);
      el.muted = items.some(i => i.kind === "mute" && t >= i.from && t <= i.to);
      setNow(t);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [playing, length]);

  const seek = (t: number) => {
    const to = within(t, 0, length);
    if (player.current) player.current.currentTime = to;
    setNow(to);
  };
  const toggle = () => {
    const el = player.current;
    if (!el) return;
    if (!el.paused) return el.pause();
    if (el.currentTime >= edits.end - 0.05) el.currentTime = edits.start;
    void el.play();
  };

  const drag = (e: Drag, item: Item, how: "move" | "size") => {
    e.preventDefault();
    e.stopPropagation();
    setPicked(item.id);
    const box = frame.current!.getBoundingClientRect();
    const [x, y] = [e.clientX, e.clientY];
    const move = (to: PointerEvent) => {
      const [dx, dy] = [(to.clientX - x) / box.width, (to.clientY - y) / box.height];
      if (how === "move") set(item.id, { x: within(item.x + dx, 0, 1), y: within(item.y + dy, 0, 1) });
      else set(item.id, { w: within(item.w + dx * 2, 0.04, 1), ...(item.kind === "cover" ? { h: within(item.h + dy * 2, 0.015, 1) } : {}) });
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
  };

  const line = useRef<HTMLDivElement>(null);
  const scrub = (e: Drag) => {
    const go = (to: { clientX: number }) => {
      const box = line.current!.getBoundingClientRect();
      seek(((to.clientX - box.left) / box.width) * length);
    };
    go(e);
    const end = () => {
      window.removeEventListener("pointermove", go);
      window.removeEventListener("pointerup", end);
    };
    window.addEventListener("pointermove", go);
    window.addEventListener("pointerup", end);
  };

  const item = edits.items.find(i => i.id === picked);
  const saving = state.saving != null;
  const changed = edits.items.length > 0 || edits.start > 0 || edits.end < length;
  const final = seconds(edits);
  const part = (t: number) => `${(t / length) * 100}%`;
  const shape = opened.height / opened.width;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4 py-2">
        <Button className="py-1 text-sm" onClick={back}>All videos</Button>
        <h2 className="min-w-0 flex-1 truncate font-semibold">{title(video.name)}</h2>
        <Button className="wide-only py-1 text-sm" onClick={() => send({ do: "folder", id: video.id })}>Open folder</Button>
        <Button className="py-1 text-sm" disabled={!past.length} onClick={undo}>Undo</Button>
        <Button tone="main" className="py-1 text-sm" disabled={!changed || saving || final < 0.1} onClick={() => send({ do: "save", id: video.id, edits })}>
          {saving ? `Saving ${Math.round((state.saving ?? 0) * 100)}%` : "Save new version"}
        </Button>
      </div>
      {(state.error || (state.saved && !saving)) && (
        <div className="flex items-center gap-3 border-b border-line bg-panel px-4 py-2 text-sm" role="status">
          {state.error ? <span className="text-[#ff8a8a]">{state.error}</span> : (
            <>
              <span className="min-w-0 flex-1 truncate">Saved as {state.saved!.name}, {stamp(state.saved!.seconds)} long.</span>
              {state.saved!.id !== video.id && <Button className="py-1 text-sm" onClick={() => open(state.saved!.id)}>Watch it</Button>}
            </>
          )}
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 items-center justify-center p-3" style={{ containerType: "size" }}>
          <div
            ref={frame} className="relative overflow-hidden rounded-lg bg-black"
            style={{ aspectRatio: `${opened.width} / ${opened.height}`, width: `min(100cqw, ${100 / shape}cqh)`, containerType: "size" }}
          >
            <video
              ref={player} src={opened.url} className="h-full w-full" preload="auto" aria-label={title(video.name)}
              onClick={toggle} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
            />
            {edits.items.filter(i => isPlaced(i.kind) && now >= i.from - 0.05 && now <= i.to + 0.05).map(i => (
              <div
                key={i.id} onPointerDown={e => drag(e, i, "move")}
                className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none ${i.id === picked ? "outline outline-2 outline-offset-2 outline-cyan" : ""}`}
                style={{
                  left: `${i.x * 100}%`, top: `${i.y * 100}%`,
                  ...(i.kind === "text" ? { maxWidth: "86%", width: "max-content" } : { width: `${i.w * 100}%` }),
                  ...(i.kind === "cover" ? { height: `${i.h * 100}%`, ...(i.style === "blur" ? { backdropFilter: "blur(14px)" } : { background: "#0b1020" }) } : {}),
                }}
              >
                {i.kind === "text" && (
                  <p
                    className="whitespace-pre-wrap break-words text-center font-bold"
                    style={{ fontSize: `${(i.size ?? 0.035) * 100}cqh`, lineHeight: 1.21, color: i.color, background: "rgba(11,16,32,.82)", padding: ".35em .6em", borderRadius: ".35em" }}
                  >{i.text || " "}</p>
                )}
                {i.kind === "picture" && <img src={i.url} alt="" draggable={false} className="w-full" />}
                {i.id === picked && i.kind !== "text" && (
                  <span className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full bg-cyan" onPointerDown={e => drag(e, i, "size")} />
                )}
              </div>
            ))}
          </div>
        </div>
        <aside className="scrollbar w-80 max-w-[60%] shrink-0 space-y-4 border-l border-line bg-panel p-4" aria-label="Changes">
          <div className="grid grid-cols-2 gap-2 text-[13px]">
            <Button onClick={() => add("text", { text: "Your text", size: 0.035, color: "#ffffff" })}>Add text</Button>
            <Button onClick={() => add("cover", { style: "box" })}>Hide an area</Button>
            <Button onClick={() => add("cut")}>Remove a part</Button>
            <Button onClick={() => add("mute")}>Silence a part</Button>
            <Button onClick={() => send({ do: "pick", kind: "picture" })}>Add picture</Button>
            <Button onClick={() => send({ do: "pick", kind: "clip" })}>Add a clip</Button>
            <Button className="col-span-2" onClick={() => send({ do: "pick", kind: "sound" })}>Add music or a voice</Button>
          </div>
          {item ? (
            <section className="space-y-3 rounded-xl border border-line bg-navy/60 p-3" aria-label={LABEL[item.kind]}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold" style={{ color: COLOR[item.kind] }}>{LABEL[item.kind]}</h3>
                <button className="text-sm underline" onClick={() => setPicked("")}>Done</button>
              </div>
              {item.name && <p className="truncate text-xs text-dim" title={item.name}>{item.name}</p>}
              {item.kind === "text" && (
                <>
                  <textarea
                    aria-label="Text" rows={3} value={item.text} onChange={e => set(item.id, { text: e.target.value })}
                    className="w-full resize-none rounded-lg border border-line bg-navy px-2 py-1.5 text-sm"
                  />
                  <Slide label="Size" value={item.size ?? 0.035} min={0.018} max={0.09} set={size => set(item.id, { size })} />
                  <div className="flex gap-2" role="group" aria-label="Colour">
                    {Object.entries(TEXT_COLORS).map(([name, color]) => (
                      <button
                        key={name} aria-label={name} title={name} aria-pressed={item.color === color} onClick={() => set(item.id, { color })}
                        className={`h-7 w-7 rounded-full border-2 ${item.color === color ? "border-cyan" : "border-line"}`} style={{ background: color }}
                      />
                    ))}
                  </div>
                </>
              )}
              {item.kind === "cover" && (
                <>
                  <div className="flex gap-2 text-sm">
                    {(["box", "blur"] as const).map(style => (
                      <Button key={style} aria-pressed={item.style === style} className={`flex-1 py-1 ${item.style === style ? "border-cyan text-cyan" : ""}`} onClick={() => set(item.id, { style })}>
                        {style === "box" ? "Solid" : "Blur"}
                      </Button>
                    ))}
                  </div>
                  <p className="text-xs text-dim">Use solid for names, numbers or passwords.</p>
                  <Slide label="Width" value={item.w} min={0.04} max={1} set={w => set(item.id, { w })} />
                  <Slide label="Height" value={item.h} min={0.015} max={1} set={h => set(item.id, { h })} />
                </>
              )}
              {item.kind === "picture" && <Slide label="Size" value={item.w} min={0.05} max={1} set={w => set(item.id, { w })} />}
              {item.kind === "sound" && <Slide label="Volume" value={item.volume ?? 1} min={0} max={2} set={volume => set(item.id, { volume })} />}
              <Seconds label={isPoint(item.kind) ? "At" : "From"} value={item.from} max={length} now={now} set={from => set(item.id, { from, to: isPoint(item.kind) ? from : Math.max(from, item.to) })} />
              {!isPoint(item.kind) && <Seconds label="To" value={item.to} max={length} now={now} set={to => set(item.id, { to, from: Math.min(to, item.from) })} />}
              {isPlaced(item.kind) && <p className="text-xs text-dim">Drag it on the video to move it.</p>}
              {isPoint(item.kind) && <p className="text-xs text-dim">You see or hear this in the saved version.</p>}
              <Button className="w-full py-1 text-sm" onClick={() => {
                change({ ...edits, items: edits.items.filter(i => i.id !== item.id) }, `drop ${item.id}`);
                setPicked("");
              }}>Take this change out</Button>
            </section>
          ) : (
            <section className="space-y-3" aria-label="Start and end">
              <h3 className="text-sm font-semibold">Start and end</h3>
              <Seconds label="Start" value={edits.start} max={length} now={now} set={start => change({ ...edits, start: Math.min(start, edits.end) }, "start")} />
              <Seconds label="End" value={edits.end} max={length} now={now} set={end => change({ ...edits, end: Math.max(end, edits.start) }, "end")} />
            </section>
          )}
          {edits.items.length > 0 && (
            <ul className="space-y-1 text-sm" aria-label="All changes">
              {edits.items.map(i => (
                <li key={i.id}>
                  <button
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-line/50 ${i.id === picked ? "bg-line/50" : ""}`}
                    onClick={() => {
                      setPicked(i.id);
                      seek(i.from);
                    }}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR[i.kind] }} />
                    <span className="min-w-0 flex-1 truncate">{i.kind === "text" && i.text ? i.text : LABEL[i.kind]}</span>
                    <span className="text-xs tabular-nums text-dim">{stamp(i.from)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="space-y-2 border-t border-line pt-3"
            onSubmit={e => {
              e.preventDefault();
              if (wish.trim()) ask(`About the video ${video.id}: ${wish.trim()}`);
            }}
          >
            <label className="block text-sm font-semibold" htmlFor="wish">Or ask Ember to change it</label>
            <textarea
              id="wish" rows={2} value={wish} onChange={e => setWish(e.target.value)} placeholder="Make the intro shorter"
              className="w-full resize-none rounded-lg border border-line bg-navy px-2 py-1.5 text-sm placeholder:text-dim"
            />
            <Button type="submit" className="w-full py-1 text-sm" disabled={!wish.trim()}>Send to Ember</Button>
          </form>
          <p className="text-xs text-dim">Keep the "made with AI" note and the ending visible. The original stays as it is.</p>
        </aside>
      </div>
      <div className="flex items-center gap-3 border-t border-line px-4 py-3">
        <Button className="w-20 py-1.5 text-sm" onClick={toggle}>{playing ? "Pause" : "Play"}</Button>
        <span className="w-28 shrink-0 text-xs tabular-nums text-dim">{stamp(now)} / {stamp(length)}</span>
        <div
          ref={line} className="relative h-10 min-w-0 flex-1 cursor-pointer touch-none overflow-hidden rounded-lg bg-panel" onPointerDown={scrub}
          role="slider" tabIndex={0} aria-label="Position in the video" aria-valuemin={0} aria-valuemax={Math.round(length)} aria-valuenow={Math.round(now)}
          onKeyDown={e => {
            const by = { ArrowLeft: -0.5, ArrowRight: 0.5 }[e.key];
            if (by) seek(now + by);
            else if (e.key === " ") {
              e.preventDefault();
              toggle();
            }
          }}
        >
          <div className="absolute inset-y-0 bg-line" style={{ left: part(edits.start), width: part(edits.end - edits.start) }} />
          {edits.items.map((i, n) => (
            <div
              key={i.id} title={LABEL[i.kind]} className={`absolute rounded-sm ${i.id === picked ? "ring-1 ring-white" : ""}`}
              style={{
                left: part(i.from), background: COLOR[i.kind],
                ...(i.kind === "cut" ? { top: 0, bottom: 0, opacity: 0.55 } : { top: 5 + (n % 4) * 8, height: 6 }),
                width: isPoint(i.kind) ? (i.kind === "sound" ? part(Math.min(i.length ?? 1, length - i.from)) : 6) : part(Math.max(i.to - i.from, 0.1)),
              }}
            />
          ))}
          <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: part(now) }} />
        </div>
        <span className="wide-only shrink-0 text-xs text-dim">New length {stamp(final)}</span>
      </div>
    </div>
  );
};
