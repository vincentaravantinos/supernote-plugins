export interface SerializedStroke {
  thickness: number;
  layerNum: number;
  penColor: number;
  penType: number;
  srcMaxX: number; // el.maxX — source EMR space bounds
  srcMaxY: number; // el.maxY — source EMR space bounds
  points: Array<{x: number; y: number}>;
  pressures: number[];
}

export interface PageSize {
  width: number;
  height: number;
}

export type ParsedTag =
  | {kind: 'anchor'; id: string}
  | {kind: 'mark'; id: string; page: number; nums: number[]}
  | {kind: 'link'; id: string}
  | {kind: 'pad'}
  | {kind: 'unknown'};
