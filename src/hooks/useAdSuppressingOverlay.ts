import { useEffect } from 'react';
import { setAdSuppressingOverlay } from '../services/adPlacement';

/**
 * Registers a local popover, drawer, or sub-modal with the global ad-placement
 * guard so active ads and timed ad units stay hidden while the overlay is open.
 */
export function useAdSuppressingOverlay(key: string, isActive: boolean): void {
  useEffect(() => {
    setAdSuppressingOverlay(key, isActive);
    return () => {
      setAdSuppressingOverlay(key, false);
    };
  }, [key, isActive]);
}
