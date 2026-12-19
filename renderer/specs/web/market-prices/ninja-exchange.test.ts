import { describe, expect, it } from "vitest";
import { exchangeOverviewUrl, exchangeToFlat } from "@/web/background/ninja-exchange";

describe("poe.ninja exchange categories", () => {
  it("builds the proxied overview url", () => {
    expect(exchangeOverviewUrl("Conquerors of Wraeclast", "Forgemarks")).toBe(
      "poe.ninja/poe2/api/economy/exchange/current/overview?league=Conquerors%20of%20Wraeclast&type=Forgemarks",
    );
  });

  it("joins lines to items and keeps only poe.ninja pictures", () => {
    const flat = exchangeToFlat({
      lines: [
        { id: "bloodvial-of-eldra", primaryValue: 0.2974, volumePrimaryValue: 722.4, sparkline: { totalChange: 132.6, data: [1, 2] } },
        { id: "unknown", primaryValue: 1 },
        { id: "auric-gold", primaryValue: 0.05 },
      ],
      items: [
        { id: "bloodvial-of-eldra", name: "Bloodvial of Eldra", detailsId: "bloodvial-of-eldra", image: "https://assets.poe.ninja/poe2/items/x.webp" },
        { id: "auric-gold", name: "Auric Gold", detailsId: "auric-gold", image: "https://evil.example/x.webp" },
      ],
    });
    expect(flat).toEqual([
      {
        name: "Bloodvial of Eldra",
        primaryValue: 0.2974,
        detailsId: "bloodvial-of-eldra",
        volumePrimaryValue: 722.4,
        sparkline: { totalChange: 132.6, data: [1, 2] },
        icon: "https://assets.poe.ninja/poe2/items/x.webp",
      },
      { name: "Auric Gold", primaryValue: 0.05, detailsId: "auric-gold", volumePrimaryValue: undefined, sparkline: undefined, icon: undefined },
    ]);
  });

  it("tolerates an empty or odd answer", () => {
    expect(exchangeToFlat({})).toEqual([]);
    expect(exchangeToFlat({ lines: [{ id: "a" }], items: [{ id: "a", name: "A", detailsId: "a" }] })).toEqual([]);
  });
});
