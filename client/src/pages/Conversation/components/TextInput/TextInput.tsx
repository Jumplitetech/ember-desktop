import { FC, useEffect, useRef, useState } from "react";
import { Button } from "../../../../components/Button/Button";
import { ClientVisualizer } from "../AudioVisualizer/ClientVisualizer";
import { Added } from "../../../../protocol/types";
import { Files } from "../Files/Files";
import { Level } from "../../hooks/audioUtils";
import { useSocketContext } from "../../SocketContext";

const Mic: FC<{ off?: boolean }> = ({ off }) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" fill={off ? "none" : "currentColor"} />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);

type Props = { files: Added[]; busy: boolean; talking: boolean; listening: boolean; speaking: boolean; connected: boolean; level: Level; talkKey: string };

// One bar for both ways: type in the box, or press the microphone and talk. Typing works while Ember listens.
export const TextInput: FC<Props> = ({ files, busy, talking, listening, speaking, connected, level, talkKey }) => {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const { sendMessage } = useSocketContext();
  const send = () => {
    if (!text.trim() && !files.length) return;
    sendMessage({ type: "text", data: text.trim() });
    setText("");
  };

  const attach = (ask: { do: string; id?: string }) => sendMessage({ type: "metadata", data: { attach_ask: ask } });

  // Typing anywhere in the window lands in the box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = (e.target as HTMLElement).closest("input, textarea, select, button, summary, a");
      if (!inField && e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.altKey && !e.metaKey) box.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="border-t border-line bg-panel/40 px-4 pb-4 pt-3">
      <div className="mx-auto max-w-3xl">
        {files.length > 0 && <div className="mb-2"><Files files={files} remove={id => attach({ do: "drop", id })} /></div>}
        <form
          className={`flex items-end gap-2 rounded-2xl border bg-navy p-2 focus-within:border-cyan ${talking ? "border-cyan" : "border-line"}`}
          onSubmit={e => {
            e.preventDefault();
            send();
          }}
        >
          <button
            type="button"
            aria-pressed={talking}
            aria-label={talking ? "Stop listening" : "Start talking"}
            title={talking ? "Stop listening" : "Start talking"}
            disabled={!connected}
            className={`flex h-12 shrink-0 items-center gap-2 rounded-xl px-4 font-semibold disabled:opacity-45 ${
              talking ? "bg-cyan text-navy hover:bg-white" : "border border-line bg-panel text-ink hover:border-cyan"
            }`}
            onClick={() => sendMessage({ type: "control", action: talking ? "pause" : "start" })}
          >
            <Mic off={!talking} />
            <span className="wide-only">{talking ? "Listening" : "Talk"}</span>
          </button>
          <button
            type="button" aria-label="Add files" title="Add documents, pictures or videos" disabled={!connected}
            className="flex h-12 w-11 shrink-0 items-center justify-center rounded-xl text-dim hover:bg-panel hover:text-cyan disabled:opacity-45"
            onClick={() => attach({ do: "pick" })}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.5a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" />
            </svg>
          </button>
          <textarea
            ref={box}
            onPaste={e => {
              if (!e.clipboardData.files.length || e.clipboardData.getData("text/plain")) return;
              e.preventDefault();
              attach({ do: "paste" });
            }}
            autoFocus
            aria-label="Message"
            className="scrollbar max-h-40 min-h-[48px] min-w-0 flex-1 resize-none bg-transparent px-2 py-3 !outline-none [field-sizing:content] placeholder:text-dim"
            placeholder={busy ? "Type the next request" : talking ? "Just talk, or type here" : "Type a message"}
            rows={1}
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          {(busy || speaking) && (
            <Button type="button" tone="stop" className="h-12 rounded-xl px-4" onClick={() => sendMessage({ type: "control", action: "endTurn" })}>
              Stop
            </Button>
          )}
          <Button type="submit" tone="main" className="h-12 rounded-xl px-4" disabled={(!text.trim() && !files.length) || !connected}>
            Send
          </Button>
        </form>
        <div className="mt-2 flex h-4 items-center gap-3 text-xs text-dim">
          {talking ? (
            <>
              <span className="shrink-0">{listening ? "Your voice" : "Getting the microphone ready"}</span>
              <div className="w-40"><ClientVisualizer level={level} active={listening} /></div>
              <span className="wide-only ml-auto">Press the microphone again to stop listening</span>
            </>
          ) : (
            <span>{talkKey ? `Microphone is off. ${talkKey} turns it on from any program.` : "Microphone is off."}</span>
          )}
        </div>
      </div>
    </div>
  );
};
