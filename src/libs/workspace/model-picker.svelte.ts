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
  selected(rows: LocalModel[], current: string | null) {
    return (
      rows.find((m) => key(m) === this.choice) ?? rows.find((m) => !m.file && m.name === current) ?? rows[0]
    );
  }
}
