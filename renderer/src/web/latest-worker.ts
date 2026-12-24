import { onScopeDispose, shallowRef } from "vue";

/**
 * Slow computations in a worker, so the overlay never freezes. One at a time: a
 * new request or `clear` drops the one in progress and the last answer.
 */
export function useLatestWorker<Request, Result>(create: () => Worker) {
  const result = shallowRef<Result | null>(null);
  const computing = shallowRef(false);
  const error = shallowRef("");
  let current: Worker | null = null;

  function stop() {
    current?.terminate();
    current = null;
    computing.value = false;
  }
  function clear() {
    stop();
    result.value = null;
    error.value = "";
  }
  function compute(request: Request) {
    clear();
    const worker = create();
    worker.onmessage = ({ data }: MessageEvent<Result>) => {
      if (worker !== current) return;
      result.value = data;
      stop();
    };
    worker.onerror = (e) => {
      if (worker !== current) return;
      error.value = e.message;
      stop();
    };
    worker.postMessage(request);
    current = worker;
    computing.value = true;
  }
  onScopeDispose(stop);
  return { result, computing, error, compute, clear };
}
