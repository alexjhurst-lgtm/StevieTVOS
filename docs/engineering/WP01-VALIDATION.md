# WP01 release notes and validation

WP01 makes the StevieTVOS shell the widget entry and keeps the original CleanFrame UI available from Recovery. This is the core experience for review. Live connections, native Art Mode control, scheduling and hardware certification remain open for subsequent work packages.

## Local results

Verified using Node.js 24.22.3, Python 3.12 and Playwright Chromium 156 with public fonts. Browser tests used loopback and local-file origins. The Tizen tests used synthetic APIs.

| Command | Actual result |
| --- | --- |
| `npm ci` | Installed 79 packages from the lockfile |
| `npm run check` | ES5 lint, widget identity and asset validation, and synthetic device-adapter suite passed |
| `npm run check:core` | 7 tests passed for directional focus, migration, atomic writes, future schemas, capabilities, and provider states |
| `npm run check:tools` | 15 tests passed with synthetic credentials and a fake SDK |
| `CLEANFRAME_PUBLIC_FONTS=1 npm run check:browser` | 421 retained CleanFrame browser checks passed, zero failures |
| `npm run check:stevie` | 11 scenarios passed, including all routes at 1080p, scaling at 4K, D-pad and focus return, modal keyboard, app and HDMI actions, preference reload and reset, Gallery favourites, fully offline file loading, synthetic Tizen delegation and failure states |
| `npm run check:public` | Public-source and reachable Git path checks passed. The local proprietary-font comparison was skipped because there were no local proprietary fonts |
| `npm run export:public` | Validated an unsigned public-font archive with both application entries and distribution notices |

The first StevieTVOS browser run found that returning from input details while HDMI sources refreshed temporarily removed the focus target. Refreshes now retain the last source list while discovery is pending. The end-to-end scenario verifies the fix. The retained CleanFrame browser suite reported zero regressions.

## Acceptance evidence

| WP01 area | Where to review |
| --- | --- |
| Application shell, layout, navigation and accessibility | [Screenshot index](wp01-screenshots/README.md) and the StevieTVOS browser suite |
| Installed apps, dock, HDMI selection, aliases, favourites and last input | Watch and Home browser scenarios and the retained adapter suite |
| Offline use, unavailable and failure states | Offline file browser scenario, injected discovery/launch/source failures, and provider unit tests |
| Gallery and connected module interfaces | Gallery query and favourite scenarios, Ambient viewer, connected section details and Integration settings |
| Persistence and recovery | Migration and failure unit tests, preference reload and explicitly confirmed reset, and in-widget CleanFrame handoff |
| Platform and provider boundaries, unsigned packaging and outstanding verification | [Architecture, contracts and hardware gates](WP01-ARCHITECTURE.md) |

No television was contacted. No package was signed or deployed, and no native Home or startup settings were changed.
