export const PREPROCESSING: string;
export function alignedTensor(
  rgb: Uint8Array,
  width: number,
  height: number,
  landmarks: number[][],
): Float32Array;
export function decodeYuNet(
  outputs: Record<string, Float32Array>,
  width: number,
  height: number,
  scoreThreshold?: number,
): Array<{ bbox: number[]; landmarks: number[][]; confidence: number }>;
