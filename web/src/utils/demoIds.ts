/** 演示用稳定 32 位十六进制 ID（模拟系统生成） */
export function demoHexId(seed: string, len = 32): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i += 1) {
    const c = seed.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
  }
  let out = '';
  let a = h1;
  let b = h2;
  while (out.length < len) {
    a = Math.imul(a ^ (a >>> 16), 0x7feb352d) >>> 0;
    b = Math.imul(b ^ (b >>> 13), 0xc2b2ae35) >>> 0;
    out += (a ^ b).toString(16).padStart(8, '0');
  }
  return out.slice(0, len);
}

export const DEMO_PRODUCT_COUNT = 20;

export const DEMO_PRODUCT_IDS = Array.from({ length: DEMO_PRODUCT_COUNT }, (_, i) =>
  demoHexId(`digital-marketing-product-${i + 1}`),
);
