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
