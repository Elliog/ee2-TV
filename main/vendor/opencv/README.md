# Vendored OpenCV.js

Official `opencv.js` build (WASM inlined), used by Expedition rune detection
(`main/src/vision/expedition-runes/`). Loaded lazily on the first detection.

| | |
|---|---|
| Version | OpenCV 4.12.0 |
| Source | https://github.com/opencv/opencv/releases/download/4.12.0/opencv-4.12.0-docs.zip, entry `4.12.0/opencv.js` |
| docs zip SHA-256 | `48438cc274737a58ef7c2505d297c5e437245cfde4f6ecb9500079dd61a23563` (matches GitHub's published digest) |
| `opencv.js` SHA-256 | `c7d6967284acc7eb50897eeb4186690444396bbe834aeb7caf7a565285976829` (10,872,775 bytes) |
| Licence | Apache-2.0, `LICENSE` here (from tag 4.12.0) |

Packaged builds ship it as an `extraResource` (`resources/opencv/`), see
`main/src/vision/opencv-path.ts`.
