import { sample } from "./detect.js";
export function seedEvents() {
  const data = [],
    now = Date.now();
  for (let h = 0; h < 96; h++) {
    const n = Math.round(
      14 +
        7 * Math.sin(h * 0.43) +
        4 * Math.cos(h * 1.9) +
        (h % 17 === 3 ? 19 : 0),
    );
    for (let j = 0; j < n; j++) {
      const e = sample(data.length + 1);
      const ts = now - Math.floor((h + j / n) * 900000);
      data.push({ e, ts });
    }
  }
  return data.reverse();
}
