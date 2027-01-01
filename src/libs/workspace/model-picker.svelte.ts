import type { LocalModel, Setup } from '../native';

const key = (model: LocalModel) => model.file ?? model.name;

export class ModelPicker {
  query = $state('');
  source = $state('all');
  private choice = $state('');
  choose(model: LocalModel) {
    this.choice = key(model);
  }
  visible(setup: Setup) {
    const term = this.query.trim().toLowerCase();
    return setup.catalog.filter(
      (m) =>
        (this.source === 'all' || (this.source === 'files') === !!m.file) &&
        [m.name, m.architecture, m.alias].some((value) => value?.toLowerCase().includes(term)),
    );
  }
  selected(rows: LocalModel[], setup?: Setup) {
    return (
      rows.find((m) => key(m) === this.choice) ??
      rows.find((m) => m.name === setup?.selected && !!m.file === (setup.provider === 'hermes')) ??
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
