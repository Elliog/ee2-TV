// --- Panel detection and polling ------------------------------------------
//
// PoE2 exposes nothing that says "the Runeshape Combinations panel is open" -
// no API, no separate window, no client log line. The only evidence available
// is what is inside the capture region, so "open" has to be INFERRED from the
// scan this widget already runs for pricing. That is what panelSignal()
// (panel-signal.ts) does, and it is the whole basis for the widget appearing
// and disappearing on its own.
//
// There are two scanning modes, and the difference is only WHEN the timer
// runs - the detection logic below is identical in both:
//
//   continuousScan off (default) - the timer starts when a hotkey scan finds
//     something and stops again once the panel is gone. The pre-existing
//     behaviour. Nothing is scanned while you are just playing.
//   continuousScan on (experimental) - the timer runs for the whole session,
//     because a timer that only starts once something has been found can never
//     be the thing that notices the panel OPENING. That is the only way the
//     widget can appear on its own, and it is also why the setting is off by
//     default: every tick is one game-window screenshot plus one Windows-OCR
//     call (which main services by spawning a PowerShell subprocess), forever.
//
// Either way the interval is the user's, which is why it is a setting.
// (DEFAULT_POLL_INTERVAL_MS itself is in widget-config.ts, where the config
// migration needs it.)
//
// Floor/ceiling applied at USE time, not on the stored value, so a hand-edited
// or future-changed config can never turn this into a screenshot-per-frame
// loop, and a typo'd huge number can't silently disable the widget.
import { onUnmounted, shallowRef, watch } from "vue";
import { Host } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import type { ExpeditionWidget } from "../overlay/widgets";
import { panelSignal } from "./panel-signal";
import { regionKey } from "./region-follow";
import type { RawRow } from "./reward-rows";
import { nextOcrStatus, ocrStatus } from "./scan-status";
import { DEFAULT_POLL_INTERVAL_MS } from "./widget-config";

const MIN_POLL_INTERVAL_MS = 1000;
const MAX_POLL_INTERVAL_MS = 30000;
const CLOSE_AFTER_EMPTY_POLLS = 2;

// While the panel is OPEN the timer does a different job, so it runs at a
// different rate - fixed, and much faster than the user's watch interval.
//
// The setting answers "how often should I look for the panel opening", which is
// the expensive question: it runs all session and every tick costs a screenshot
// and an OCR subprocess. Once the panel is open the question is "is it still
// there, and are the values current", which is asked perhaps a dozen times per
// encounter and needs to be answered promptly - results that outlive the panel
// by several seconds read as stale.
//
// Tying both to one number made raising the watch interval (the whole point of
// the setting) also make the display slower to clear, which is backwards. At
// 700ms and CLOSE_AFTER_EMPTY_POLLS=2 the widget clears about 1.5-2s after the
// panel goes, against a measured ~300ms OCR round trip, so requests never pile
// up.
const ACTIVE_POLL_INTERVAL_MS = 700;
/** How long a manual scan that found nothing stays acknowledged on screen. */
const SCAN_ACK_MS = 2000;

// Long enough that it never trips on a merely slow scan, short enough that a
// stall is invisible in play. Main now replies with `error` on every failure,
// so this is only a guard for a reply that never comes (a crashed or hung
// main). Without it the guard would latch and polling would stop for good - a
// far worse failure than the occasional overlap it is there to prevent.
const POLL_TIMEOUT_MS = 5000;

// Debounced because these values are bound live to settings inputs: the
// interval box updates the config on every keystroke, so typing "3000" would
// otherwise restart the timer four times and fire four immediate OCR scans on
// the way through "3", "30", "300". The region fields have the same shape.
const RESTART_DEBOUNCE_MS = 400;

