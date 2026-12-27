// The message types of PersonaPlex. They travel as JSON inside the window instead of as bytes
// over a web socket, so no other program or web page can reach the assistant.
export type ControlAction = "start" | "endTurn" | "pause" | "restart";

export type WSMessage =
  | { type: "handshake" }
  | { type: "audio"; who: Speaker; rms: number; pitch?: number }
  | { type: "text"; data: string }
  | { type: "control"; action: ControlAction }
  | { type: "metadata"; data: Metadata };

export type SocketStatus = "connected" | "disconnected" | "connecting";
export type Speaker = "you" | "assistant";

export type Action = {
  id: string;
  label: string;
  detail: string;
  kind: string;
  state: "running" | "done" | "failed";
  error?: string;
};

// A file the person added to a message. The window never learns where it is on the disk.
export type Added = { id: string; name: string; kind: "picture" | "video" | "sound" | "document"; size: number; thumb: string };

export type Entry = {
  id: string;
  who: Speaker;
  at: number;
  text: string;
  by?: "voice" | "text";
  status: "sent" | "queued" | "working" | "completed" | "failed" | "cancelled" | "asked";
  actions?: Action[];
  files?: Added[];
  seconds?: number;
};

export type SessionState = {
  listening?: boolean;
  speaking?: boolean;
  thinking?: boolean;
  acting?: boolean;
  stopping?: boolean;
  mic_muted?: boolean;
  voice?: "off" | "loading" | "ready" | "unavailable";
};

export type Question = {
  response_id: string;
  prompt: string;
  options: string[];
  detail?: string;
  voice?: boolean;
};

export type Settings = {
  microphone: string;
  speaker: string;
  microphones: string[];
  speakers: string[];
  reply_voice: boolean;
  voice: string;
  look: "fire" | "avatar" | "own";
  picture: string;
  others: boolean;
  voices: [string, string][];
  model: string;
  talk_key: string;
  show_key: string;
  old_bar: boolean;
};

export type Autonomy = { on: boolean; ends: string };

// The video workspace. Times are seconds of the original video, places are parts of the picture (0 to 1, the middle of the thing).
export type Video = { id: string; name: string; project: string; at: number; size: number; edited: boolean; thumb: string };
export type ItemKind = "text" | "cover" | "mute" | "cut" | "picture" | "clip" | "sound";
export type Item = {
  id: string; kind: ItemKind; from: number; to: number;
  x: number; y: number; w: number; h: number;
  text?: string; size?: number; color?: string; style?: "box" | "blur"; volume?: number;
  file?: string; name?: string; url?: string; shape?: number; length?: number;
};
export type Edits = { start: number; end: number; items: Item[] };
export type Opened = { id: string; url: string; duration: number; width: number; height: number; edits: Edits | null };
export type Picked = { kind: ItemKind; file: string; name: string; duration: number; shape: number; url: string };
export type StudioNews = {
  videos?: Video[];
  thumbs?: Record<string, string>;
  recent?: { id: string; name: string; project: string; at: number; thumb: string }[];
  opened?: Opened;
  picked?: Picked;
  saving?: number | null;
  saved?: { id: string; name: string; seconds: number };
  error?: string;
};

// What the engine tells the window, and what the window asks for.
export type Metadata = {
  history?: Entry[];
  entry?: Entry;
  state?: SessionState;
  partial?: string;
  question?: Question | null;
  notice?: string;
  settings?: Settings;
  autonomy?: Autonomy;
  studio?: StudioNews;
  attach?: { files?: Added[]; problem?: string; over?: boolean };
} & { [request: string]: unknown };
