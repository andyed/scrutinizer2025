# Scrutinizer v2.9.2: Fovea size on high-density displays

**Date:** 2027-01-01
**Previous:** [v2.9.1](release_notes_v2.9.1.md)

On a high-density display the fovea is drawn at the size the foveal radius setting and the calibration tool give.

## Fixed

- On a high-density display the fovea is drawn at the size the foveal radius setting and the calibration tool give.

## Changed

- On a high-density display the clear region and the peripheral falloff are twice as wide at the same radius setting, and match a standard display. A radius that was raised to compensate should be lowered.
- `dog_e2` is back to 0.15 in modes 10, 14, 16 and 17. Rendering is unchanged by this.

## Testing

Golden captures and the OCR and radial validation baselines were taken on a high-density display before the radius change and have not been re-captured. On one run of the OCR gate before and after, RC-2.1, 2.2, 2.3 and 2.5 pass both times. The deep-periphery wash thresholds have not been re-tuned.

## Download

macOS (Apple Silicon): [Scrutinizer-2.9.2-arm64.dmg](https://github.com/andyed/scrutinizer2025/releases/download/v2.9.2/Scrutinizer-2.9.2-arm64.dmg)
