/** Pure pixel work, away from the page so it can be tested. */
export type Point = [number, number];
type Rgb = Uint8ClampedArray;

const bin = (data: Rgb, at: number) =>
  ((data[at] >> 4) << 8) | ((data[at + 1] >> 4) << 4) | (data[at + 2] >> 4);
/** Grows the marked area, in steps along each axis. */
export function grow(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number,
) {
  const pass = (source: Uint8Array, step: number, length: number) => {
    const out = new Uint8Array(source.length);
    const lines = source.length / length;
    for (let line = 0; line < lines; line++) {
      const start = step === 1 ? line * width : line;
      let reach = -1;
      for (let i = 0; i < length; i++) {
        if (source[start + i * step]) reach = i + radius;
        if (i <= reach) out[start + i * step] = 1;
      }
      reach = length;
      for (let i = length - 1; i >= 0; i--) {
        if (source[start + i * step]) reach = i - radius;
        if (i >= reach) out[start + i * step] = 1;
      }
    }
    return out;
  };
  return pass(pass(mask, 1, width), width, height);
}

/**
 * The outline comes from an AI looking at the photo, so it is close but not
 * exact. Near the line, each pixel goes to the side whose colors it matches.
 */
export function refine(
  data: Rgb,
  width: number,
  height: number,
  mask: Uint8Array,
  band = Math.max(3, Math.round(Math.max(width, height) * 0.014)),
): Uint8Array {
  const outside = mask.map((value) => 1 - value);
  const near = grow(mask, width, height, band);
  const eaten = grow(outside, width, height, band);
  const ring = grow(near, width, height, band * 3);
  const inner = new Float32Array(4096);
  const outer = new Float32Array(4096);
  let insides = 0;
  let outsides = 0;
  for (let i = 0; i < mask.length; i++)
    if (!eaten[i]) {
      inner[bin(data, i * 4)]++;
      insides++;
    } else if (ring[i] && !near[i]) {
      outer[bin(data, i * 4)]++;
      outsides++;
    }
  // A thin object has no safe middle to learn from: trust the outline.
  if (insides < 40 || outsides < 40) return mask;
  const result = Uint8Array.from(mask);
  for (let i = 0; i < mask.length; i++)
    if (near[i] && eaten[i]) {
      const color = bin(data, i * 4);
      const a = inner[color] / insides;
      const b = outer[color] / outsides;
      if (a > b * 4) result[i] = 1;
      else if (b > a * 4) result[i] = 0;
    }
  // The majority around decides, which clears loose dots and jagged edges.
  for (let round = 0; round < 2; round++) {
    const before = Uint8Array.from(result);
    for (let y = 2; y < height - 2; y++)
      for (let x = 2; x < width - 2; x++) {
        const at = y * width + x;
        if (!near[at] || !eaten[at]) continue;
        let sum = 0;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) sum += before[at + dy * width + dx];
        result[at] = sum > 12 ? 1 : 0;
      }
  }
  return result;
}
/** Lets the colors around a hole flow into it until no seam is left. */
export function settle(
  data: Rgb,
  width: number,
  height: number,
  hole: Uint8Array,
  rounds = 220,
) {
  const values = Float32Array.from(data);
  for (let round = 0; round < rounds; round++)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const at = y * width + x;
        if (!hole[at]) continue;
        const left = (x ? at - 1 : at + 1) * 4;
        const right = (x < width - 1 ? at + 1 : at - 1) * 4;
        const up = (y ? at - width : at + width) * 4;
        const down = (y < height - 1 ? at + width : at - width) * 4;
        for (let c = 0; c < 3; c++) {
          const mean =
            (values[left + c] +
              values[right + c] +
              values[up + c] +
              values[down + c]) /
            4;
          const old = values[at * 4 + c];
          values[at * 4 + c] = old + 1.9 * (mean - old);
        }
      }
  data.set(values);
}
export function boundsOf(mask: Uint8Array, width: number, height: number) {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (mask[y * width + x]) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  return right < 0
    ? null
    : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
