import type { Page } from '@playwright/test';

// Local Event Timing evidence, not field INP or physical mobile certification.
type LocalTiming = { supported: boolean; interactionCount: number; longestMs: number | null };
type TimingWindow = Window & { __sqLocalTiming?: () => LocalTiming };

export async function installLocalInteractionTiming(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const durations = new Map<number, number>();
    const supported = typeof PerformanceObserver !== 'undefined'
      && PerformanceObserver.supportedEntryTypes.includes('event')
      && PerformanceObserver.supportedEntryTypes.includes('first-input');
    const collect = (entries: PerformanceEntry[]) => {
      for (const entry of entries) {
        const id = (entry as PerformanceEntry & { interactionId?: number }).interactionId;
        if (id === undefined || !Number.isSafeInteger(id) || id <= 0
          || !Number.isFinite(entry.duration) || entry.duration < 0) continue;
        durations.set(id, Math.max(durations.get(id) ?? 0, entry.duration));
      }
    };
    let observer: PerformanceObserver | undefined;
    if (supported) {
      observer = new PerformanceObserver(list => collect(list.getEntries()));
      observer.observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
      observer.observe({ type: 'first-input', buffered: true });
    }
    (window as TimingWindow).__sqLocalTiming = () => {
      if (observer) collect(observer.takeRecords());
      return { supported, interactionCount: durations.size,
        longestMs: durations.size ? Math.max(...durations.values()) : null };
    };
  });
}

export async function readLocalInteractionTiming(page: Page): Promise<LocalTiming> {
  await page.waitForFunction(() => {
    const value = (window as TimingWindow).__sqLocalTiming?.();
    return value && (!value.supported || value.interactionCount > 0);
  }, undefined, { timeout: 5000 });
  return page.evaluate(() => (window as TimingWindow).__sqLocalTiming!());
}
