import { FC, useEffect, useMemo, useState } from "react";
import { Entry, Opened, Picked, StudioNews, Video } from "../../protocol/types";
import { Button } from "../../components/Button/Button";
import { Editor } from "./Editor";

export type StudioState = {
  videos: Video[];
  recent: NonNullable<StudioNews["recent"]>;
  opened?: Opened;
  picked?: Picked;
  saving?: number | null;
  saved?: StudioNews["saved"];
  error?: string;
  loaded?: boolean;
};

export const withNews = (old: StudioState, news: StudioNews): StudioState => {
  const { thumbs, videos, ...rest } = news;
  const next = { ...old, ...rest };
  if (videos) Object.assign(next, { videos, loaded: true });
  if (thumbs) next.videos = next.videos.map(v => (thumbs[v.id] ? { ...v, thumb: thumbs[v.id] } : v));
  return next;
};

export const title = (name: string) => {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

type Ask = { do: string } & Record<string, unknown>;
export type StudioProps = {
  state: StudioState;
  job?: Entry;
  talking: boolean;
  send: (ask: Ask) => void;
  listen: (on: boolean) => void;
  ask: (text: string) => void;
};

export const Studio: FC<StudioProps> = props => {
  const { state, job, send } = props;
  const [chosen, setChosen] = useState("");
  const [search, setSearch] = useState("");
  const [project, setProject] = useState("");

  useEffect(() => {
    send({ do: "list" });
    send({ do: "recent" });
    const timer = setInterval(() => send({ do: "recent" }), 6000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const projects = useMemo(() => [...new Set(state.videos.map(v => v.project))], [state.videos]);
  const shown = state.videos.filter(v =>
    (!project || (project === "edited" ? v.edited : v.project === project)) && title(v.name).toLowerCase().includes(search.trim().toLowerCase()));
  const open = (id: string) => {
    setChosen(id);
    send({ do: "open", id });
  };

  const video = state.videos.find(v => v.id === chosen);
  if (video) {
    return state.opened?.id === chosen ? (
      <Editor key={chosen} {...props} video={video} opened={state.opened} back={() => setChosen("")} open={open} />
    ) : (
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <p role="status">{state.error || `Opening ${title(video.name)}…`}</p>
        <Button onClick={() => setChosen("")}>Back to all videos</Button>
      </div>
    );
  }

  const chip = (value: string, label: string) => (
    <button
      key={value} aria-pressed={project === value}
      className={`rounded-full border px-3 py-1 text-xs ${project === value ? "border-cyan text-cyan" : "border-line text-dim hover:border-cyan"}`}
      onClick={() => setProject(value)}
    >{label}</button>
  );

  return (
    <div className="scrollbar min-w-0 flex-1 p-5">
      <div className="mx-auto max-w-5xl">
        {(job || state.recent.length > 0) && (
          <section className="mb-6 rounded-2xl border border-line bg-panel p-4" aria-label="Being made now">
            <h2 className="font-semibold">{job ? "Being made now" : "Made in the last half hour"}</h2>
            {job && <p className="mt-1 text-sm text-cyan">{job.actions?.[job.actions.length - 1]?.label ?? "Thinking it through"}</p>}
            {state.recent.length > 0 && (
              <ul className="mt-3 flex gap-3 overflow-x-auto pb-1">
                {state.recent.map(file => (
                  <li key={file.id} className="w-20 shrink-0">
                    <img src={file.thumb} alt="" className="h-28 w-20 rounded-lg bg-navy object-cover" />
                    <p className="mt-1 truncate text-xs text-dim" title={`${file.project} · ${file.name}`}>{file.name}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 font-display text-lg">Videos</h2>
          <input
            type="search" aria-label="Search the videos" placeholder="Search" value={search} onChange={e => setSearch(e.target.value)}
            className="w-44 rounded-lg border border-line bg-navy px-3 py-1.5 text-sm placeholder:text-dim"
          />
          {chip("", "All")}
          {state.videos.some(v => v.edited) && chip("edited", "My edits")}
          {projects.map(name => chip(name, title(name)))}
        </div>
        {state.error && <p className="mb-3 text-sm text-[#ff8a8a]" role="alert">{state.error}</p>}
        <p className="mb-3 text-xs text-dim" role="status">
          {!state.loaded ? "Looking for the videos…" : `${shown.length} ${shown.length === 1 ? "video" : "videos"}. Open one to watch or change it.`}
        </p>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-4">
          {shown.map(v => (
            <li key={v.id}>
              <button className="group w-full text-left" onClick={() => open(v.id)}>
                <span className="relative block aspect-[9/14] overflow-hidden rounded-xl border border-line bg-panel group-hover:border-cyan">
                  {v.thumb && <img src={v.thumb} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />}
                  {v.edited && <span className="absolute left-2 top-2 rounded-full bg-cyan px-2 py-0.5 text-xs font-semibold text-navy">Edited</span>}
                </span>
                <span className="mt-1.5 block break-words text-sm leading-tight">{title(v.name)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
