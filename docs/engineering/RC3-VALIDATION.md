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
