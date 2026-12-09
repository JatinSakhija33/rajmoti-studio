// YuNet output decoding follows OpenCV FaceDetectorYN, Apache-2.0.
// Model weights and licence notices are pinned in genesis/vision/face-model-registry.json.
export const PREPROCESSING = "arcface-five-point-bilinear-rgb-v1";
const TARGET = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];
export function alignedTensor(rgb, width, height, landmarks) {
  if (
    rgb.length !== width * height * 3 ||
    width < 1 ||
    height < 1 ||
    width * height > 4_000_000 ||
    landmarks.length !== 5 ||
    landmarks.some((point) => point.length !== 2 || point.some((value) => !Number.isFinite(value)))
  )
    throw Error("Invalid selfie or landmarks");
  const center = [0, 0],
    target = [0, 0];
  for (let i = 0; i < 5; i++)
    for (let axis = 0; axis < 2; axis++) {
      center[axis] += landmarks[i][axis] / 5;
      target[axis] += TARGET[i][axis] / 5;
    }
  let denominator = 0,
    real = 0,
    imaginary = 0;
  for (let i = 0; i < 5; i++) {
    const x = landmarks[i][0] - center[0],
      y = landmarks[i][1] - center[1],
      u = TARGET[i][0] - target[0],
      v = TARGET[i][1] - target[1];
    denominator += x * x + y * y;
    real += x * u + y * v;
    imaginary += x * v - y * u;
  }
  if (denominator < 1e-8) throw Error("Degenerate face landmarks");
  const a = real / denominator,
    b = imaginary / denominator,
    tx = target[0] - a * center[0] + b * center[1],
    ty = target[1] - b * center[0] - a * center[1],
    determinant = a * a + b * b;
  if (determinant < 1e-12) throw Error("Degenerate face transform");
  const output = new Float32Array(3 * 112 * 112);
  for (let y = 0; y < 112; y++)
    for (let x = 0; x < 112; x++) {
      const u = (a * (x - tx) + b * (y - ty)) / determinant,
        v = (-b * (x - tx) + a * (y - ty)) / determinant,
        left = Math.floor(u),
        top = Math.floor(v),
        dx = u - left,
        dy = v - top;
      for (let channel = 0; channel < 3; channel++) {
        let value = 0;
        for (let oy = 0; oy < 2; oy++)
          for (let ox = 0; ox < 2; ox++)
            if (left + ox >= 0 && left + ox < width && top + oy >= 0 && top + oy < height)
              value +=
                rgb[((top + oy) * width + left + ox) * 3 + channel] *
                (ox ? dx : 1 - dx) *
                (oy ? dy : 1 - dy);
        output[channel * 112 * 112 + y * 112 + x] = (Math.floor(value + 0.5) - 127.5) / 127.5;
      }
    }
  return output;
}
export function decodeYuNet(outputs, width, height, scoreThreshold = 0.85) {
  const candidates = [];
  for (const stride of [8, 16, 32]) {
    const columns = width / stride,
      rows = height / stride,
      cls = outputs["cls_" + stride],
      obj = outputs["obj_" + stride],
      boxes = outputs["bbox_" + stride],
      points = outputs["kps_" + stride];
    if (
      !Number.isInteger(columns) ||
      !Number.isInteger(rows) ||
      !cls ||
      !obj ||
      !boxes ||
      !points ||
      cls.length !== columns * rows ||
      obj.length !== columns * rows ||
      boxes.length !== columns * rows * 4 ||
      points.length !== columns * rows * 10
    )
      throw Error("Unsupported YuNet output contract");
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const index = row * columns + column,
          score = Math.sqrt(
            Math.max(0, Math.min(1, cls[index])) * Math.max(0, Math.min(1, obj[index])),
          );
        if (!Number.isFinite(score) || score < scoreThreshold) continue;
        const cx = (column + boxes[index * 4]) * stride,
          cy = (row + boxes[index * 4 + 1]) * stride,
          w = Math.exp(boxes[index * 4 + 2]) * stride,
          h = Math.exp(boxes[index * 4 + 3]) * stride;
        const landmarks = Array.from({ length: 5 }, (_, i) => [
          (points[index * 10 + i * 2] + column) * stride,
          (points[index * 10 + i * 2 + 1] + row) * stride,
        ]);
        if ([cx, cy, w, h, ...landmarks.flat()].some((value) => !Number.isFinite(value))) continue;
        candidates.push({ bbox: [cx - w / 2, cy - h / 2, w, h], landmarks, confidence: score });
      }
  }
  candidates.sort((a, b) => b.confidence - a.confidence);
  const kept = [];
  for (const candidate of candidates) {
    const [x, y, w, h] = candidate.bbox;
    if (
      kept.some((old) => {
        const [a, b, c, d] = old.bbox,
          overlap =
            Math.max(0, Math.min(x + w, a + c) - Math.max(x, a)) *
            Math.max(0, Math.min(y + h, b + d) - Math.max(y, b));
        return overlap / Math.max(1, w * h + c * d - overlap) > 0.3;
      })
    )
      continue;
    kept.push(candidate);
    if (kept.length > 100) throw Error("Too many face candidates");
  }
  return kept;
}
