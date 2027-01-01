import type { Services, LocalModel } from '../native';

export function footprint(model: LocalModel) {
  return model.size_mib == null
    ? 'Size unknown'
    : model.size_mib < 1024
      ? `${model.size_mib} MiB`
      : `${(model.size_mib / 1024).toFixed(2)} GiB`;
}

export class ModelImport {
  pending = $state('');
  notice = $state('');
  error = $state('');
  private server: Services['server'];
  constructor(server: Services['server']) {
    this.server = server;
  }
  async register(executable: string, model: LocalModel, refresh: () => Promise<void>) {
    if (!model.alias || !model.file || this.pending) return;
    this.pending = model.name;
    this.notice = this.error = '';
    try {
      await this.server.register(executable, model.alias);
      this.notice = `${model.name} was registered. Review the model to connect.`;
      await refresh();
    } catch (e) {
      this.error = String(e);
    } finally {
      this.pending = '';
    }
  }
}
