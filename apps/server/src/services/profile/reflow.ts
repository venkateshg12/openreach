/*
  PDF text keeps the page's line breaks, so a bullet that wraps on the page arrives as two or three
  lines and only the first carries the bullet mark. This joins each wrapped line back onto its bullet,
  so "one point per line" holds for the model, the pattern-matching fallback and the stored CV text.

  A line continues the bullet above it when it has no bullet mark of its own, isn't a section heading,
  and the page line above didn't end a sentence and either ran to the full width of the page (it
  wrapped) or this line starts in lowercase. A title line after a bullet ("RelayDesk | Live chat") stays apart.
 */

const BULLET = /^[•\-*–·▪◦●]\s/;
const HEADING = /^(summary|about|profile|objective|education|academics?|experience|work experience|professional experience|employment|internships?|projects?|personal projects|skills|technical skills|achievements?|awards?|certifications?|certificates?|links in this pdf:?)\b[:\s]*$/i;
const ENDS_SENTENCE = /[.!?:;]["')\]]?$/;
// A page line at least this share of the longest bullet line ran to the edge of the page.
const FULL_WIDTH = 0.75;

export const joinWrappedBullets = (text: string): string => {
    const lines = text.split("\n");
    const bulletLengths = lines.map((l) => l.trim()).filter((l) => BULLET.test(l)).map((l) => l.length);
    if (bulletLengths.length === 0) return text;
    const width = Math.max(...bulletLengths);

    const out: string[] = [];
    let inBullet = false;
    let lastPageLine = ""; // the last line as it was on the page, before any joining
    for (const raw of lines) {
        const line = raw.trim();
        const continues =
            inBullet &&
            line !== "" &&
            !BULLET.test(line) &&
            !HEADING.test(line) &&
            !ENDS_SENTENCE.test(lastPageLine) &&
            (lastPageLine.length >= width * FULL_WIDTH || /^[a-z]/.test(line));
        if (continues) out[out.length - 1] = `${out[out.length - 1]!.trimEnd()} ${line}`;
        else {
            inBullet = BULLET.test(line);
            out.push(raw);
        }
        lastPageLine = line;
    }
    return out.join("\n");
};
