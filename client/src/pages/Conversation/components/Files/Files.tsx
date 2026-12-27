import { FC } from "react";
import { Added } from "../../../../protocol/types";

const size = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const ending = (name: string) => (name.includes(".") ? name.split(".").pop()! : "file").slice(0, 5).toUpperCase();

// The files of a message, before it is sent (with a cross to take one out) and after.
export const Files: FC<{ files: Added[]; remove?: (id: string) => void }> = ({ files, remove }) => (
  <ul className="flex flex-wrap gap-2" aria-label="Added files">
    {files.map(file => (
      <li key={file.id} className="flex max-w-full items-center gap-2 rounded-xl border border-line bg-navy/70 p-1.5 pr-3 text-sm">
        {file.thumb ? (
          <img src={file.thumb} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-line text-[10px] font-semibold text-cyan">{ending(file.name)}</span>
        )}
        <span className="min-w-0">
          <span className="block max-w-[180px] truncate" title={file.name}>{file.name}</span>
          <span className="block text-xs text-dim">{size(file.size)}</span>
        </span>
        {remove && (
          <button
            type="button" aria-label={`Take out ${file.name}`} onClick={() => remove(file.id)}
            className="ml-1 h-7 w-7 shrink-0 rounded-full text-dim hover:bg-line hover:text-white"
          >✕</button>
        )}
      </li>
    ))}
  </ul>
);
