import { listen as tauriListen, type UnlistenFn, type EventCallback } from "@tauri-apps/api/event";
import { getVersion as tauriGetVersion } from "@tauri-apps/api/app";
import { getCurrentWindow as tauriGetCurrentWindow } from "@tauri-apps/api/window";
import { openUrl as tauriOpenUrl } from "@tauri-apps/plugin-opener";
import { writeText as tauriWriteText } from "@tauri-apps/plugin-clipboard-manager";
import { open as tauriDialogOpen, confirm as tauriDialogConfirm, type OpenDialogOptions, type ConfirmDialogOptions } from "@tauri-apps/plugin-dialog";
import { check as tauriCheckUpdater, type CheckOptions } from "@tauri-apps/plugin-updater";

export function isVitestEnv(): boolean {
  try {
    const meta = import.meta as unknown as {
      env?: { VITEST?: unknown; MODE?: string };
      vitest?: unknown;
    };
    if (meta.vitest || meta.env?.VITEST || meta.env?.MODE === "test") {
      return true;
    }
  } catch {
    // Ignore
  }
  try {
    const proc = (
      globalThis as { process?: { env?: Record<string, string | undefined> } }
    ).process;
    if (proc?.env?.VITEST || proc?.env?.NODE_ENV === "test") {
      return true;
    }
  } catch {
    // Ignore
  }
  return false;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function shouldUseNativeTauri(): boolean {
  return isTauriRuntime() || isVitestEnv();
}

const webEventBus = new EventTarget();

export function emitWebEvent<T = unknown>(event: string, payload?: T): void {
  webEventBus.dispatchEvent(new CustomEvent(event, { detail: payload }));
}

export async function safeListen<T = unknown>(
  event: string,
  handler: EventCallback<T>,
): Promise<UnlistenFn> {
  if (shouldUseNativeTauri()) {
    return tauriListen<T>(event, handler);
  }
  const listener = (e: Event) => {
    const custom = e as CustomEvent<T>;
    handler({
      event,
      id: 0,
      payload: custom.detail,
    });
  };
  webEventBus.addEventListener(event, listener);
  return () => {
    webEventBus.removeEventListener(event, listener);
  };
}

export async function safeGetVersion(): Promise<string> {
  if (shouldUseNativeTauri()) {
    return tauriGetVersion();
  }
  return "1.45.0";
}

export function safeStartDragging(): void {
  if (shouldUseNativeTauri()) {
    try {
      tauriGetCurrentWindow().startDragging();
    } catch {
      // Ignore outside Tauri window
    }
  }
}

export async function safeOpenUrl(url: string): Promise<void> {
  if (shouldUseNativeTauri()) {
    return tauriOpenUrl(url);
  }
  if (typeof document !== "undefined") {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }
}

export async function safeClipboardWriteText(text: string): Promise<void> {
  if (shouldUseNativeTauri()) {
    return tauriWriteText(text);
  }
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  }
}

export async function safeDialogOpen(options?: OpenDialogOptions): Promise<string | string[] | null> {
  if (shouldUseNativeTauri()) {
    return tauriDialogOpen(options);
  }
  return null;
}

export async function safeDialogConfirm(message: string, options?: string | ConfirmDialogOptions): Promise<boolean> {
  if (shouldUseNativeTauri()) {
    return tauriDialogConfirm(message, options);
  }
  if (typeof window !== "undefined" && typeof window.confirm === "function") {
    return window.confirm(message);
  }
  return true;
}

export async function safeCheckUpdater(options?: CheckOptions) {
  if (shouldUseNativeTauri()) {
    return tauriCheckUpdater(options);
  }
  return null;
}
