export type Panel =
  | 'Settings'
  | 'Connection'
  | 'Activity'
  | 'History'
  | 'Statistics'
  | 'Appearance'
  | 'Memory'
  | 'Voice'
  | 'Profiles'
  | 'Context'
  | null;

const routes: Record<string, NonNullable<Panel>> = {
  activity: 'Activity',
  clear: 'Context',
  history: 'History',
  memory: 'Memory',
  voice: 'Voice',
  profiles: 'Profiles',
  settings: 'Settings',
  setup: 'Connection',
  stats: 'Statistics',
  appearance: 'Appearance',
};
export const commands = Object.entries(routes).map(([name, panel]) => ({
  name,
  description: name === 'clear' ? 'Review fresh conversation' : 'Open ' + panel,
  aliases: name === 'clear' ? ['context', 'new'] : name === 'stats' ? ['usage'] : [],
}));
export function navigate(name: string, args: string, open: (target: Panel) => void) {
  if (args.trim() || !Object.hasOwn(routes, name)) return false;
  open(routes[name]);
  return true;
}

export function fullPage(panel: Panel) {
  return panel === 'Activity' || panel === 'Memory' || panel === 'Statistics' || panel === 'Connection' || panel === 'Settings'
    ? panel
    : null;
}
