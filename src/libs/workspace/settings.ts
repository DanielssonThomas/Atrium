export const sections = [
  ['Connection', 'Models & services'],
  ['Voice', 'Voice & wake'],
  ['Appearance', 'Appearance'],
  ['Profiles', 'Profiles'],
  ['Context', 'Context'],
  ['Data', 'Data'],
  ['Governance', 'Governance'],
] as const;

export type Section = (typeof sections)[number][0];
