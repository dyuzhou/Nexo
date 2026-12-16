import { useCallback, type MouseEventHandler } from "react";
import { safeStartDragging } from "../lib/tauriPlugins";

/**
 * Returns a mousedown handler that initiates window dragging via Tauri API.
 */
export function useDragWindow(): MouseEventHandler {
  return useCallback((e) => {
    if (e.buttons === 1 && e.detail === 1) {
      safeStartDragging();
    }
  }, []);
}
