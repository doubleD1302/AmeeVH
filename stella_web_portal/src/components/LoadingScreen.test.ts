import { describe, expect, it } from 'vitest';
import { computeLoadingTarget, describeLoadingStage } from './LoadingScreen';

describe('LoadingScreen progress helpers', () => {
  it('computes bounded loading target percentage from asset readiness flags', () => {
    expect(
      computeLoadingTarget({ fontsReady: false, heroArtReady: false, dataReady: false })
    ).toBe(14);
    expect(
      computeLoadingTarget({ fontsReady: true, heroArtReady: false, dataReady: false })
    ).toBe(36);
    expect(
      computeLoadingTarget({ fontsReady: true, heroArtReady: true, dataReady: false })
    ).toBe(68);
    expect(
      computeLoadingTarget({ fontsReady: true, heroArtReady: true, dataReady: true })
    ).toBe(100);
  });

  it('describes Vietnamese loading stage accurately', () => {
    expect(
      describeLoadingStage({ fontsReady: false, heroArtReady: true, dataReady: false })
    ).toContain('Lục địa Nova');
    expect(
      describeLoadingStage({ fontsReady: true, heroArtReady: true, dataReady: false })
    ).toContain('GitHub');
    expect(
      describeLoadingStage({ fontsReady: true, heroArtReady: true, dataReady: true })
    ).toContain('Cự Tháp Tinh Tú');
  });
});
