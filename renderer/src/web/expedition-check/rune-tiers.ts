// The rune tier list, as the user keeps it up to date in the widget settings.
//
// rune-ratings.json ships the grades read from the poe2mt.com tier list; the
// user's own grades (config `runeGrades`) override them, so a tier list change
// needs no rebuild: paste the page's text, or change one rune by hand.
import type { RuneRating, RuneRatingEntry, RuneRatingsFile } from "./rune-value";

export const GRADES = ["S+", "S", "A", "B", "C"] as const;

const RATING_OF: Record<string, Exclude<RuneRating, "unrated">> = {
  "S+": "great",
  "S": "good",
  "A": "good",
  "B": "neutral",
  "C": "neutral",
};

export function ratingOfGrade(grade: string): Exclude<RuneRating, "unrated"> {
  return RATING_OF[grade] ?? "neutral";
}

/** The shipped file with the user's grades applied (a grade "" removes the rune's grade). */
export function applyGrades(file: RuneRatingsFile, grades: Record<string, string> | undefined): RuneRatingsFile {
  if (!grades || !Object.keys(grades).length) return file;
  const runes: RuneRatingEntry[] = file.runes.map((r) => {
    const g = grades[r.id];
    if (g === undefined) return r;
    return g ? { ...r, grade: g, rating: ratingOfGrade(g) } : { ...r, grade: undefined, rating: "neutral" };
  });
  for (const [id, g] of Object.entries(grades)) {
    if (g && !runes.some((r) => r.id === id)) runes.push({ id, grade: g, rating: ratingOfGrade(g) });
  }
  return { ...file, runes };
}

/**
 * Grades from the text of a tier list page (select all, copy, paste): a line
 * that is only a tier starts that tier, and every rune name after it, alone
 * on its line or after the tier ("S+ Opulent"), takes it. Unknown words are
 * ignored, so menus and descriptions in the copied text do no harm.
 */
export function parseTierListText(text: string, runeIds: string[]): Record<string, string> {
  const known = new Set(runeIds.map((id) => id.toLowerCase()));
  const tierLine = /^(S\+|S|A|B|C|D|E|F)(?:\s*tier)?$/i;
  const out: Record<string, string> = {};
  let tier: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const head = tierLine.exec(line);
    if (head) {
      tier = head[1].toUpperCase();
      continue;
    }
    const prefixed = /^(S\+|S|A|B|C|D|E|F)\s+([A-Za-z]+)$/.exec(line);
    const grade = prefixed ? prefixed[1] : tier;
    const name = (prefixed ? prefixed[2] : line).toLowerCase();
    // first occurrence wins: page footers repeat tier headers with no runes
    if (grade && known.has(name) && !(name in out)) out[name] = grade;
  }
  return out;
}
