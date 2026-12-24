import { looksLikeGemReward, normalize, parseLine } from "./parsing";

// The panel's own title is a positive "the panel is open" signal even though
// parseLine() deliberately rejects it as a reward *row*. Checking it separately
// is what lets "open, but nothing recognized yet" be told apart from "not
// open" - which is the entire distinction the placeholder now hangs on. It is
// only ever a bonus: a capture region cropped tight to the reward rows (the
// default one is) simply never sees the title, and detection falls back to the
// reward rows themselves, which is the common case.
const PANEL_TITLE = "runeshape";

/**
 * How strongly this scan says "the Combinations panel is open".
 *
 * "strong" - the panel's title, or a line carrying a reward row's own markers
 *            (an explicit "Nx" quantity, or the "Skill Level 20:"/"Support:"
 *            form). One qualifying line is enough; see looksLikeGemReward()
 *            for the measurement behind that.
 * "weak"   - something parsed as a row, but nothing that a reward row is
 *            recognisable BY. This is what stray world text looks like: a
 *            chest label or monster name sitting inside the capture region
 *            parses perfectly well as a nameless, priceless row.
 * "none"   - nothing parsed at all.
 *
 * The distinction exists because "weak" was being treated as proof the panel
 * was open. That put a spurious "?" row on screen just after closing the
 * panel, and - worse, because it also reset the close countdown - a label that
 * stayed in the region would have held the widget open, polling every 700ms,
 * indefinitely.
 */
export function panelSignal(
  source: Array<{ text: string }>,
): "strong" | "weak" | "none" {
  let weak = false;
  for (const row of source) {
    // Checked first and separately: parseLine() deliberately rejects the title
    // as a reward row, but it is the most direct evidence there is.
    if (normalize(row.text).includes(PANEL_TITLE)) return "strong";
    const parsed = parseLine(row.text);
    if (!parsed) continue;
    if (parsed.explicitQuantity || looksLikeGemReward(row.text))
      return "strong";
    weak = true;
  }
  return weak ? "weak" : "none";
}
