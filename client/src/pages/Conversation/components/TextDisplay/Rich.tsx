import { FC, ReactNode } from "react";

// Bold, code, headings, lists and tables, as Ember writes them. Everything stays text, never HTML.
const inline = (text: string): ReactNode[] =>
  text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>
    : /^`[^`]+`$/.test(part) ? <code key={i} className="rounded bg-navy px-1 text-[0.9em]">{part.slice(1, -1)}</code>
    : part,
  );

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map(cell => cell.trim());
const isRow = (line = "") => /^\s*\|.*\|\s*$/.test(line);
const isRule = (line = "") => isRow(line) && /^[\s|:-]+$/.test(line);
const ITEM = /^\s*([-*•]|\d+[.)])\s+(.*)$/;
const HEAD = /^#{1,4}\s+(.*)$/;

export const Rich: FC<{ text: string }> = ({ text }) => {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length; ) {
    const start = i;
    const line = lines[i];
    const head = line.match(HEAD);
    if (!line.trim()) i++;
    else if (isRow(line) && isRule(lines[i + 1])) {
      const rows: string[][] = [];
      for (i += 2; isRow(lines[i]); i++) rows.push(cells(lines[i]));
      out.push(
        <div key={start} className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-line/50">
              <tr>{cells(line).map((c, n) => <th key={n} className="px-3 py-2 font-semibold">{inline(c)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r} className="border-t border-line">
                  {row.map((c, n) => <td key={n} className="px-3 py-2 align-top">{inline(c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (ITEM.test(line)) {
      const items: [string, string][] = [];
      for (let m; i < lines.length && (m = lines[i].match(ITEM)); i++) items.push([/\d/.test(m[1]) ? m[1] : "•", m[2]]);
      out.push(
        <ul key={start} className="space-y-1">
          {items.map(([mark, words], n) => (
            <li key={n} className="flex gap-2">
              <span className="shrink-0 text-cyan">{mark}</span>
              <span className="min-w-0 break-words">{inline(words)}</span>
            </li>
          ))}
        </ul>,
      );
    } else if (head) {
      i++;
      out.push(<p key={start} className="pt-1 font-semibold text-white">{inline(head[1])}</p>);
    } else {
      const words: string[] = [];
      do words.push(lines[i++]);
      while (i < lines.length && lines[i].trim() && !ITEM.test(lines[i]) && !HEAD.test(lines[i]) && !isRow(lines[i]));
      out.push(<p key={start} className="whitespace-pre-wrap break-words">{inline(words.join("\n"))}</p>);
    }
  }
  return <div className="select-text space-y-2">{out}</div>;
};
