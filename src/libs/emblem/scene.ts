import type { Art } from './library/art';
import type { EmblemState } from './motion';
import type { Finish } from './library/package';

export interface Scene {
  art?: Art;
  state: EmblemState;
  compact: boolean;
  size: number;
  pearl: string;
  silver: string;
  level: number;
  bass: number;
  bands?: number[];
  finish?: Finish;
}
