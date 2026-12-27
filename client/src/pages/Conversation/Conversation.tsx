import { FC, useCallback, useRef, useState } from "react";
import { Button } from "../../components/Button/Button";
import { Added, Autonomy, Entry, Metadata, Question, SessionState, Settings as Values, WSMessage } from "../../protocol/types";
import { Approval } from "./components/Approval/Approval";
import { AutonomySwitch } from "./components/AutonomySwitch/AutonomySwitch";
import { Avatar } from "./components/AudioVisualizer/Avatar";
import { EmberFace } from "./components/AudioVisualizer/EmberFace";
import { Flame, Mood } from "./components/AudioVisualizer/Flame";
import { Hearth } from "./components/Hearth/Hearth";
import { Settings } from "./components/Settings/Settings";
import { TextDisplay } from "./components/TextDisplay/TextDisplay";
import { TextInput } from "./components/TextInput/TextInput";
import { Level } from "./hooks/audioUtils";
import { useSocket } from "./hooks/useSocket";
import { Studio, StudioState, withNews } from "../Studio/Studio";
import { SocketContext } from "./SocketContext";

const keyName = (key: string) =>
  key.split("+").map(part => part[0].toUpperCase() + part.slice(1)).join(" + ");

export const Conversation: FC = () => {
  const you = useRef(new Level()).current;
  const assistant = useRef(new Level()).current;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [state, setState] = useState<SessionState>({});
  const [partial, setPartial] = useState("");
  const [question, setQuestion] = useState<Question | null>(null);
  const [notice, setNotice] = useState("");
  const [settings, setSettings] = useState<Values | null>(null);
  const [autonomy, setAutonomy] = useState<Autonomy | null>(null);

  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<Added[]>([]);
  const [over, setOver] = useState(false);
  const [videos, setVideos] = useState(false);
  const [studio, setStudio] = useState<StudioState>({ videos: [], recent: [] });

  const onMetadata = useCallback((data: Metadata) => {
    if (data.history) setEntries(data.history);
    if (data.entry) {
      const entry = data.entry;
      setEntries(old => (old.some(e => e.id === entry.id) ? old.map(e => (e.id === entry.id ? entry : e)) : [...old, entry]));
    }
    if (data.state) setState(data.state);
    if (data.partial !== undefined) setPartial(data.partial);
    if (data.question !== undefined) setQuestion(data.question);
    if (data.notice !== undefined) setNotice(data.notice);
    if (data.settings) setSettings(data.settings);
    if (data.autonomy) setAutonomy(data.autonomy);
    if (data.attach?.files) setFiles(data.attach.files);
    if (data.attach?.over !== undefined) setOver(data.attach.over);
    if (data.attach?.problem) setNotice(data.attach.problem);
    if (data.studio) setStudio(old => withNews(old, data.studio!));
  }, []);

  const onMessage = useCallback(
    (message: WSMessage) => {
      if (message.type === "audio") (message.who === "you" ? you : assistant).set(message.rms, message.pitch);
      else if (message.type === "metadata") onMetadata(message.data);
    },
    [onMetadata, you, assistant],
  );
  const { socketStatus, sendMessage } = useSocket(onMessage);

  const talking = state.mic_muted === false;
  const listening = !!state.listening;
  const busy = !!(state.acting || state.thinking);
  const status = question
    ? "Needs your OK"
    : state.stopping ? "Stopping"
    : state.speaking ? "Speaking"
    : busy ? "Working"
    : listening ? "Listening"
    : talking ? "Starting mic"
    : "Ready";

  const talkKey = settings?.talk_key ? keyName(settings.talk_key) : "";
  const connected = socketStatus === "connected";
  const light = !connected ? "bg-[#ff5a5a]" : question ? "bg-[#ffb020]" : listening || busy ? "bg-cyan" : "bg-dim";

  const mood: Mood = !connected ? "off"
    : question ? "asking"
    : state.speaking ? "speaking"
    : busy || state.stopping ? "working"
    : listening ? "listening"
    : "ready";
  const look = settings?.look === "avatar" ? "avatar" : settings?.look === "own" && settings.picture ? "own" : "fire";
  const picture = settings?.picture ?? ""; // Without a picture it stays the fire.
  const job = busy ? [...entries].reverse().find(e => e.who === "assistant" && e.status === "working") : undefined;

  return (
    <SocketContext.Provider value={{ socketStatus, sendMessage }}>
      <div className="flex h-screen flex-col">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2">
          <div className={`h-11 w-11 shrink-0 ${videos ? "" : "small-fire"}`}>{look === "avatar" ? <EmberFace mood={mood} voice={assistant} you={you} /> : look === "own" ? <Avatar picture={picture} mood={mood} voice={assistant} you={you} /> : <Flame mood={mood} voice={assistant} you={you} />}</div>
          <div className="shrink-0">
            <h1 className="font-display text-lg leading-tight">Ember</h1>
            <p className="flex items-center gap-1.5 text-xs text-dim">
              <span className={`h-2 w-2 shrink-0 rounded-full ${light}`} />
              <span role="status" className="truncate">{connected ? status : "Starting"}</span>
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {autonomy && <AutonomySwitch value={autonomy} />}
            <Button className={`text-sm ${videos ? "border-cyan" : ""}`} aria-pressed={videos} onClick={() => setVideos(!videos)}>{videos ? "Chat" : "Videos"}</Button>
            <Button className="text-sm" aria-expanded={open} onClick={() => setOpen(!open)}>Settings</Button>
          </div>
        </header>
        {settings?.old_bar && (
          <div className="flex items-center gap-3 border-b border-line bg-panel px-5 py-2 text-sm">
            <span className="flex-1">The old localdive bar is still open. Ember replaces it.</span>
            <Button className="py-1" onClick={() => sendMessage({ type: "metadata", data: { close_old: true } })}>Close the old bar</Button>
          </div>
        )}
        {videos && question && (
          <button className="border-b border-line bg-[#3a2c0c] px-5 py-2 text-left text-sm underline" onClick={() => setVideos(false)}>Ember needs your OK. Open the chat.</button>
        )}
        {notice && (
          <div className="flex items-start gap-3 border-b border-line bg-[#3a2c0c] px-5 py-2 text-sm" role="alert">
            <span className="flex-1 break-words">{notice}</span>
            <button className="underline" onClick={() => setNotice("")}>Close</button>
          </div>
        )}
        <div className="relative flex min-h-0 flex-1">
          {videos ? (
            <Studio
              state={studio} job={job} talking={talking}
              send={ask => sendMessage({ type: "metadata", data: { studio_ask: ask } })}
              listen={on => sendMessage({ type: "control", action: on ? "start" : "pause" })}
              ask={text => {
                sendMessage({ type: "text", data: text });
                setVideos(false);
              }}
            />
          ) : (
            <TextDisplay entries={entries} partial={partial} ask={text => sendMessage({ type: "text", data: text })}>
              {question && <Approval question={question} />}
            </TextDisplay>
          )}
          {!videos && <Hearth
            look={look} picture={picture} mood={mood} job={job} voice={assistant} you={you} talking={talking} connected={connected}
            toggle={() => sendMessage({ type: "control", action: talking ? "pause" : "start" })}
          />}
          {open && settings && (
            <aside className="scrollbar absolute inset-y-0 right-0 w-80 max-w-full border-l border-line bg-panel p-5" aria-label="Settings">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">Settings</h2>
                <button className="text-sm underline" onClick={() => setOpen(false)}>Close</button>
              </div>
              <Settings values={settings} busy={busy} />
              <p className="mt-4 text-xs text-dim">
                {talkKey && `${talkKey} starts and stops listening in any program. `}Escape twice stops the work.
              </p>
            </aside>
          )}
        </div>
        <TextInput
          files={files} busy={busy} talking={talking} listening={listening} speaking={!!state.speaking} connected={connected} level={you} talkKey={talkKey}
        />
        {over && (
          <div className="pointer-events-none fixed inset-3 z-10 flex items-center justify-center rounded-3xl border-2 border-dashed border-cyan bg-navy/90">
            <p className="font-display text-xl text-cyan">Drop it here for Ember</p>
          </div>
        )}
      </div>
    </SocketContext.Provider>
  );
};
