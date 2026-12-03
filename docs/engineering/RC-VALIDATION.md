# StevieTVOS 1.0.0-rc.1 release evidence

This release candidate is built on the completed WP02 branch and preserves the WP01 and CleanFrame ancestry. It is a review and physical-validation build. The signed package and TV evidence are outstanding. Do not issue a release tag until the owner approves the hardware results.

## Delivered changes

- 12,000 curated open-access image records across two museums, topical browsing, lightweight paginated metadata, automatic matte, crop options, and foreground adaptive rotation.
- Owner-local native Art API commands with readback and a fail-closed upload journal. Native operations are explicitly gated and remain hardware-unverified.
- Five-day forecast, persistent reminders, paired opt-in calendar and football feeds, licensed sports import, and narrow confirmed Home Assistant controls.
- Four-album opt-in local photo retention, EXIF original date fallback behavior, slideshow, eight Ambient scenes, and private LAN HTTPS companion support with an optional signed-widget screen endpoint.
- Separate local SDK release workflow, deterministic unsigned archive, dependency remediation, and consolidated acceptance and recovery guidance.

## Verification

| Check | Observed result |
| --- | --- |
| Source lint, manifest, bundled assets and synthetic Tizen device adapter | Passed |
| Core, connected and release contract suites | 7 core, 10 connected JavaScript, 6 bridge, and 10 release tests passed |
| Existing signing/tooling suite | 15 tests passed with a fake SDK |
| Retained CleanFrame browser suite | 421 checks passed |
| Retained CleanFrame 4× CPU performance suite | 40 checks passed, zero failures or frame-budget observations |
| StevieTVOS browser regression | 11 scenarios passed, including packaged offline shell and mocked Tizen delegation |
| Connected browser suite | 5 end-to-end groups passed, covering both catalogues, weather stale/forecast, imported sports, confirmed simulated home control, Memories persistence/removal, Ambient and companion |
| Dependency security | npm audit returned 0 vulnerabilities after updating ESLint and pinning patched cross-spawn. pip-audit found no known advisories in the separately pinned Art API dependency set |
| Public source and credentials | Bounded file, recognised credential-pattern and reachable-history checks passed. Local private-font byte comparison was skipped because no local private fonts were present |
| Licensing and image checks | Rights flags enforced on ingestion. 48 real sample URLs returned readable JPEG headers. See the [artwork audit](RC-ARTWORK.md) for delivered dimensions and CORS |
| Package reproducibility | Two public-font unsigned exports from identical inputs matched byte-for-byte. The signed-widget origin overlay was tested in an unsigned temporary staging archive |
| Interface evidence | 33 captures, comprising 32 at 1080p and one responsive mobile capture. Major routes, failure states, consent and configuration are indexed with the images |

## Measured browser baseline

Headless Chromium 156.0.8078.4, public assets on loopback, one fresh context per case. Each run measures startup through a focused Home and populated fixture dock, 80 D-pad route changes sampled over two animation frames, retained JS heap after forced garbage collection, and the first museum metadata page with external image loads blocked. Times are milliseconds and heap is MiB. This is a software/browser baseline, not frame pacing or memory on the Samsung SoC.

| Resolution, CPU throttle | Home ready | Route median / p95 | Museum metadata first page | JS heap initial / after routes / after catalogue |
| --- | ---: | ---: | ---: | ---: |
| 1080p, 1× | 270.0 | 31.3 / 32.6 | 99.9 | 1.9 / 2.0 / 4.3 |
| 1080p, 4× | 380.4 | 29.9 / 40.4 | 211.5 | 1.9 / 2.0 / 4.3 |
| 4K, 1× | 344.7 | 31.5 / 45.1 | 181.5 | 1.9 / 2.0 / 4.3 |
| 4K, 4× | 358.4 | 30.0 / 73.5 | 239.0 | 1.9 / 2.0 / 4.3 |

The baseline captures normal timing variance between single runs. These timings exclude JPEG transfers, image decoding measurements and device hardware. The largest measured route p95 was 73.5 ms at 4K with 4× CPU throttling. Retained node counts stayed at 194 after route exercise and ranged from 199 to 259 after the first catalogue view. [Raw measurements](RC-PERFORMANCE.json)

## Release gates

Physical validation remains required for SDK deployment, streaming/HDMI behavior, native Art API upload and matte readback, HTTPS pairing and certificate trust on the TV, and real memory pressure. Owner-supplied earlier TV observations are recorded separately from the synthetic tests. Live football needs a credentialed provider, live golf and camera/doorbell streaming are unavailable, and automatic HDMI startup and native background scheduling remain gated. The RC does not replace native Home. No signing, deployment or TV changes were performed in Cloud.

[Feature matrix and hardware session](RC-ACCEPTANCE.md) · [Local operations](RC-OPERATIONS.md) · [Screenshots](rc-screenshots/README.md)
