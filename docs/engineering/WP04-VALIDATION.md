# WP04 verification

The feature matrix in [RC2 assurance](WP04-ASSURANCE.md) records the acceptance criteria, verification scope and remaining gates. The [design review](WP04-DESIGN.md) and [paired captures](wp04-evidence/README.md) record the review of 33 RC1 screenshots and show ten routes plus configured Today, offline Gallery and Watch adapter errors at both 1080p and 4K. The comparison uses public fonts and simulated providers. The companion also has desktop and mobile captures.

## Automated results

| Suite | Local result |
| --- | --- |
| Source lint, manifest and device adapter | Passed, including 10 device tests |
| Core | 7 passed |
| Connected features and bridge | 13 JavaScript and 6 Python tests passed |
| Release and native Art Mode tooling | 11 passed |
| Mac installer and failure injection | 11 passed with a simulated SDK |
| Existing tools | 15 passed |
| Public-font browser | 11 StevieTVOS scenarios, 5 connected scenarios and 421 CleanFrame checks passed |
| Visual regression | Visible focus and geometry passed across 26 captures at two resolutions |
| CleanFrame performance regression | 40 checks passed |
| Offline zsh entry point | Passed using Python 3.12 through uv |
| Unsigned public packaging | Two exports compared byte-for-byte and matched |
| Public-source safety check | Passed on 423 candidate files and reachable Git paths. Private-font byte comparison skipped because the environment had no private fonts |
| npm audit | 0 vulnerabilities reported |
| Python native-client audit | pip-audit reported no known vulnerabilities in the pinned set |

The installer tests exercised disconnected and ambiguous devices, bounded reconnect, wrong identities, invalid signatures, cancellation, interruption, failed launch and non-destructive recovery. Cloud testing did not use a real Tizen signing profile or device.

## RC1 and RC2 performance

Chromium 156.0.8078.4 on the same Cloud environment, loopback public assets, external requests blocked, 80 D-pad route transitions per case. Times are milliseconds. The 4× slowdown is browser CPU throttling.

| Render size and slowdown | Startup RC1 → RC2 | Route p95 RC1 → RC2 | Catalogue metadata RC1 → RC2 |
| --- | ---: | ---: | ---: |
| 1080p · 1× | 259.2 → 260.2 | 31.9 → 33.6 | 128.1 → 140.9 |
| 1080p · 4× | 411.7 → 370.7 | 37.9 → 42.2 | 214.8 → 270.3 |
| 4K · 1× | 260.5 → 291.1 | 44.7 → 81.6 | 160.4 → 133.7 |
| 4K · 4× | 465.3 → 431.8 | 57.1 → 93.9 | 286.2 → 319.3 |

Both candidates retained 2.0 MiB of JavaScript heap following the route loop and 4.3 MiB after loading the catalogue. These measurements exclude decoder and GPU memory. The unsigned archive grew from 16,546,875 to 16,551,928 bytes. The 4K navigation tail regressed in this run and remains a performance acceptance risk on the target TV. [RC1 raw data](wp04-evidence/rc1-performance.json) · [RC2 raw data](wp04-evidence/rc2-performance.json)

## Before final release

Use the [Mac installation and recovery guide](WP04-INSTALL.md) for signed-package validation, visible launch, remote and 4K responsiveness, safe input continuity, native Art Mode readback, optional local pairing and a CleanFrame recovery rehearsal. Camera and doorbell video, live golf, native background art scheduling and automatic HDMI startup remain unavailable. The catalogue sample and limits are documented in the design and assurance reports. No TV was contacted, no package was signed or installed, and no final release was tagged.

## Navigation follow-up on PR #5

The original report above records the single runs that exposed the regression. The follow-up ran the unchanged `scripts/measure-release.mjs` harness against RC1 (`6a016a9`), the original RC2 (`f2ae498`) and the optimised RC2. Each build had three separate untraced runs with a fresh context per configuration, public fonts, an identical loopback preview, blocked external traffic, the same Chromium 156.0.8078.4 and 80 route transitions per case. Builds ran serially in alternating order. The values below are medians across runs. Route p95 is the median of the three separately calculated p95s. [Individual runs and trace summaries](wp04-evidence/navigation-follow-up.json)

