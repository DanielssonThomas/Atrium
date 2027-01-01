export type Usage = { settled: number, covered: number, tokens: number | null, input: number | null, output: number | null, };
export type Line = { role: string, text: string, };
export type Setup = { launcher: string | null, models: Array<string>, selected: string | null, automatic: boolean, online: boolean, usage: Usage, };
export type Snapshot = { session: string, model: string, history: Array<Line>, pending: string | null, running: boolean, uncertain: boolean, recovery: string | null, decisions: number, outcome: string | null, usage: Usage, };
export type Progress = { operation: string, admission: string, text: string, };
