import type { StashArea } from "@ipc/stash-area";
import type { AreaItems } from "@/web/stash-value/area";
import type { Minimums } from "@/web/farm-guide/profiles";
import type { AtlasChoices } from "@/web/farm-guide/atlas";
export interface Widget {
  wmId: number;
  wmType: string;
  wmTitle: string;
  wmWants: "show" | "hide";
  wmZorder: number | "exclusive" | null;
  wmFlags: Array<WellKnownFlag | string>;
}

export interface WidgetSpec {
  type: string;
  instances: "single" | "multi";
  trNameKey?: string;
  initInstance?: () => Widget;
  defaultInstances?: () => Widget[];
}

export type WellKnownFlag =
  | "uninitialized"
  | "menu::skip"
  | "has-browser"
  | "invisible-on-blur"
  | "hide-on-blur"
  | "hide-on-focus"
  | "ignore-ui-visibility";

export interface Anchor {
  pos: string;
  x: number;
  y: number;
}

export interface WidgetMenu extends Widget {
  anchor: Anchor;
  alwaysShow: boolean;
}

export interface PriceCheckWidget extends Widget {
  hotkey: string | null;
  hotkeyHold: string;
  hotkeyLocked: string | null;
  showSeller: false | "account" | "ign";
  searchStatRange: number;
  showRateLimitState: boolean;
  apiLatencySeconds: number;
  collapseListings: "api" | "app";
  smartInitialSearch: boolean;
  lockedInitialSearch: boolean;
  activateStockFilter: boolean;
  showCursor: boolean;
  requestPricePrediction: boolean;
  builtinBrowser: boolean;
  defaultAllSelected: boolean;
  itemHoverTooltip: "off" | "keybind" | "always";
  alwaysShowTier: boolean;
  coreCurrency: "exalted" | "chaos";
  currencyVolume: "none" | "value" | "item" | "both";
  defaultCurrency: string | null;
  listingType: "online" | "any" | "available" | "securable" | "onlineleague";
  initialDelay: number;
  savedAugments: {
    [key: string]: Array<string | null>;
  };
  showItemCheck: boolean;
  bulkApi: boolean;
  // TODO: remove in 2 leagues (after 1.0)
  bulkApiHintShow: number;
}

/** Stash data from versions that kept it in the config (now in stash-history.json). */
export interface LegacyStashValueData {
  tabs?: Record<
    string,
    {
      slots: Record<string, { name: string | null; count: number }>;
      readAt: number;
    }
  >;
  slotNames?: Record<string, Record<string, string>>;
  history?: Record<
    string,
    Array<{
      at: number;
      slots: Record<string, { name: string | null; count: number }>;
    }>
  >;
  /** replaced by `sessionIdleMinutes` */
  minSnapshotMinutes?: number;
}

export interface StashValueWidget extends Widget, LegacyStashValueData {
  anchor: Anchor;
  readKey: string | null;
  /** reads the marked area of a normal tab; null: not used */
  areaKey: string | null;
  area: StashArea;
  areaItems: AreaItems;
  /** layout name -> how many snapshots to keep (default 20) */
  historyLimit: Record<string, number>;
  /** a session ends once no tab has been read for this many minutes (default 10) */
  sessionIdleMinutes: number;
}

export interface StopwatchWidget extends Widget {
  anchor: Anchor;
  toggleKey: string | null;
  resetKey: string | null;
}

export interface DelveGridWidget extends Widget {
  toggleKey: string | null;
}

export interface ExpeditionCaptureRegion {
  /** all fields are fractions (0..1) of the game window, not pixels - see cropImageFraction */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExpeditionWidget extends Widget {
  anchor: Anchor;
  mode: "hotkey" | "continuous";
  hotkey: string | null;
  region: ExpeditionCaptureRegion | null;
  /**
   * How often the capture region is re-scanned, in milliseconds. Drives two
   * different things depending on `continuousScan`: how quickly the panel is
   * noticed opening (continuous), or how quickly results clear once you close
   * it (hotkey). The widget clamps this to a sane range at use time.
   */
  pollIntervalMs: number;
  /**
   * Watch for the Runeshape Combinations panel continuously instead of waiting
   * for the scan hotkey, so the widget shows itself when the panel opens and
   * hides when it closes.
   *
   * OFF by default, and experimental: PoE2 exposes no way to ask whether the
   * panel is open, so this works by re-scanning the capture region on a timer
   * forever - one screenshot plus one OCR subprocess per tick, for the whole
   * session. That is a real recurring cost, and nobody should pay it without
   * choosing to. With this off, scanning happens only on a hotkey press (and
   * briefly afterwards, to notice the panel closing), exactly as before.
   */
  continuousScan: boolean;
  /** shows the unprocessed OCR text lines alongside the parsed rows, for diagnosing
   * new/changed panels or matching issues without instrumenting code */
  showRawOcr: boolean;
  /** colors each resolved price by its rank among the currently-visible rows
   * (highest = green, lowest = red, anything between = yellow) - unresolved ("?")
   * rows are never colored by this, regardless of setting */
  colorCodeValues: boolean;
  /** whether each row names its reward after the price: "hidden" (default) shows
   * the price alone, "short" truncates the name in a compact width, "full" grows
   * the widget to show it whole. Names are only for spotting a misread, so they
   * stay off unless troubleshooting. Replaces the old uncapNameWidth (see
   * expedition-check/reward-names.ts). */
  rewardNames: "hidden" | "short" | "full";
  /** Master switch for the succession-rune layer: which reward row carries the
   * more valuable long-term modifier, not just the higher-priced item. OFF by
   * default, and gated at the request itself - with this off, no detection work
   * runs at all and the reward pricing behaves exactly as it did before this
   * feature existed. See EXPEDITION_RUNE_TRACKING.md. */
  trackRunes: boolean;
}

export interface ImageStripWidget extends Widget {
  anchor: Anchor;
  images: Array<{
    id: number;
    url: string;
  }>;
}

export interface MarketPricesWidget extends Widget {
  anchor: Anchor;
  /** poe.ninja overview type, "*" for every category, "fav" for favorites */
  category: string;
  search: string;
  /** Toggles the overlay with this widget shown. */
  hotkey: string | null;
  /** Names of starred entries (display name, variant included). */
  favorites: string[];
}

export interface ArmyCheckWidget extends Widget {
  anchor: Anchor;
  /** Reads the Conquerors battle window under the cursor, or the reserve panel. */
  hotkey: string | null;
  /** Size of the suggested army, in multiples of the enemy power. */
  margin: number;
  /** Troop id -> count, read from the reserve panel; empty = no limit. */
  reserve: Record<string, number>;
  /** Portraits labelled by the user or learned from campaign battles. */
  portraits: Array<{ troop: string; feature: number[] }>;
}

export interface CraftCheckWidget extends Widget {
  anchor: Anchor;
  /** Opens the widget on the item under the cursor. */
  hotkey: string | null;
}

export interface FarmGuideWidget extends Widget {
  anchor: Anchor;
  /** Opens the widget and grades the waystone or tablet under the cursor. */
  hotkey: string | null;
  profile: string;
  /** The user's own waystone minimums and notes, by profile. */
  minimums: Record<string, Minimums>;
  notes: Record<string, string>;
  /** The user's own options of atlas passives, by profile. */
  atlas: Record<string, AtlasChoices>;
}

export interface NotepadWidget extends Widget {
  anchor: Anchor;
  notepadBody: string;
  notepadSize: 0 | 1 | 2;
}
