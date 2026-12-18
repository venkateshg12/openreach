import { useState } from "react";
import { X } from "lucide-react";

/** Free-text chips: Enter or comma adds, Backspace on an empty field removes the last one. */
export default function TagInput({ value, onChange, placeholder, suggestions = [] }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; suggestions?: readonly string[] }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const t = raw.trim();
    if (t && !value.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]);
    setText("");
  };
  const unused = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));
  return (
    <div>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 py-2 shadow-[0_1px_2px_rgb(29_36_51/0.04)] transition-[border-color,box-shadow] duration-150 hover:border-input focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/15">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-lavender px-2.5 py-1 text-xs font-medium text-lavender-ink">
            {v}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="opacity-60 hover:opacity-100" aria-label={`Remove ${v}`}>
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(text); }
            else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => text && add(text)}
          placeholder={value.length ? "" : placeholder}
          className="min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      {unused.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {unused.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-dashed border-line-dashed px-2.5 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary">
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
