# craft-data

Builds `renderer/public/data/craft/craft.json` for the Craft widget:

```bash
node tools/craft-data/build.mjs
```

It downloads Affixsmith's `craft-data.json` at a pinned commit, checks its
SHA-256 and keeps what the widget uses. To update after a game patch: review the
new upstream commit, change `COMMIT` and `SHA256`, run the script, then the tests
in `renderer/specs/web/craft-check`. License of the result:
`renderer/public/data/craft/NOTICE.md`.

`effects.json`, next to it, is what each currency and omen does, read from the
game's own tables:

```bash
(cd tools/conquerors-data && npm ci)
node tools/craft-data/effects.mjs --steam "/path/to/steamapps/common/Path of Exile 2"
```
