// How the widget writes times, amounts and tab names.
import { DateTime } from "luxon";
import { displayRounding, usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";

export function clockTime(at: number): string {
  return DateTime.fromMillis(at).toFormat("HH:mm:ss");
}

/** "14:02" today, else "Dec 18 14:02" */
export function dateTime(at: number): string {
  const d = DateTime.fromMillis(at);
  return d.hasSame(DateTime.now(), "day")
    ? d.toFormat("HH:mm")
    : d.toFormat("LLL d HH:mm");
}

/** Human duration, e.g. "40 s", "45 min" or "2.5 h". */
export function span(ms: number): string {
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec} s`;
  const min = ms / 60000;
  return min < 120 ? `${Math.round(min)} min` : `${(min / 60).toFixed(1)} h`;
}

/** When the "ago" label for `at` next changes (see `ago`), as an epoch time. */
export function nextLabelChange(at: number, t: number): number {
  const age = Math.max(0, t - at);
  if (age < 5000) return at + 5000;
  if (age < 60_000) return at + (Math.floor(age / 1000) + 1) * 1000;
  if (age < 120 * 60_000) return at + (Math.floor(age / 60_000) + 1) * 60_000;
  return at + (Math.floor(age / 3_600_000) + 1) * 3_600_000;
}

/** "socketables_soulcores" -> "Soulcores", "currency" -> "Currency" */
export function tabLabel(tab: string): string {
  const name = tab.replace(/^socketables_/, "").replaceAll("_", " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function signClass(v: number) {
  return v > 0 ? "text-green-400" : v < 0 ? "text-red-400" : "text-gray-500";
}

/** The labels that need the app's language or currency. */
export function useStashLabels() {
  const { t } = useI18nNs("stash_value");
  const { autoCurrency } = usePoeninja();

  /** Format a divine amount in div or the core currency; `signed` adds +/-. */
  function fmt(div: number, signed = false): string {
    const v = autoCurrency(Math.abs(div));
    const sign = signed ? (div < 0 ? "−" : div > 0 ? "+" : "") : "";
    return `${sign}${displayRounding(v.min)} ${v.currency}`;
  }

  function ago(at: number, now: number): string {
    const sec = Math.floor((Math.max(now, at) - at) / 1000);
    if (sec < 5) return t(":just_now");
    if (sec < 60) return t(":seconds_ago", [sec]);
    const min = Math.floor(sec / 60);
    if (min < 120) return t(":minutes_ago", [min]);
    const hours = Math.floor(min / 60);
    if (hours < 48) return t(":hours_ago", [hours]);
    return t(":days_ago", [Math.floor(hours / 24)]);
  }

  return { t, fmt, ago };
}