| Resolution and CPU | Startup RC1 / original RC2 / optimised RC2 | Route median RC1 / original RC2 / optimised RC2 | Route p95 RC1 / original RC2 / optimised RC2 |
| --- | ---: | ---: | ---: |
| 1080p · 1× | 262.2 / 275.9 / 265.4 | 31.3 / 31.1 / 30.6 | 31.9 / 34.0 / 33.1 |
| 1080p · 4× | 344.2 / 410.0 / 336.0 | 30.4 / 28.7 / 28.5 | 37.8 / 44.5 / 43.6 |
| 4K · 1× | 247.1 / 323.5 / 203.3 | 31.4 / 44.3 / 30.4 | 44.9 / 81.2 / 48.4 |
| 4K · 4× | 415.4 / 387.7 / 380.0 | 28.7 / 46.3 / 31.7 | 49.4 / 96.4 / 50.6 |

All times are milliseconds. The three optimised throttled 4K p95s were 50.6, 60.4 and 48.1 ms. The median p95 improved 47.5% from the original RC2 repeat measurements and beat the original 57.1 ms RC1 result by 6.5 ms. The repeated RC1 control was 1.2 ms faster than the optimised build. The runs overlap, so strict parity is still unconfirmed. The 1080p throttled tail also remains 5.8 ms above the repeated RC1 control. All nine runs retained 2.0 MiB after 80 routes and 4.3 MiB after catalogue load with forced collection. These browser metrics exclude image decoder and GPU memory.

Separate 4K / 4× Chrome traces show that the original regression came primarily from rasterising the layered Home art treatment and the radial glow on lifestyle routes. Median raster work per window went from 2.35 ms in RC1 to 26.99 ms in original RC2 and back to 9.87 ms after optimisation. Raster p95 improved from 65.50 to 30.95 ms, with 22.40 ms in RC1. Home median raster work fell from 64.79 to 17.91 ms. Event dispatch p95 fell from 23.69 to 6.09 ms and layout p95 from 4.74 to 2.58 ms after retaining the shell, reducing redundant focus and scroll writes and avoiding duplicate loading-state rebuilds. Main-thread paint p95 moved from 4.48 to 4.19 ms and image-decode task p95 stayed near 0.1 ms. Measurements sum per-thread work inside each transition window, so the categories can overlap. A narrower crop of the existing glow was also tested and produced a slower throttled 4K tail. The full glow texture was retained.

The standard and compact Home crops and both editorial contrast palettes now use locally packaged artwork textures. The unsigned archive is 16,994,241 bytes, about 432 KiB larger than the original RC2. The shell does not force full-screen GPU layers or keep previously visited route bodies in memory. The visual suite waits for CSS textures to decode before capturing the images.

The installer review added exact signed-archive and author rechecks after approval, a post-approval target check for recovery, clearer concurrent-run feedback and safer PATH discovery. The 13 installer tests passed, including a replaced archive and a disconnected rollback target. The offline dry-run passed. Physical Tizen rendering, real SDK signing, installation, visible launch and fallback recovery still require the owner’s validation. The cloud run did not contact a TV.

The follow-up passed source and device checks, 7 core tests, 19 connected unit and bridge tests, 11 release tests, 13 installer tests, 15 tooling tests, 421 CleanFrame browser checks, 11 StevieTVOS browser scenarios, 5 connected browser scenarios and all 26 visual captures on Node 22.23.5 and Python 3.12.14. The museum test holds catalogue delivery and verifies immediate loading feedback. Both unsigned exports matched byte-for-byte. The separate CleanFrame timing suite initially reported 39 of 40 checks in two runs, with a different route exceeding the key-work budget each time. The final matched pair passed 40 of 40 checks on both the original RC2 and the updated build. The updated build reported zero frame-budget observations. No CleanFrame runtime files or timing thresholds changed in this follow-up. [Visually inspected comparison](wp04-evidence/navigation-visual-comparison.jpg)
