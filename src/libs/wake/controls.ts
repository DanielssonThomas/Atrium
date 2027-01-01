export interface WakeInput {
  devices: MediaDeviceInfo[];
  selected: string;
  readonly deviceId: string;
  monitor(callback: (samples: number[]) => void): Promise<void>;
  close(): number[];
  forget(): void;
}

export interface WakeControls {
  readonly name: string;
  readonly phrase: string;
  readonly longer: boolean;
  readonly enabled: boolean;
  readonly status: string;
  readonly available: boolean;
  readonly device: string;
  readonly calibrated: boolean;
  readonly count: number;
  readonly calibrating: boolean;
  readonly ready: boolean;
  readonly busy: boolean;
  readonly hits: number;
  setLonger(value: boolean): void;
  toggle(): void;
  calibrate(): void;
  sample(): void;
  apply(): void;
  cancel(): void;
  remove(): void;
}
