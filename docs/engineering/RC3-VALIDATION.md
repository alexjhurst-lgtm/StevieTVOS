# RC3 validation

The design and benchmark baseline was integrated RC2 at `0e161a38`. The feature branch starts at `f0aab54`, the latest main commit containing the owner brief. CleanFrame sources, installer logic and native settings gates were retained.

## Visual review

The RC2 audit found that its oversized slogan and letter tiles competed with viewing actions, the rail symbols were hard to recognise at a distance, and Today made the owner open setup and details to see a reading. RC3 shortened the artwork region, gave real service marks a single broad shelf, moved refresh and configuration into Settings and placed current conditions, forecast and schedule on one screen. Visual iteration increased dock label and tile size, adjusted the Home crop, rebalanced the weather summary across the available width, and kept agenda and reminder previews short with remote-accessible detail pages. The Gallery composition and viewer artwork stayed intact. Companion, connected routes, errors and empty states were inspected for consistent palettes and headings. [Matched captures](rc3-evidence/README.md)

## Performance

Two alternating, untraced runs per build using the same Chromium build, fresh contexts, public fonts, loopback-only assets, 81 transitions and forced collection. The route loop uses the nine shared default-navigation routes on both builds because RC3 hides Sports. Values are milliseconds, shown as RC2 / RC3 medians across the two runs.

| Render size and CPU | Startup | Route median | Route p95 |
| --- | ---: | ---: | ---: |
| 1080p · 1× | 266.7 / 270.9 | 30.9 / 30.9 | 39.5 / 34.1 |
| 1080p · 4× | 391.6 / 357.6 | 28.4 / 29.0 | 31.8 / 40.1 |
| 4K · 1× | 195.9 / 218.1 | 31.1 / 31.0 | 44.7 / 44.1 |
| 4K · 4× | 385.5 / 366.4 | 34.4 / 29.2 | 66.2 / 59.7 |

At 4K / 4×, RC2's individual p95 results were 84.0 and 48.4 ms. RC3 measured 58.7 and 60.6 ms. At 1080p / 4×, RC2 measured 31.4 and 32.1 ms, and RC3 measured 48.4 and 31.8 ms. The variable tails make strict parity inconclusive. RC3 retained 2.1 MiB after the route loop in all cases and 4.4 MiB with catalogue metadata loaded, compared with 2.1 and 4.3 MiB on the baseline. The measured route loop excludes real weather traffic, private integrations, physical decoder memory and TV-specific timing. The persistent shell, precomposed artwork and bounded browsing architecture remain in use. [Individual runs](rc3-evidence/README.md)

## Local test and audit results

| Gate | Result |
| --- | --- |
| Node 22.23.5 / Python 3.12.14 source, manifest and device adapter | Passed, including 10 device tests |
| Unit, providers and bridge | 7 core, 13 connected and 6 bridge checks passed |
| Release, installer and recovery | 11 release, 13 installer and 15 tooling checks passed. Offline zsh/uv dry-run passed |
| Public-font browser | 421 retained CleanFrame checks, 11 StevieTVOS scenarios and 5 connected scenarios passed |
| Visual matrix | 28 RC2 and 32 RC3 captures recorded and inspected at 1080p and 4K, including error, offline and configured simulator states |
| Existing CleanFrame performance | 40 checks passed, zero failures and zero frame-budget observations |
| Dependency and private-source audits | npm and pinned Python scans reported no known vulnerabilities. Source and reachable paths passed. Proprietary-font byte comparison skipped because there were no local private fonts |
| Licence and public package | Verified the unchanged MIT licence and the current notices, artwork credits and icon source register inside the export. Both unsigned exports matched byte-for-byte. Size 16,902,755 bytes, SHA-256 `492694766bd27422227d33cd910fc7254e0dc00443941176352240f64ebf9ee3` |

Physical approval remains open. The existing signed-widget architecture and recovery are unchanged. No TV was contacted, no packages were signed or deployed, and no Samsung system setting was modified.

## Cinematic follow-up

The comparison below uses the initial RC3 PR at `722a65e`, with two runs of the original design and three runs of the cinematic design. Each used a fresh browser context, identical viewport and CPU settings, and 81 D-pad route transitions. These are medians across runs, in milliseconds. [Individual runs](rc3-evidence/cinematic/performance.json)

| Render size and CPU | Startup old / cinematic | Route median old / cinematic | Route p95 old / cinematic |
| --- | ---: | ---: | ---: |
| 1080p · 1× | 401.2 / 273.9 | 29.9 / 29.8 | 36.7 / 39.7 |
| 1080p · 4× | 528.3 / 389.3 | 28.2 / 28.0 | 41.0 / 54.4 |
| 4K · 1× | 242.4 / 200.3 | 30.9 / 42.7 | 37.6 / 92.4 |
| 4K · 4× | 395.0 / 458.3 | 29.2 / 48.3 | 49.3 / 94.3 |

Full-screen image rasterisation increased the 4K tail. The cinematic 4K / 4× p95 runs were 102.5, 91.8 and 94.3 ms compared with 49.0 and 49.6 ms. A traced forced compositor layer showed raster tasks dominating over layout and event dispatch. Experiments with logical-HD forced layers, directly composited image elements and native-size UHD derivatives did not improve the result and were discarded. The update retains one stationary background, precomposed JPEG grades, the persistent shell and rail and bounded gallery behaviour. It performs no live blur. Forced-GC heap after navigation remained 2.2 MiB across runs. The measurements cover Chromium and exclude GPU memory and physical Tizen performance. The 4K regression remains a release review gate.

The visual audit increased contrast behind the weather schedule, settings and clock after seeing bright areas compete with small type. All plates are bundled. Home ships at 2,560 × 1,440 pixels and the generated JPEGs retain approximately 1,672 × 940 of their source pixels. [Current captures and image provenance](rc3-evidence/cinematic/README.md)

The cinematic follow-up passed source, manifest, device, unit, integration, installer, public-source and browser suites, including 421 CleanFrame checks, 16 StevieTVOS browser scenarios and 13 installer tests. All 36 latest captures were visually inspected, including changed condition and night palettes and a local test-photo backdrop. The retained CleanFrame timing suite passed all 40 checks with three frame-budget observations. The offline installer dry-run passed. npm and the pinned Python advisory scan found zero known vulnerabilities. Two unsigned exports matched byte-for-byte at 18,876,805 bytes and SHA-256 `b391829132720f8d0f77cddcf6cd23e1468ca98277ec996273e7d4682f969dba`.
