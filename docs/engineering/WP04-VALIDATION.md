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
