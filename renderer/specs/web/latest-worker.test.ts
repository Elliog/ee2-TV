import { effectScope, type EffectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useLatestWorker } from "@/web/latest-worker";

class FakeWorker {
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  received: string[] = [];
  terminated = false;
  postMessage(request: string) {
    this.received.push(request);
  }

  terminate() {
    this.terminated = true;
  }
}

describe("useLatestWorker", () => {
  let scope: EffectScope;
  let workers: FakeWorker[];
  let job: ReturnType<typeof useLatestWorker<string, string>>;

  beforeEach(() => {
    workers = [];
    scope = effectScope();
    job = scope.run(() =>
      useLatestWorker<string, string>(() => {
        const w = new FakeWorker();
        workers.push(w);
        return w as unknown as Worker;
      }),
    )!;
  });
  afterEach(() => scope.stop());

  it("gives the worker's answer, then frees the worker", () => {
    job.compute("a");
    expect(workers[0].received).toEqual(["a"]);
    expect(job.computing.value).toBe(true);
    expect(job.result.value).toBeNull();
    workers[0].onmessage!({ data: "A" });
    expect(job.result.value).toBe("A");
    expect(job.computing.value).toBe(false);
    expect(workers[0].terminated).toBe(true);
  });

  it("a new request hides the last answer and drops the one in progress", () => {
    job.compute("a");
    workers[0].onmessage!({ data: "A" });
    job.compute("b");
    expect(job.result.value).toBeNull();
    job.compute("c");
    expect(workers[1].terminated).toBe(true);
    // already on its way when the worker was stopped
    workers[1].onmessage!({ data: "B" });
    expect(job.result.value).toBeNull();
    expect(job.computing.value).toBe(true);
    workers[2].onmessage!({ data: "C" });
    expect(job.result.value).toBe("C");
  });

  it("reports a failure, until the next request", () => {
    job.compute("a");
    workers[0].onerror!({ message: "boom" });
    expect(job.error.value).toBe("boom");
    expect(job.computing.value).toBe(false);
    job.compute("b");
    expect(job.error.value).toBe("");
  });

  it("stops with the component that uses it", () => {
    job.compute("a");
    scope.stop();
    expect(workers[0].terminated).toBe(true);
  });
});
