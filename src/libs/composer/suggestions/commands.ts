export type Command = { name: string; description: string; aliases: string[]; skill?: true };
export function commandMatches(draft: string, commands: Command[]): Command[] {
  const match = /^\/([^\s]*)$/.exec(draft);
  if (!match) return [];
  const query = match[1].toLowerCase();
  return commands.filter((command) =>
    [command.name, ...command.aliases].some((name) => name.toLowerCase().startsWith(query)),
  );
}
export function parseCommand(
  draft: string,
  commands: Command[],
): { command?: Command; args: string } | undefined {
  const match = /^\/([^\s]*)(?:\s([\s\S]*))?$/.exec(draft);
  if (!match) return undefined;
  return {
    command: commands.find((command) =>
      command.skill
        ? command.name === match[1]
        : [command.name, ...command.aliases].some((name) => name.toLowerCase() === match[1].toLowerCase()),
    ),
    args: match[2] ?? '',
  };
}
