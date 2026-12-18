import { useSyncExternalStore } from 'react';
import { getTrackingSample, subscribeTracking } from '../services/trackingFeed';

/**
 * Subscribe a component to the latest tracking sample.
 * Use this only in small panels that show live tracking values.
 */
export function useTrackingSnapshot() {
  return useSyncExternalStore(subscribeTracking, getTrackingSample, () => null);
}
