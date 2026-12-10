# Scrutinizer v2.9.1: Menu and settings fixes

**Date:** 2026-12-10
**Previous:** [v2.9.0](release_notes_v2.9.0.md)

Menu items that did nothing now work, and a new install keeps its foveal radius.

## Fixed

- A new install keeps its foveal radius the second time it is opened.
- Go → Back and Go → Forward work from the menu.
- Simulation → Foveal Shape changes the shape of the fovea.
- Comfort Mode adds its clear zone around the pointer.

## Changed

- Foveal Passthrough is on by default, as its menu item shows, and turning it off takes effect.

## Testing

Captures that request a foveal radius are rendered at that radius. Earlier captures recorded the requested radius and were rendered at the default. A unit test fails when the app sends a message that no window listens for.

## Download

macOS (Apple Silicon): [Scrutinizer-2.9.1-arm64.dmg](https://github.com/andyed/scrutinizer2025/releases/download/v2.9.1/Scrutinizer-2.9.1-arm64.dmg)
