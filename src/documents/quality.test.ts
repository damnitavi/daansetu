import { describe, expect, it } from 'vitest';
import { judgeQuality, measurePixels } from './quality';

function pixels(width: number, height: number, luma: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = luma;
    data[i * 4 + 1] = luma;
    data[i * 4 + 2] = luma;
    data[i * 4 + 3] = 255;
  }
  return data;
}

describe('measurePixels', () => {
  it('reports a flat frame as unsharp and without an edge', () => {
    const measured = measurePixels(pixels(40, 40, 180), 40, 40);
    expect(measured.sharpness).toBe(0);
    expect(measured.brightness).toBeCloseTo(180, 0);
    expect(measured.edgeContrast).toBe(0);
  });

  it('finds an edge when the middle is darker than the border', () => {
    const data = pixels(40, 40, 240);
    for (let y = 10; y < 30; y += 1) {
      for (let x = 10; x < 30; x += 1) {
        const index = (y * 40 + x) * 4;
        data[index] = 90;
        data[index + 1] = 90;
        data[index + 2] = 90;
      }
    }
    expect(measurePixels(data, 40, 40).edgeContrast).toBeGreaterThan(100);
  });
});

describe('judgeQuality', () => {
  const good = { sharpness: 400, brightness: 170, glare: 0.01, edgeContrast: 60 };

  it('accepts a sharp, lit, framed photo', () => {
    expect(judgeQuality(good).ok).toBe(true);
  });

  it('asks for a retake on blur, darkness and glare', () => {
    expect(judgeQuality({ ...good, sharpness: 10 }).issues).toContain('blurry');
    expect(judgeQuality({ ...good, brightness: 30 }).issues).toContain('dark');
    expect(judgeQuality({ ...good, brightness: 250 }).issues).toContain('bright');
    expect(judgeQuality({ ...good, glare: 0.3 }).issues).toContain('glare');
  });

  it('does not flag cropping when the page edge is visible', () => {
    expect(judgeQuality({ ...good, edgeContrast: 2 }).issues).toContain('cropped');
    expect(judgeQuality(good).issues).not.toContain('cropped');
  });
});
