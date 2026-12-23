import { Worker } from "worker_threads";
import * as Comlink from "comlink";
import nodeEndpoint from "comlink/dist/umd/node-adapter";
import type { WorkerAPI } from "./link-worker";
import type { FractionRect, ImageData } from "./utils";
import type { StashArea } from "../../../ipc/stash-area";
import * as WindowsOcr from "./WindowsOcr";
import { app } from "electron";
import path from "path";
import { resolveOpenCvDir } from "./asset-paths";

export class OcrWorker {
  private cvDir = resolveOpenCvDir({
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    mainDir: __dirname,
  });

  private api: Comlink.Remote<WorkerAPI>;

  private constructor() {
    const worker = new Worker(path.join(__dirname, "vision.js"));
    this.api = Comlink.wrap<WorkerAPI>(nodeEndpoint(worker));
  }

  static async create() {
    const worker = new OcrWorker();
    try {
      await worker.api.init(worker.cvDir);
    } catch {}
    return worker;
  }

  // Not routed through the worker/Comlink - see the
  // comment in link-worker.ts for why: this doesn't touch the WASM engine that
  // worker exists to isolate, so there's nothing to gain from the round-trip.
  async ocrExpeditionPanel(image: ImageData, rect: FractionRect) {
    return await WindowsOcr.ocrExpeditionPanel(image, rect);
  }

  async ocrWords(image: ImageData) {
    return await WindowsOcr.ocrWords(image);
  }

  // The rune layer DOES go through the worker - it needs that OpenCV build.
  //
  // Note it does NOT transfer the image buffer (no Comlink.transfer): the same screenshot is handed to ocrExpeditionPanel on the
  // main thread at the same moment, and transferring would detach the buffer
  // out from under it. Copying a frame is the cheaper mistake to make here.
  async detectExpeditionRunes(image: ImageData, rect: FractionRect) {
    return await this.api.detectExpeditionRunes(image, rect);
  }

  // The screenshot is used for nothing else, so its buffer can be handed over.
  async readStashTab(image: ImageData, area?: StashArea) {
    return await this.api.readStashTab(
      Comlink.transfer(image, [image.data.buffer as ArrayBuffer]),
      area,
    );
  }
}
