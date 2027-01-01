import type { Services, Subscription, Setup } from '../native';
import type { Conversation } from '../runtime';
import type { ModelChoice } from './model-picker.svelte';

export class ModelConnection {
  cloud = $state.raw<Subscription>({ state: 'checking', models: [] });
  loaded = $state.raw<string[]>([]);
  signingIn = $state(false);
  pending = $state('');
  issue = $state('');
  private generation = 0;
  private sample = 0;
  private closed = false;
  constructor(
    private server: Services['server'],
    private session: Conversation,
  ) {}
  get busy() {
    const { phase, operation } = this.session;
    return !!this.pending || this.signingIn || phase === 'checking' || phase === 'connecting' || !!operation;
  }
  get connected() {
    const { phase, snapshot, setup, modelAvailable } = this.session;
    return (
      phase === 'ready' &&
      !!snapshot &&
      snapshot.model === setup?.selected &&
      modelAvailable &&
      (setup.provider !== 'chatgpt' || this.cloud.models.includes(snapshot.model))
    );
  }
  dispose() {
    this.closed = true;
    this.generation++;
    this.sample++;
  }
  inspectLoaded() {
    const current = ++this.sample;
    this.loaded = [];
    void this.server
      .loaded()
      .then((names) => {
        if (this.sample === current) this.loaded = names;
      })
      .catch(() => {});
  }
  async inspect(launcher: string | null) {
    const current = ++this.generation;
    if (!launcher) {
      this.cloud = { state: 'missing', models: [] };
      return;
    }
    try {
      const data = await this.server.cloud(launcher);
      if (this.generation === current) this.cloud = data;
    } catch {
      if (this.generation === current) this.cloud = { state: 'unavailable', models: [] };
    }
  }
  async signIn(launcher: string | null) {
    if (!launcher || this.signingIn) return;
    this.signingIn = true;
    this.issue = '';
    try {
      await this.server.signIn(launcher);
      if (!this.closed) await this.inspect(launcher);
    } catch (error) {
      this.issue = String(error);
    } finally {
      this.signingIn = false;
    }
  }
  async connect(model: ModelChoice, setup: Setup, automatic: boolean, original?: string) {
    const { name, provider } = model;
    const session = this.session;
    if (!setup.launcher || this.pending || this.closed) return;
    this.pending = name;
    this.issue = '';
    try {
      if (provider === 'hermes' && !setup.local.port) {
        await this.server.startLocal(setup.launcher);
        await session.connect();
      } else if (provider === 'ollama' && !setup.online) {
        const path = await this.server.locate();
        if (!path) throw new Error('Install Ollama for Windows or start your local server, then refresh.');
        if (this.closed) return;
        await this.server.start(path);
        await session.connect();
      }
      if (this.closed) return;
      const live = session.setup;
      if (
        !live ||
        live.selected !== setup.selected ||
        live.provider !== setup.provider ||
        live.launcher !== setup.launcher
      )
        throw new Error('The saved connection changed. Review it before continuing.');
      if (provider === 'hermes' && !live.local.models.includes(name))
        throw new Error('Hermes could not confirm a compatible launch preset for this model.');
      if (provider === 'ollama' && !live.models.includes(name))
        throw new Error('Ollama does not serve this tag. Check the model folder and refresh.');
      if (!live.selected) await session.configure(name, automatic, provider);
      else if (provider === live.provider && name === live.selected) {
        if (!session.canSend) await session.connect();
      } else if (original) await session.restart(original, name, provider);
    } catch (error) {
      this.issue = String(error);
    } finally {
      this.pending = '';
    }
  }
}
