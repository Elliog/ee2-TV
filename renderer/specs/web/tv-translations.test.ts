import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { TV_WIDGETS } from "@/web/tv-widgets";

const strings = (lang: string) =>
  JSON.parse(
    readFileSync(
      resolve(__dirname, `../../public/data/${lang}/app_i18n.json`),
      "utf8",
    ),
  );
const keys = (value: unknown, prefix = ""): string[] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([k, v]) => keys(v, `${prefix}.${k}`))
    : [prefix];

describe("the French texts of the TV widgets", () => {
  const en = strings("en");
  const fr = strings("fr");
  it.each(TV_WIDGETS.map((type) => type.replaceAll("-", "_")))(
    "%s: every English one is translated",
    (ns) => {
      expect(keys(en[ns]).length).toBeGreaterThan(1);
      const translated = new Set(keys(fr[ns]));
      expect(keys(en[ns]).filter((k) => !translated.has(k))).toEqual([]);
    },
  );

  it("are not English sentences left as they were", () => {
    const text = (root: unknown, path: string) =>
      path
        .slice(1)
        .split(".")
        .reduce((o, k) => (o as Record<string, unknown>)[k], root) as string;
    const same = TV_WIDGETS.map((type) => type.replaceAll("-", "_")).flatMap(
      (ns) =>
        keys(en[ns])
          .filter((k) => text(en[ns], k) === text(fr[ns], k))
          .filter((k) => text(en[ns], k).split(" ").length > 3)
          .map((k) => ns + k),
    );
    expect(same).toEqual([]);
  });
});
