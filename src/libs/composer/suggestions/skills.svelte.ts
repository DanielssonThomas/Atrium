import { untrack } from 'svelte';
import type { Command } from './commands';

export type ReadSkills = (expected: string) => Promise<string[]>;

function createRequest(load: ReadSkills, expected: string) {
  let names = $state.raw<string[]>([]);
  let status = $state('Loading Hermes skills…');
  async function refresh() {
    try {
      names = await load(expected);
      status = '';
    } catch {
      status = 'Hermes skills unavailable.';
    }
  }
  return {
    refresh,
    get names() {
      return names;
    },
    get status() {
      return status;
    },
  };
}

export function discoverSkills(scope: () => string | undefined, read: () => ReadSkills | undefined) {
  // A new slash draft or session owns its own results, even if an earlier read finishes later.
  const request = $derived.by(() => {
    const expected = scope();
    const load = untrack(read);
    if (!expected || !load) return;
    return createRequest(load, expected);
  });
  $effect(() => {
    const current = request;
    if (current) void untrack(current.refresh);
  });
  return {
    get status() {
      return request?.status;
    },
    choices(commands: Command[]): Command[] {
      const reserved = new Set(
        commands.flatMap(({ name, aliases }) => [name, ...aliases]).map((name) => name.toLowerCase()),
      );
      return [...new Set(request?.names)]
        .filter((name) => /^[^/\s]+$/.test(name) && !reserved.has(name.toLowerCase()))
        .map((name) => ({ name, description: 'Hermes skill · local model only', aliases: [], skill: true }));
    },
  };
}
