export const sections = [
  ['Connection', 'Models & services'],
  ['Connectors', 'Connectors'],
  ['Voice', 'Voice & wake'],
  ['Appearance', 'Appearance'],
  ['Profiles', 'Profiles'],
  ['Context', 'Context'],
  ['Data', 'Data'],
] as const;

export type Section = (typeof sections)[number][0];
