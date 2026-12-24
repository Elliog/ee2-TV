import { suggestArmy, type ArmyRequest } from "./recommend";

/** Off the main thread: a large pool takes up to a second. */
self.onmessage = ({ data }: MessageEvent<ArmyRequest>) => {
  self.postMessage(suggestArmy(data));
};
