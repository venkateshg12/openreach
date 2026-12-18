/* Bullet points as plain text: one point per line, no bullet symbols. The form shows a "• " before each. */

export const MARK = "• ";

export const toDisplay = (value: string) => (value === "" ? "" : value.split("\n").map((p) => MARK + p).join("\n"));

/** Display text back to points: a line that lost its bullet continues the point above. */
export const toValue = (display: string) => {
  const points: string[] = [];
  display.split("\n").forEach((line, i) => {
    if (line.startsWith(MARK.trimEnd())) points.push(line.slice(line.startsWith(MARK) ? MARK.length : 1));
    else if (i === 0 || points.length === 0) points.push(line);
    else points[points.length - 1] = [points[points.length - 1], line.trim()].filter(Boolean).join(" ");
  });
  return points.join("\n");
};

/** What gets saved: trimmed points, empty ones dropped. */
export const cleanPoints = (value: string | undefined) =>
  (value ?? "").split("\n").map((p) => p.trim()).filter(Boolean).join("\n");
