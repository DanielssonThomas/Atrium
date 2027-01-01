import type { LocalModel, Setup, Provider } from '../native';

export type ModelChoice = LocalModel & { provider: Provider };

function subscription(name: string): ModelChoice {
  return {
    name,
    provider: 'chatgpt',
    file: null,
    architecture: null,
    context: null,
    size_mib: null,
    alias: null,
    parts: 0,
  };
}

export const key = (model: ModelChoice) => `${model.provider}:${model.file ?? model.name}`;

export function isSaved(model: ModelChoice, setup: Setup) {
  return model.name === setup.selected && model.provider === setup.provider;
}

export function unavailable(model: ModelChoice, setup: Setup) {
  if (model.provider === 'chatgpt') return false;
  if (model.file)
    return setup.local.port ? !setup.local.models.includes(model.name) : !setup.local.installed;
  return setup.online && !setup.models.includes(model.name);
}

export function modelStatus(
  row: ModelChoice,
  setup: Setup,
  connected: boolean,
  running: boolean,
  loaded: string[],
) {
  const resident = loaded.includes(`${row.provider}:${row.name}`);
  if (isSaved(row, setup)) {
    if (!connected) return 'Saved';
    if (running) return 'Running';
    return resident ? 'Connected · Loaded' : 'Connected';
  }
  if (row.provider === 'chatgpt') return '';
  if (resident) return 'Loaded';
  if (!row.file) return setup.models.includes(row.name) ? '' : setup.online ? 'On disk only' : 'Offline';
  if (row.context != null && row.context < setup.min_context) return 'Short context';
  if (setup.local.port && unavailable(row, setup)) return 'Check preset';
  return '';
}

export class ModelPicker {
  query = $state('');
  source = $state('all');
  private choice = $state('');
  toggleCloud() {
    this.source = this.source === 'chatgpt' ? 'all' : 'chatgpt';
    this.query = '';
  }
  choose(model: ModelChoice) {
    this.choice = key(model);
  }
  visible(setup: Setup, cloud: string[] = []) {
    const rows = setup.catalog.map<ModelChoice>((model) => ({
      ...model,
      provider: model.file ? 'hermes' : 'ollama',
    }));
    rows.push(...cloud.map(subscription));
    const term = this.query.trim().toLowerCase();
    return rows.filter(
      (m) =>
        (this.source === 'all' || this.source === m.provider) &&
        [m.name, m.architecture, m.alias].some((value) => value?.toLowerCase().includes(term)),
    );
  }
  selected(rows: ModelChoice[], setup?: Setup) {
    return (
      rows.find((m) => key(m) === this.choice) ??
      rows.find((m) => setup && isSaved(m, setup)) ??
      (!setup?.selected && setup?.provider === 'hermes'
        ? (rows
            .filter(
              (m) =>
                m.file &&
                (setup.local.port
                  ? setup.local.models.includes(m.name)
                  : (m.context ?? 0) >= setup.min_context),
            )
            .sort((a, b) => (a.size_mib ?? Infinity) - (b.size_mib ?? Infinity))[0] ??
          rows.find((m) => m.file))
        : undefined) ??
      rows[0]
    );
  }
}
