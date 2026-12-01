"use client";

import { useSyncExternalStore } from "react";

const cooldownKey = "careerpilot:comparison-retry-at";
let retryAt = 0;

function comparisonRetryAt() {
  let storedDeadline = 0;
  try {
    storedDeadline = Number(window.localStorage.getItem(cooldownKey));
  } catch {
    // The in-memory deadline also works when browser storage is unavailable.
  }
  return Math.max(retryAt, Number.isFinite(storedDeadline) ? storedDeadline : 0);
}

export function comparisonRetrySeconds() {
  return Math.max(0, Math.ceil((comparisonRetryAt() - Date.now()) / 1000));
}

export function pauseComparisonRetry(seconds: number) {
  retryAt = Math.max(Date.now() + seconds * 1000, comparisonRetryAt());
  try {
    window.localStorage.setItem(cooldownKey, String(retryAt));
  } catch {
    // Keep the in-memory deadline for the current page.
  }
  window.dispatchEvent(new Event(cooldownKey));
}

function subscribe(onChange: () => void) {
  let timer: number | undefined;
  function tick() {
    window.clearTimeout(timer);
    onChange();
    if (comparisonRetrySeconds()) timer = window.setTimeout(tick, 300);
  }
  function onStorage(event: StorageEvent) {
    if (event.key === cooldownKey || event.key === null) tick();
  }
  window.addEventListener(cooldownKey, tick);
  window.addEventListener("storage", onStorage);
  tick();
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener(cooldownKey, tick);
    window.removeEventListener("storage", onStorage);
  };
}

export function useComparisonRetrySeconds() {
  return useSyncExternalStore(subscribe, comparisonRetrySeconds, () => 0);
}
