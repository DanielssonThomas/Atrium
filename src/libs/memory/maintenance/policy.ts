export interface Schedule {
  scope: string;
  enabled: boolean;
  consent: boolean;
  model: string;
  effort: 'low' | 'medium';
  hourUTC: number;
  frequency: 'daily' | 'weekly';
  ceiling: number;
  edits: boolean;
}

export type Binding = { scope: string; approved: boolean };
export type LocalRoute = { local: boolean; model: string };

export function blocked(store: Binding, schedule?: Schedule, route?: LocalRoute) {
  if (store.approved !== true) return 'No enhanced store has qualified for scheduled review.';
  if (!schedule || schedule.enabled !== true) return 'Schedule disabled.';
  if (!store.scope.trim() || schedule.scope !== store.scope) return 'Different memory scope.';
  if (schedule.consent !== true) return 'Owner consent required.';
  if (route?.local !== true || !schedule.model.trim() || schedule.model !== route.model)
    return 'Verified local model required.';
  if (!Number.isSafeInteger(schedule.ceiling) || schedule.ceiling <= 0 || schedule.ceiling > 8192)
    return 'Token ceiling unavailable or outside 1–8,192.';
  if (
    !['low', 'medium'].includes(schedule.effort) ||
    !['daily', 'weekly'].includes(schedule.frequency) ||
    !Number.isInteger(schedule.hourUTC) ||
    schedule.hourUTC < 0 ||
    schedule.hourUTC > 23
  )
    return 'Invalid effort or schedule.';
  return null;
}

// A native home has no qualified versioned store. Never infer approval from a profile setting.
export const nativeReview = blocked({ scope: 'native', approved: false });
