# Expedition rune data

Two files, fetched at runtime by `renderer/src/web/expedition-check/rune-value.ts`
rather than bundled into the app. They are very different kinds of thing and
should be treated differently.

## `rune-combinations.json` — game data

poe2db.tw's Runeshape Combinations recipes: all 322, each a reward name plus
the **ordered** list of runes that produces it.

**Source.** Scraped from poe2db.tw by `renderer/scripts/update-rune-combinations.mjs`
since 2026-12-10. Before that, this file was a copy of `ocr/rune-combinations.json` from
RuneshapePriceChecker (github.com/guybnd/RuneshapePriceChecker, MIT), 8 recipes short
(audit R-1); our script reproduces those 314 exactly and adds the 8. Its approach
follows that tool's `scripts/update-rune-combinations.ps1`; no code was copied. Their
licence notice, kept for the earlier copy and the borrowed approach:

> MIT License
>
> Copyright (c) 2020 Alexander Drozdov
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

```json
{ "name": "Adaptive Alloy", "level": 0, "quantity": 1, "tier": "Lv30-74",
  "runes": ["earth", "rebirth", "stone"] }
```

That ordering is what makes identity resolution possible at all: the panel
never names the runes it displays, but reward name + cell position identifies
one exactly. See `rune-identity.ts`.

This is a **fact about the game** and goes stale when GGG changes recipes.

**Refreshing.** After every patch that touches Expedition, run from `renderer/`:

```shell
node scripts/update-rune-combinations.mjs --dry-run   # fetch, check, list changes
node scripts/update-rune-combinations.mjs             # same, then write
```

It lists added (`+`), removed (`-`) and re-tiered (`~`) recipes, and refuses to
write a table that fails the checks in
`specs/expedition-check/rune-combinations-data.test.ts`: at least 322 recipes,
2-10 runes each, only known rune ids, no exact duplicates. A new rune id fails on
purpose; add it to `KNOWN_RUNES` in the script once it's understood. Removed or
changed recipes deserve a look before committing: identity resolution trusts this
file completely. Then run the renderer tests.

RuneshapePriceChecker's and RuneHelper's copies are cross-checks, not second
sources: all of them come from poe2db. Checked 2026-12-10 against RuneHelper's
`resources/combinations.json` (generated 2026-09-24): both have 322 entries and 260
names, the same (quantity, ordered runes) per name, and RuneHelper's `level` equals our
`tier`'s lower bound for all 322. So the table has no scraping error RuneHelper doesn't
share; whether poe2db itself is right is not settled.

## `rune-tiers.json` — the rune tier list

Copied from the poe2mt.com Expedition Runes Tier List
(https://poe2mt.com/app/expedition/runes). Opinion, not game data. One list
of rune ids per tier; the widget shows the tier after each rune's name and
flags S+ and S. A rune in no list shows as unrated.

**When the tier list changes:** move the rune ids between lists, update
`read`, commit and push; the release workflow ships it. poe2mt has no
machine-readable source for this list, so there is no fetch script.
