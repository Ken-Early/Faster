# Optimization backlog

This document records graphics optimizations to investigate later. None of these items is implemented by this document.

## Why shadows are first

A controlled comparison was captured on an NVIDIA GeForce RTX 4070 Laptop GPU at a 2560 × 1440 internal render resolution, with the High preset and a repeatable 180-frame camera path. The three passes varied noticeably, so these figures are directional rather than a final benchmark. Median FPS by map and feature configuration:

| Map | Current rendering | Dynamic sun shadows off | Simple Lambert materials | Post-processing off |
| --- | ---: | ---: | ---: | ---: |
| Hollow Pines | 185 | 279 | 229 | 193 |
| Breakwater Works | 264 | 319 | 284 | 293 |

Turning off dynamic sun shadows produced the largest improvement on both maps in this comparison. This makes shadow work the leading optimization target. Re-profile after each change with the same camera path and settings, and compare frame times as well as FPS.

## Proposed work

1. **Cache shadows from static scenery.** Investigate baked lighting, a lightmap, or cached static shadow maps for scenery that does not move. Keep real-time shadows for vehicles and other moving objects where they contribute to gameplay feedback.
2. **Simplify shadow casters.** Use lower-detail shadow meshes or proxy silhouettes for trees, terrain props, and vehicles. Exclude tiny debris and decorative details when their shadows do not read at driving speed.
3. **Limit headlight shadow work by distance.** Restrict headlight shadow casting to nearby objects and use a lower-detail or non-shadowing light farther away. Measure the cutoff in Hollow Pines, where headlights are enabled.
4. **Expose shadow quality independently.** Give shadow distance, map resolution, and possibly update rate their own graphics controls instead of tying all shadow cost to the general graphics preset. Check each level on both maps and on lower-end hardware.

## Validation notes

- Re-run multiple passes on both maps using the same resolution, preset, route, and camera path.
- Compare median and high-percentile frame time, not just average FPS; investigate hitching separately.
- Check visual quality while driving, including tree silhouettes, vehicles, jumps, and night-time headlight coverage.
- Treat the current feature-off comparison as a prioritization signal. Its run-to-run variation means each proposed change needs its own repeatable A/B measurement.
