import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { useHotkeyBusy } from "@/web/overlay/hotkey-busy";

type Busy = { id: number; widget: string; busy: boolean };
const main = vi.hoisted(() => ({ send: null! as (e: Busy) => void }));
vi.mock("@/web/background/IPC", () => ({
  MainProcess: {
    onEvent: (_name: string, cb: (e: Busy) => void) => {
      main.send = cb;
    },
  },
}));

describe("the sign of a hotkey being answered", () => {
  let shown: ReturnType<typeof useHotkeyBusy>;
  const start = (id: number, widget: string) =>
    main.send({ id, widget, busy: true });
  const end = (id: number) => main.send({ id, widget: "", busy: false });

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    shown = (await import("@/web/overlay/hotkey-busy")).useHotkeyBusy();
  });
  afterEach(() => vi.useRealTimers());

  it("appears shortly after the press, until the answer", () => {
    start(1, "army-check");
    vi.advanceTimersByTime(200);
    expect(shown.value).toBe("army-check");
    end(1);
    expect(shown.value).toBeNull();
  });

  it("does not flash for a quick answer", () => {
    start(1, "farm-guide");
    vi.advanceTimersByTime(100);
    end(1);
    vi.advanceTimersByTime(1000);
    expect(shown.value).toBeNull();
  });

  it("stays while a second press is not answered", () => {
    start(1, "army-check");
    start(2, "stash-value");
    vi.advanceTimersByTime(200);
    expect(shown.value).toBe("stash-value");
    end(2);
    expect(shown.value).toBe("army-check");
    end(1);
    expect(shown.value).toBeNull();
  });

  it("does not stay forever when the end is never announced", () => {
    start(1, "army-check");
    vi.advanceTimersByTime(60_000);
    expect(shown.value).toBeNull();
  });
});
