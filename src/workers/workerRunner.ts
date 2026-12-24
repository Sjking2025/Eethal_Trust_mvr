const MIN_POLL_INTERVAL_MS = 250;

export interface PollingWorkerOptions {
  readonly name: string;
  readonly intervalMs: number;
  readonly onTick: (signal: AbortSignal) => Promise<void>;
  readonly onError?: (error: unknown) => void;
}

export interface PollingWorkerHandle {
  readonly stop: () => Promise<void>;
}

async function runSingleTick(options: PollingWorkerOptions, signal: AbortSignal): Promise<void> {
  try {
    await options.onTick(signal);
  } catch (error) {
    if (options.onError) {
      options.onError(error);
    } else {
      console.error(`[worker:${options.name}] Tick failed:`, error);
    }
  }
}

/**
 * Starts a bounded non-overlapping background polling loop that supports clean
 * shutdown (clearing scheduled timers and awaiting any active batch before exit).
 *
 * @param options - Worker name, interval, tick handler, and error logger
 * @returns Handle with async `stop()` method for graceful SIGTERM shutdown
 * @nist sc-5 "Resource exhaustion & graceful shutdown protection"
 */
export function startPollingWorker(options: PollingWorkerOptions): PollingWorkerHandle {
  const intervalMs = Math.max(MIN_POLL_INTERVAL_MS, options.intervalMs);
  const controller = new AbortController();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | null = null;

  const scheduleNext = (): void => {
    if (stopped || controller.signal.aborted) return;
    timer = setTimeout(() => void executeTick(), intervalMs);
    timer.unref?.();
  };

  const executeTick = async (): Promise<void> => {
    if (stopped || controller.signal.aborted || inFlight !== null) return;
    inFlight = runSingleTick(options, controller.signal).finally(() => {
      inFlight = null;
      scheduleNext();
    });
    await inFlight;
  };

  void executeTick();
  return {
    stop: async () => {
      stopped = true;
      controller.abort();
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      if (inFlight !== null) await inFlight;
    },
  };
}
