# Craft engine

Which mods an item can take, with what odds, and what each currency does.

Adapted from [Affixsmith](https://github.com/ThirstyFishX/affixsmith) at commit
`cc21f0de8b9f038ed33e6d4b2fa2f1829bb57808` (MIT, see `LICENSE`). `engine.ts` and
`route.ts` stay close to the original; the other files were rewritten around the
same rules. No network, file or DOM access.

What differs from the original:

- Forgemarks and Bloodmarks can be tried. The player picks the replaced mod and
  the new one stays on its side (prefix or suffix); plain Forgemarks stop at item
  level 64.
- The planner uses Forgemarks and Bloodmarks. What a Bloodmark becomes is counted
  as permanent, like a Forgemark. When several Forgemarks go on together and don't
  finish the item, it counts as lost, so those costs can be a little too high.
- The planner sockets the runes the targets need: "Can roll … modifiers" from the
  start, one more suffix once the others are full. It doesn't count the sockets.
- Gear and jewels only: no waystones, tablets, relics, flasks or charms.
- Blocked actions return a translation key instead of a sentence.

Not known from the game, so treated as equally likely: the choices at the Well of
Souls, Bloodforged mods, Vaal Orb results. The game files only say which mods are
possible; the weights are poe2db's estimates.