export function usePanelScan(
  config: () => ExpeditionWidget,
  on: {
    /** results are in, or a scan the user asked for found nothing: be on screen */
    show: () => void;
    close: () => void;
  },
) {
  const { queuePricesFetch } = usePoeninja();

  const rawRows = shallowRef<RawRow[]>([]);

  /** True while the Combinations panel is believed to be on screen. */
  const panelOpen = shallowRef(false);
  /** True briefly after a HOTKEY scan that found nothing - see the widget. */
  const showScanAck = shallowRef(false);

  // The press of the text reply that set rawRows, see useRuneLayer's runeReply.
  const pricedPressTime = shallowRef<number | null>(null);
  // OCR line count of the last non-confirming hotkey reply, to tell "no text"
  // from "text but no reward rows".
  const lastEmptyLineCount = shallowRef(0);

  function pollIntervalMs(): number {
    const configured = config().pollIntervalMs;
    if (typeof configured !== "number" || !Number.isFinite(configured)) {
      return DEFAULT_POLL_INTERVAL_MS;
    }
    return Math.min(
      Math.max(configured, MIN_POLL_INTERVAL_MS),
      MAX_POLL_INTERVAL_MS,
    );
  }

  /** The rate the timer should run at right now - see ACTIVE_POLL_INTERVAL_MS. */
  function currentIntervalMs(): number {
    return panelOpen.value ? ACTIVE_POLL_INTERVAL_MS : pollIntervalMs();
  }

  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let scanAckTimer: ReturnType<typeof setTimeout> | null = null;
  let emptyPollCount = 0;
  // When the poll we are waiting on was sent, or 0 if none is outstanding.
  //
  // Serves two purposes. It is how a poll's own reply is told from a hotkey
  // press's (replies carry no request id) - used only for the acknowledgement
  // message, so getting it wrong costs one short message, never a price. And it
  // is the in-flight guard: at most ONE polled scan exists at a time.
  //
  // The guard matters because a scan is not cheap - a full game-window
  // screenshot, a PNG written to temp, and a PowerShell subprocess - and the
  // timer does not care whether the last one finished. The measured round trip
  // is ~300ms against a 700ms active interval, so normally there is headroom;
  // but under load (a 4K screenshot, antivirus inspecting the temp file, the
  // game busy) a slow scan would have the next tick pile a SECOND subprocess on
  // top, making the backlog worse exactly when the machine is least able to
  // absorb it. Skipping the tick instead degrades to a slower refresh, which is
  // the right way to lose.
  let pollSentAt = 0;

  function pollInFlight(): boolean {
    if (pollSentAt === 0) return false;
    if (Date.now() - pollSentAt > POLL_TIMEOUT_MS) {
      pollSentAt = 0;
      return false;
    }
    return true;
  }

  function requestScan() {
    const { region, trackRunes } = config();
    if (!region) return;
    // Skip this tick rather than queue behind the outstanding scan. Only polling
    // is throttled: a hotkey press is handled entirely in main and never reaches
    // here, so a deliberate keypress always gets a scan.
    if (pollInFlight()) return;
    pollSentAt = Date.now();
    Host.sendEvent({
      name: "CLIENT->MAIN::request-ocr",
      payload: {
        target: "expedition-price",
        region,
        // Read fresh each poll, so toggling the setting takes effect on the
        // very next scan rather than needing the widget rebuilt.
        detectRunes: trackRunes === true,
      },
    });
  }

  function stopWatching() {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    // Any reply still in flight is for a scan nobody is waiting on now.
    pollSentAt = 0;
  }

  /** Whether the timer should be running right now, given mode and state. */
  function shouldWatch(): boolean {
    if (!config().region) return false;
    // Continuous mode watches always; hotkey mode only watches while there is
    // something on screen to notice the disappearance of.
    return config().continuousScan === true || panelOpen.value;
  }

  function syncWatching(scanNow: boolean) {
    if (!shouldWatch()) {
      stopWatching();
      return;
    }
    stopWatching();
    // Scanning once immediately keeps the widget from being blind for a whole
    // interval after startup or a settings change. Skipped when re-syncing for a
    // reason that isn't a user action, so the timer isn't perpetually reset.
    if (scanNow) requestScan();
    // Re-read on every sync rather than captured once: syncWatching() is called
    // whenever the panel opens or closes, which is exactly when the rate changes.
    pollTimer = setInterval(requestScan, currentIntervalMs());
  }

  let restartTimer: ReturnType<typeof setTimeout> | null = null;

  function scheduleRestart() {
    if (restartTimer !== null) clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      restartTimer = null;
      syncWatching(true);
    }, RESTART_DEBOUNCE_MS);
  }

  watch(
    [
      // By value: an equal region from a config broadcast would otherwise restart
      // the timer and fire an immediate scan (syncWatching(true)) in continuous
      // mode, or while a panel is open.
      () => regionKey(config().region),
      () => config().pollIntervalMs,
      () => config().continuousScan,
    ],
    scheduleRestart,
  );

  // Not `immediate: true` on the watch above: startup should scan at once (in
  // continuous mode) rather than after the debounce.
  syncWatching(true);

  function closePanel() {
    panelOpen.value = false;
    emptyPollCount = 0;
    rawRows.value = [];
    // on.close: the rune layer replies on its own event and is never cleared by the
    // pricing path, so without this a closed panel's last detection would sit
    // here waiting to be joined onto whatever text the NEXT panel produces.
    on.close();
    pricedPressTime.value = null;
    // In hotkey mode this is what stops the timer again: it only ran to notice
    // this moment. In continuous mode shouldWatch() keeps it running.
    syncWatching(false);
  }

  function flashScanAck() {
    showScanAck.value = true;
    if (scanAckTimer !== null) clearTimeout(scanAckTimer);
    scanAckTimer = setTimeout(() => {
      showScanAck.value = false;
      scanAckTimer = null;
    }, SCAN_ACK_MS);
  }

  onUnmounted(() => {
    listener.abort();
    stopWatching();
    if (scanAckTimer !== null) clearTimeout(scanAckTimer);
    if (restartTimer !== null) clearTimeout(restartTimer);
  });

  const listener = Host.onEvent("MAIN->CLIENT::ocr-text", (e) => {
    if (e.target !== "expedition-price") return;
    // A hidden widget (e.g. toggled off in the widget menu) would draw the
    // results nowhere: a hotkey scan, or a panel found by polling, brings it back.
    if (pollSentAt === 0) on.show();
    // Expresses interest right when we're about to need fresh prices, matching how
    // other widgets (e.g. item-search) drive usePoeninja()'s lazy/throttled fetch.
    queuePricesFetch();
    // e.rows is only optional in the shared IPC type for the "heist-gems" target's
    // sake (it never sends one) - main always sends it for "expedition-price".
    const newRows =
      e.rows ?? e.paragraphs.map((text) => ({ text, y: 0, height: 0 }));

    // Whose reply is this - our poll's, or a hotkey press's? Main sends no
    // request id to match on, so an outstanding poll is the only available
    // answer, and it is used for exactly one thing: deciding whether to
    // acknowledge a fruitless MANUAL scan. Getting it wrong costs one 2-second
    // message, never a wrong price.
    //
    // Cleared unconditionally, and before the `skipped` return below: a hotkey
    // reply arriving while a poll is outstanding will clear the guard early, at
    // worst allowing one extra overlapping scan. Latching it would stop polling
    // altogether, so this errs in the direction that self-corrects.
    const fromPoll = pollSentAt !== 0;
    pollSentAt = 0;

    // Kept for the widget's error state and the settings panel. A skipped reply
    // leaves it alone (nextOcrStatus); a real reply replaces it.
    ocrStatus.value = nextOcrStatus(ocrStatus.value, e, Date.now());

    // A failed scan is not evidence the panel closed: leave panelOpen, rawRows and
    // emptyPollCount alone. Polling carries on (pollSentAt is already cleared), so
    // a persistent failure repeats the same message rather than flickering.
    if (e.error) return;

    // Main answered without looking (the game wasn't in the foreground). That is
    // NOT evidence the panel closed, so nothing here may change state - in
    // particular this must not count toward emptyPollCount. Opening the
    // overlay's own settings blurs the game, and treating that as "panel gone"
    // wiped the results the user had opened the settings to look at.
    if (e.skipped) return;

    const signal = panelSignal(newRows);

    // A manual scan is the user asserting "I am looking at the panel right now",
    // which is better evidence than anything in the pixels - so a hotkey press
    // opens on weak evidence too. That deliberately keeps the hotkey path
    // behaving exactly as it always has, even if OCR mangles every quantity
    // prefix on some panel this has never seen. Only the POLL has to be sceptical,
    // because only the poll fires when the user wasn't asking for anything.
    const confirmsPanel =
      signal === "strong" ||
      (signal === "weak" && !fromPoll && !panelOpen.value);

    if (confirmsPanel) {
      on.show();
      emptyPollCount = 0;
      const wasOpen = panelOpen.value;
      panelOpen.value = true;
      rawRows.value = newRows;
      pricedPressTime.value = e.pressTime;
      // Real results supersede the acknowledgement immediately.
      showScanAck.value = false;
      // In hotkey mode the timer isn't running yet - this reply is what starts
      // it, so the display can clear itself once the panel closes. (No-op in
      // continuous mode, where it's already running.)
      if (!wasOpen) syncWatching(false);
      return;
    }

    // No confirmation - either nothing parsed, or only stray text did. Two in a
    // row (not one: a stray bad frame must not clear real results) means the
    // panel has most likely closed.
    //
    // rawRows is deliberately NOT updated here. During the grace period the
    // display holds its last good state instead of flickering, and - the reason
    // this matters in practice - world text that drifts into the capture region
    // as the panel closes never gets rendered as a "?" row on the way out.
    if (panelOpen.value) {
      if (++emptyPollCount >= CLOSE_AFTER_EMPTY_POLLS) closePanel();
      return;
    }

    // Panel already closed and still nothing there. Silence is right for a poll
    // (that's most of a play session), but a hotkey press the user just made
    // deserves an answer.
    if (!fromPoll) {
      // Count of OCR lines, not parsed rows: zero lines and "text but no reward
      // rows" need different advice (R32).
      lastEmptyLineCount.value = newRows.length;
      flashScanAck();
    }
  });

  return {
    panelOpen,
    showScanAck,
    rawRows,
    pricedPressTime,
    lastEmptyLineCount,
  };
}
