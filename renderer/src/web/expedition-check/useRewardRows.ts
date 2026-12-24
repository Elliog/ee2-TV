import { computed, shallowRef, type Ref } from "vue";
import { useLeagues } from "@/web/background/Leagues";
import { displayRounding, usePoeninja } from "@/web/background/Prices";
import type { ExpeditionWidget } from "../overlay/widgets";
import { cachedManual, manualTarget, runManual } from "./manual-trade";
import { looksLikeOcrNoise, parseLine, resolveGemKey } from "./parsing";
import { buildPriceIndex, resolvePrice } from "./price-match";
import { assignValueTiers, type DisplayRow, type RawRow } from "./reward-rows";
import { joinEligibleRows } from "./row-join";
import type { useRuneLayer } from "./useRuneLayer";

// Only the categories that can actually appear as Runeshape Combinations costs -
// matches a prior tool's curated list, avoiding false fuzzy matches
// against unrelated poe.ninja categories (Essences, Omens, etc.).
const EXPEDITION_PRICE_CATEGORIES = [
  "Currency",
  "Runes",
  "Expedition",
  "Verisium",
  "UncutGems",
];

/** The rows read from the panel, with their prices and runes. */
export function useRewardRows(
  config: () => ExpeditionWidget,
  rawRows: Ref<RawRow[]>,
  { runeRows, runesFor }: ReturnType<typeof useRuneLayer>,
) {
  const { getFlatPriceEntries, autoCurrency } = usePoeninja();

  // Bumped by manual lookups so `rows` recomputes with their cached result.
  const manualTick = shallowRef(0);
  const leagues = useLeagues();

  function onPriceClick(row: DisplayRow): void {
    const league = leagues.selectedId.value;
    if (!row.manual || !league) return;
    runManual(row.manual, league, () => {
      manualTick.value++;
    });
  }

  // Every line that parses as a plausible reward row (parseLine already rejects the
  // panel title and anything too short/wordless to be real) is shown - at "?" if no
  // price resolves, rather than silently dropped. That used to not be true: with the
  // previous Tesseract-based engine, an unresolved line was disproportionately likely
  // to be icon-glyph noise misread as text, so dropping it kept the display clean
  // without much real loss. Windows OCR doesn't produce that kind of noise (validated
  // against every real test capture - see EXPEDITION_CHECK.md), so an unresolved line
  // now is far more likely to be a real reward with no price *data* available -
  // several ordinary named skill/support gem rewards (e.g. "Skill Level 20: Conductive
  // Runes", "Support: Concussive Runes") were confirmed to have no matching category
  // anywhere in the price feed at all, not a matching bug. Surfacing "?" makes that
  // visible instead of silently invisible, whether the cause is missing data or an
  // actual bug - either way, seeing the row is strictly more useful than not.
  //
  // Gem rows (resolveGemKey) still route through their own key rather than the raw
  // name for a resolved price - and must never guess when the level can't be read
  // (gem.key === null), since adjacent levels differ several-fold in price.
  //
  // The OCR engine (main/src/vision/WindowsOcr.ts) doesn't expose any per-word
  // confidence score to filter on in the first place - worth knowing if it's ever
  // tempting to add that back. It was tried with the previous Tesseract-based engine
  // and rejected: real proper-noun words ("Uhtred's", "Gemcutter's") scored in the
  // exact same low range as pure icon-glyph garbage, so confidence-based stripping
  // collapsed distinct items like the five "X's Saga" recipes down to the same bare,
  // ambiguous "Saga", risking a fuzzy-match onto the wrong one. Matching against the
  // full, unedited line avoids that failure mode entirely.
  function buildRows(sourceRows: RawRow[]): DisplayRow[] {
    const priceIndex = buildPriceIndex(
      getFlatPriceEntries(EXPEDITION_PRICE_CATEGORIES),
    );
    const out: DisplayRow[] = [];
    // Off means off: with trackRunes unset the join is not even computed.
    // Only lines that survive parseLine take part: a rejected line is never shown,
    // so it must not win a strip from a row that is.
    const parsedRows = sourceRows.map((r) => parseLine(r.text));
    const strips = config().trackRunes
      ? joinEligibleRows(
          sourceRows,
          runeRows.value,
          parsedRows.map((p) => p !== null),
        )
      : [];

    for (const [i, raw] of sourceRows.entries()) {
      const parsed = parsedRows[i];
      if (!parsed) continue;
      // Stylized text (the panel title, border ornaments) OCRs to tokens like
      // "iwat10l6". Kept only if it still resolves to a price below.
      const noise = looksLikeOcrNoise(parsed.name);

      const gem = resolveGemKey(parsed.name);
      const lookupKey = gem.isGemRow ? gem.key : parsed.name;

      let priceText = "?";
      let totalValue: number | null = null;
      if (lookupKey) {
        const resolved = resolvePrice(lookupKey, priceIndex);
        if (resolved) {
          totalValue = resolved.entry.primaryValue * parsed.quantity;
          priceText = formatPrice(resolved.entry.primaryValue, parsed.quantity);
        }
      }
      if (noise && totalValue === null) continue;
      out.push({
        quantity: parsed.quantity,
        displayName: parsed.name,
        y: raw.y,
        height: raw.height,
        totalValue,
        valueTier: null, // filled in below, once every row's totalValue is known
        // Which text line belongs to which rune row is decided by joinRows
        // (row-join.ts), over ALL text lines at once because a strip may go to
        // only one of them.
        runes: runesFor(raw.text, strips[i] ?? null),
        ...(totalValue === null
          ? tradeSearch(raw.text, priceText)
          : { manual: null, priceText, clickable: false, loading: false }),
      });
    }

    assignValueTiers(out);
    return out;
  }

  /** What a row without a poe.ninja price shows: its one-off trade search. */
  function tradeSearch(text: string, unpriced: string) {
    const manual = manualTarget(text);
    const league = leagues.selectedId.value;
    const state = manual && league ? cachedManual(manual, league) : undefined;
    return {
      manual,
      priceText: state && state.kind !== "loading" ? state.text : unpriced,
      loading: state?.kind === "loading",
      clickable: manual !== null && state?.kind !== "done",
    };
  }

  function formatPrice(primaryValueDivine: number, quantity: number): string {
    const currencyValue = autoCurrency(primaryValueDivine * quantity);
    return `${displayRounding(currencyValue.min, false, true)} ${currencyValue.currency}`;
  }

  // Rebuilt from getFlatPriceEntries()'s current snapshot each time rawRows changes,
  // rather than cached in its own computed - getFlatPriceEntries() reads a plain,
  // non-reactive variable inside usePoeninja(), so a separately-cached index would
  // have no reactive dependency to invalidate on and could get stuck on stale (or
  // empty, pre-fetch) data forever. Tying it to `rawRows` instead means it's rebuilt
  // exactly when there's new OCR output to price anyway - cheap, for ~100 entries.
  const rows = computed<DisplayRow[]>(() => {
    if (manualTick.value < 0) return [];
    return buildRows(rawRows.value);
  });

  return { rows, onPriceClick };
}
