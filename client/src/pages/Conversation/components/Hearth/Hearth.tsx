import { FC, useEffect, useState } from "react";
import { Entry } from "../../../../protocol/types";
import { Level } from "../../hooks/audioUtils";
import { Avatar, AVATAR_TINT } from "../AudioVisualizer/Avatar";
import { EmberFace } from "../AudioVisualizer/EmberFace";
import { Flame, Mood } from "../AudioVisualizer/Flame";

const TITLE: Record<Mood, string> = {
  off: "Waking up",
  ready: "Ready when you are",
  listening: "I'm listening",
  working: "Working on it",
  speaking: "Speaking",
  asking: "I need your OK",
};
const TINT: Record<Mood, string> = {
  off: "#9fb0d8", ready: "#ec8a30", listening: "#ffb020", working: "#00d4ff", speaking: "#ff8a3a", asking: "#ffc846",
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

type Props = { look: "fire" | "avatar" | "own"; picture: string; mood: Mood; job?: Entry; voice: Level; you: Level; talking: boolean; connected: boolean; toggle: () => void };

// The fire or the avatar at the right side, with one line about what is going on. Press it to talk.
export const Hearth: FC<Props> = ({ look, picture, mood, job, voice, you, talking, connected, toggle }) => {
  const [now, setNow] = useState(Date.now());
  const counting = mood === "working" && !!job;
  useEffect(() => {
    if (!counting) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [counting]);

  const steps = job?.actions ?? [];
  const done = steps.filter(step => step.state !== "running").length;
  const step = [...steps].reverse().find(s => s.state === "running") ?? steps[steps.length - 1];
  const detail =
    mood === "working" ? step?.label ?? "Thinking it through"
    : mood === "listening" ? "Just talk normally"
    : mood === "ready" ? `Press ${look !== "fire" ? "my picture" : "the fire"} to talk, or type below`
    : mood === "asking" ? "Answer in the chat"
    : mood === "speaking" ? (job ? step?.label ?? "Still working too" : "Press Stop to interrupt")
    : "One moment";

  return (
    <section className="hearth relative shrink-0 overflow-hidden" style={{ color: (look !== "fire" ? AVATAR_TINT : TINT)[mood] }} aria-label="What Ember is doing">
      <div className="hearth-light pointer-events-none absolute inset-0" />
      <div className="relative flex flex-col items-center gap-2 px-2 py-4 text-center">
        <button
          type="button"
          className={`hearth-fire shrink-0 rounded-full ${look !== "fire" ? "hearth-face" : "h-[140px] w-[140px]"}`}
          disabled={!connected}
          aria-label={talking ? "Fire: stop listening" : "Fire: start talking"}
          title={talking ? "Press to stop listening" : "Press to talk"}
          onClick={toggle}
        >
          {look === "avatar" ? <EmberFace mood={mood} voice={voice} you={you} /> : look === "own" ? <Avatar picture={picture} mood={mood} voice={voice} you={you} /> : <Flame mood={mood} voice={voice} you={you} />}
        </button>
        <div className="w-full min-w-0">
          <p key={mood} className="rise font-display text-xl leading-tight">{look !== "fire" && mood === "ready" ? "Paused" : TITLE[mood]}</p>
          <p className="mt-1.5 line-clamp-2 break-words text-sm text-ink">{detail}</p>
          {counting && (
            <p className="mt-1.5 text-xs tabular-nums text-dim">
              {[clock(Math.max(0, now / 1000 - job!.at)), done > 0 && `${done} ${done === 1 ? "step" : "steps"} done`].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
