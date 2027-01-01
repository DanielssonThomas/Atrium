import type { Services } from '../native';
import type { WakeControls } from './controls';
import { Stream } from './stream';
import { Calibration } from './calibration.svelte';

export type WakeConfig = { engine: Services['wake']; profile: string; name: string };
interface Input {
  devices: MediaDeviceInfo[];
  selected: string;
  readonly deviceId: string;
  monitor(callback: (samples: number[]) => void): Promise<void>;
  close(): number[];
  forget(): void;
}
export class Wake implements WakeControls {
  enabled = $state(false);
  longer = $state(false);
  status = $state('Off');
  busy = $state(false);
  calibrating = $state(false);
  hits = $state(0);
  testing = $state(false);
  private stream?: Stream;
  private timer?: ReturnType<typeof setTimeout>;
  private calibration = new Calibration(() => this.identity);
  constructor(
    private config: WakeConfig,
    private mic: Input,
    private allowed: () => boolean,
    private request: () => void,
  ) {}
  get name() {
    return this.config.name;
  }
  get phrase() {
    return this.longer ? `Hey ${this.name}` : this.name;
  }
  get device() {
    return (
      this.mic.devices.find((d) => d.deviceId === this.mic.selected)?.label ||
      (this.mic.selected ? 'Selected microphone' : 'System default')
    );
  }
  private get identity() {
    return `atrium.wake.v1.${JSON.stringify([this.config.profile, this.phrase, this.mic.selected])}`;
  }
  get scope() {
    return `${this.identity}#${this.calibration.revision}`;
  }
  get available() {
    return this.allowed();
  }
  get count() {
    return this.calibration.count;
  }
  get calibrated() {
    return !!this.calibration.floor;
  }
  get ready() {
    return this.calibration.proposed > 0;
  }
  setLonger(value: boolean) {
    this.disable();
    this.longer = value;
  }
  async toggle(testOnly = false) {
    if (this.enabled || this.busy) return this.disable();
    if (!this.available) return;
    this.cancel();
    this.testing = testOnly;
    this.enabled = true;
    await this.resume();
  }
  async resume() {
    if (this.enabled && !this.stream && this.available) await this.open(false);
  }
  private async open(example: boolean) {
    this.busy = true;
    this.status = 'Preparing local detector…';
    const detector = new Stream(
      this.config.engine,
      (peak) => this.hit(peak),
      () => this.disable('Wake stopped. Detector unavailable or too far behind.'),
    );
    this.stream = detector;
    try {
      await detector.start(this.phrase);
      if (this.stream !== detector) return;
      this.status = 'Opening microphone…';
      await this.mic.monitor(detector.push);
      if (this.stream !== detector) return;
      // System role aliases may follow another device without changing their ID.
      if (
        ['', 'default', 'communications'].includes(this.mic.deviceId) ||
        this.mic.deviceId !== this.mic.selected
      )
        return this.disable('Select a specific microphone above, then try again.');
      this.busy = example;
      this.status = example ? `Say “${this.phrase}” now` : `Listening for “${this.phrase}”`;
      if (this.testing) this.status = 'Detector test active · requests off';
      if (example)
        this.timer = setTimeout(() => this.finishExample('No match. Record this example again.'), 6000);
    } catch (error) {
      if (this.stream === detector)
        this.disable(
          typeof error === 'string' ? error : 'Wake unavailable. Check your input and microphone permission.',
        );
    }
  }
  private hit(peak: number) {
    if (this.calibrating) {
      this.finishExample(
        this.calibration.add(peak) ? 'Name recognized.' : 'Too quiet. Record this example again.',
      );
      return;
    }
    if (this.busy || !this.enabled || peak < this.calibration.floor) return;
    this.hits++;
    if (this.testing) return;
    const active = this.stream;
    this.status = 'Name detected';
    this.busy = true;
    void this.config.engine
      .reveal()
      .then(() => {
        if (active !== this.stream) return;
        this.release(false);
        this.status = 'Paused during request';
        this.request();
      })
      .catch(() => {
        if (active === this.stream) this.disable('Could not show Atrium. Enable wake again.');
      });
  }
  private release(close = true) {
    clearTimeout(this.timer);
    this.busy = false;
    if (!this.stream) return;
    this.stream.close();
    this.stream = undefined;
    if (close) {
      this.mic.close().fill(0);
      this.mic.forget();
    }
  }
  pause() {
    if (this.testing) this.enabled = false;
    this.testing = false;
    this.release();
    this.calibrating = false;
    this.calibration.clear();
    this.status = this.enabled ? 'Paused during local voice' : 'Off';
  }
  disable(message = 'Off') {
    this.enabled = false;
    this.pause();
    this.status = message;
  }
  calibrate() {
    if (!this.available) return;
    this.disable('Record five separate examples.');
    this.calibrating = true;
  }
  async sample() {
    if (!this.calibrating || this.busy || !this.available || this.ready) return;
    await this.open(true);
  }
  private finishExample(status: string) {
    this.release();
    const proposed = this.calibration.proposed;
    this.status = proposed
      ? `Proposed minimum volume · ${Math.round(20 * Math.log10(proposed / 32768))} dBFS. Quieter detections will be ignored.`
      : status;
  }
  apply() {
    if (!this.ready || this.busy) return;
    if (!this.calibration.save()) {
      this.status = 'Could not save calibration.';
      return;
    }
    this.disable('Calibration saved. Enable wake when ready.');
  }
  cancel() {
    this.disable();
  }
  remove() {
    this.disable(this.calibration.remove() ? 'Calibration deleted.' : 'Could not delete calibration.');
  }
}
