import { useLayoutEffect, useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { MARK, toDisplay, toValue } from "@/lib/points";

/*
  A bulleted text box. The value stays plain text with one point per line (what the server stores and
  drafts read); only the display adds "• " before each point.
  - Enter starts a new point, bullet included.
  - Backspace on a point's bullet joins it to the point above: it was a continuation.
  - Pasting several lines makes each line its own point.
  - Typing a line break any other way (or removing a bullet mid-text) joins that line to the point above.
 */

// A bullet a user might paste in from a CV or another list.
const PASTED_BULLET = /^\s*[•\-*–·▪◦●]\s*/;

export default function PointsInput({
  value,
  onChange,
  placeholder,
  maxLength,
  rows = 7,
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  "aria-label"?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Where the caret should land after an edit that rewrote the text around it.
  const caret = useRef<number | null>(null);
  const display = toDisplay(value);

  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const commit = (nextDisplay: string, nextCaret: number) => {
    const next = toValue(nextDisplay);
    if (maxLength && next.length > maxLength) return;
    caret.current = Math.min(nextCaret, toDisplay(next).length);
    onChange(next);
  };

  // Replaces the selection with text and puts the caret after it.
  const insert = (el: HTMLTextAreaElement, text: string) => {
    const { selectionStart: start, selectionEnd: end } = el;
    commit(display.slice(0, start) + text + display.slice(end), start + text.length);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const { selectionStart: start, selectionEnd: end } = el;
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // The first point of an empty box gets its bullet too.
      insert(el, display === "" ? `${MARK}\n${MARK}` : `\n${MARK}`);
      return;
    }
    if (e.key !== "Backspace" || start !== end) return;
    const lineStart = display.lastIndexOf("\n", start - 1) + 1;
    // The caret sits right after a bullet (or inside it): Backspace joins this point to the one above.
    if (start > lineStart + MARK.length || !display.startsWith(MARK, lineStart)) return;
    e.preventDefault();
    if (lineStart === 0) {
      // The first point has nothing above it; an empty one just clears the box.
      if (value === "") onChange("");
      return;
    }
    const above = display.slice(0, lineStart - 1);
    const rest = display.slice(lineStart + MARK.length);
    const joiner = above.endsWith(MARK) || rest === "" || rest.startsWith("\n") ? "" : " ";
    commit(above + joiner + rest, above.length + joiner.length);
  };

  const onPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData("text/plain");
    if (!text.includes("\n")) return;
    e.preventDefault();
    const lines = text.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(PASTED_BULLET, "").trim()).filter(Boolean);
    const el = e.currentTarget;
    const atLineStart = el.selectionStart === 0 || display[el.selectionStart - 1] === "\n";
    const lead = display === "" || (atLineStart && !display.startsWith(MARK, el.selectionStart)) ? MARK : "";
    insert(el, lead + lines.join(`\n${MARK}`));
  };

  return (
    <Textarea
      ref={ref}
      rows={rows}
      value={display}
      placeholder={placeholder ? toDisplay(placeholder) : undefined}
      // Typing into an empty box: the first point gets its bullet, so the caret moves past it.
      onChange={(e) => commit(e.target.value, e.target.selectionStart + (display === "" ? MARK.length : 0))}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      // A fixed height: more points scroll inside the box instead of growing the page.
      className="field-sizing-fixed resize-none overflow-y-auto leading-relaxed"
      {...rest}
    />
  );
}
