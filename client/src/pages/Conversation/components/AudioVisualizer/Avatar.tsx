import { FC, useEffect, useRef } from "react";
import { Level } from "../../hooks/audioUtils";
import type { Mood } from "./Flame";

// Blue works, orange waits for the person to talk, red is paused, violet speaks, gold needs an answer.
export const AVATAR_TINT: Record<Mood, string> = {
  off: "#9fb0d8", ready: "#ff6b6b", listening: "#ff9a3a", working: "#4da3ff", speaking: "#b98cff", asking: "#ffd24a",
};
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

type AvatarProps = { picture: string; mood: Mood; voice: Level; you: Level };

// The person's own picture in a ring. The ring has the colour of what is going on and glows with the voice.
export const Avatar: FC<AvatarProps> = ({ picture, mood, voice, you }) => {
  const ring = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const level = mood === "speaking" ? voice : mood === "listening" ? you : null;
    const show = (loud: number) => {
      if (!ring.current) return;
      ring.current.style.boxShadow = `0 0 ${8 + loud * 26}px ${loud * 7}px ${AVATAR_TINT[mood]}`;
      ring.current.style.transform = calm ? "" : `scale(${1 + loud * 0.03})`;
    };
    show(0);
    if (!level) return;
    let request = 0;
    const frame = () => {
      show(level.get());
      request = requestAnimationFrame(frame);
    };
    request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  }, [mood, voice, you]);

  return (
    <span className="block h-full w-full p-[8%]" data-look="avatar">
      <span ref={ring} className="block h-full w-full overflow-hidden rounded-full border-2" style={{ borderColor: AVATAR_TINT[mood] }}>
        <img src={picture} alt="" draggable={false} className="h-full w-full object-cover" />
      </span>
    </span>
  );
};
