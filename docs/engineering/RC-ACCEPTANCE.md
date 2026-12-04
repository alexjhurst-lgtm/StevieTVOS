# StevieTVOS 1.0 RC acceptance

The candidate preserves upstream CleanFrame v0.7.0 history, attribution and recovery. WP01 efa1a3e and WP02 b1203f4 are ancestors of this release. The release PR is stacked on WP02 while the earlier PRs are open. Preserve that ancestry with merge commits when integrating the stack.

## Completion matrix

| Feature | Classification | Evidence or boundary |
| --- | --- | --- |
| Ten-route shell, keyboard/D-pad navigation, Back and focus restoration, high contrast, reduced motion, 1080p and 4K | Implemented and verified | Browser coverage and captures. Physical remote and couch-distance readability remain in the hardware session |
| Driver-level app discovery/launch, editable streaming dock, HDMI aliases and selection, HDMI1 Home action, last-used input | Implemented but awaiting hardware validation | Retained adapters and synthetic Tizen flows passed. Visible streaming and actual HDMI return remain open |
| Automatic HDMI1 startup or return from native Art Mode | Blocked by platform limitations | Source switching is explicit while the widget is active. No verified boot or native Art Mode return hook |
| Replacement native Home or system startup writes | Not implemented | Requires separate owner authorisation and verified recovery |
| Curated catalogue, source rights and attribution, discovery, pagination, favourites and recent history | Implemented and verified | 12,000 CC0 records from Cleveland and NGA, with a documented delivery sample |
| Adaptive in-app four-hour rotation, automatic matte, full bleed, fit and crop | Implemented and verified | DST, stale state, persistence and foreground gates tested. Physical display quality remains open |
| Application-managed image quota and prefetch | Requires optional external integration | Authenticated bridge supports byte-accounted session caching. Offline bundled images and metadata need no bridge |
| Native Art API catalogue, select and readback, JPEG upload and matte | Implemented but awaiting hardware validation | Owner-local tool, guarded writes and synthetic tests. Prior owner observations on selection are distinct from this release’s evidence |
| Native background artwork scheduling | Blocked by platform limitations | Owner reported custom 240-minute slideshow error -7. Suspension and playback awareness are unverified |
| Opt-in current weather, forecast and dated stale state | Implemented and verified | Live public endpoint verified and browser forecasts tested with controlled responses |
| Persistent reminders, briefing toggle, redaction and iCalendar import | Implemented and verified | Validated versioned preferences and browser tests |
| Authorised subscribed calendar feed | Requires optional external integration | Private HTTPS iCalendar URL via paired bridge. Read-only, bounded and redacted by default |
| Sports snapshots, team and golf filtering, explicit score and fixture times | Implemented and verified | Import scenario uses a synthetic, labelled source |
| Live football fixture/result feed | Requires optional external integration | Owner-authorised football-data.org access and competition plan. Contract tested with controlled responses |
| Live golf leaderboard | Not implemented | Dated permitted snapshots are supported. No licensed live golf provider is configured |
| Home Assistant lighting and active climate preset controls | Requires optional external integration | Dedicated credentials, read/write allowlists, explicit UI confirmation, fresh capability check and state readback. No household commands from Cloud |
| Camera and doorbell viewing | Not implemented | Discovery only. Secure stream consent, privacy and authenticated playback remain open |
| Memories albums, photo date selection, consented persistence and slideshow | Implemented and verified | IndexedDB and deletion tested in Chromium, with bounded JPEG original-date parsing and a file-date fallback. Tizen photo access and quota behavior remain open |
| Ambient selection, audio, transitions and rotation control | Implemented and verified | Eight bundled scenes and opt-in normal-screen audio. Native low-power Art Mode is a separate flow |
| Browser companion pairing, artwork, dock, display, permissions and diagnostics | Implemented and verified | Tested on loopback with separate role tokens and mobile layout. Private HTTPS mode requires local setup |
| Packaged TV-to-companion connectivity | Implemented but awaiting hardware validation | Optional exact HTTPS origin compiled locally and explicitly paired file-origin screen role. Requires trusted TV TLS and actual Tizen CORS behavior |
| Deterministic unsigned package and audits | Implemented and verified | Repeated archive comparison; dependencies, source and reachable history checked |
| Official SDK preflight, signing, install, diagnose and rollback | Implemented but awaiting hardware validation | Offline/fake SDK tests only. Keep existing CleanFrame installed during the owner session |

## Consolidated owner validation session

Preflight and installation follow the [local operations guide](RC-OPERATIONS.md). Record outcomes without device addresses, certificate details, private screenshots or household data. Stop on a safety failure and return to the known-good CleanFrame installation.

| Gate | Session action and pass criterion |
| --- | --- |
| Independent package and fallback | Confirm model/firmware/Art API, sign and install the separate candidate identity, launch visually, then demonstrate the existing CleanFrame still opens |
| Remote and display | Use only the physical D-pad, OK, Back and remote to exercise all ten routes, settings, modal keyboard, crop and matte. Confirm no focus traps, clear focus, couch readability and no clipped text |
| Entertainment | Open Netflix and a second streaming app, return, choose HDMI1 and another connected input, then try a no-signal input. Confirm correct visible destination, failure handling and saved last input. Startup and native Home values stay unchanged |
| Offline and stability | Disconnect networking, reopen the launcher and local gallery, rotate bundled scenes, exercise photo limits and navigation. Check standby, resume and manually inspect frame pacing, thermal behaviour and memory using supported SDK diagnostics |
| No interruption | Leave streaming and HDMI active without triggering a widget action. Confirm there is no automatic source or artwork change. Verify no foreground app timer is assumed to run through native Art Mode or suspend |
| Native Art Mode | Enter through Samsung’s normal flow. Read the catalogue and current artwork, select one existing known item and confirm both screen and readback. In a separate authorised trial try a single approved JPEG upload, then a separately confirmed selection and advertised matte. If upload is ambiguous, stop and reconcile before any retry |
| Pairing and optional providers | Use trusted owner-local HTTPS, exact origin, and the independently configured widget. Check TLS acceptance, one-use codes, expiry/revocation, screen review, denied operations, and specific opted-in providers. Test home commands only with affected household agreement |
| Recovery | Use in-widget CleanFrame recovery and official CLI launch of the installed fallback. If a known-good independent build exists, verify its identity before rollback installation |

Do not promote the release or create a release tag until the owner accepts the hardware results. The branch is a release candidate for that session.

## Architecture and production boundaries

The widget remains static ES5 HTML, JavaScript and CSS. The Tizen adapter uses supported device methods and a separate browser simulator. The shell owns focus, privacy prompts and foreground media. Catalogue snapshots load lazily and request only visible selections and one optional next artwork. The paired LRU bounds network images by actual bytes. Photo storage uses a separate opt-in IndexedDB vault limited to four albums, 48 photos, 48 MiB total, and 8 MiB per import. Version 3 preferences migrate versions 0–2 without modifying CleanFrame keys. Session provider data and tokens are not stored in widget preferences.

The bridge enforces role, TTL, origin/Host checks, rate limits, per-operation allowlists, bounded JSON, and fixed or owner-configured upstream URLs without redirects. The HTTPS TV exception is opt-in to the opaque file origin, uses no cookies, requires one-use screen pairing, and exposes no companion-role mutation. Do not treat an opaque origin as a device identity. Native Art tools are isolated to the explicit owner-local invocation. No provider is required to run the launcher.

[Twelve-thousand-record artwork audit](RC-ARTWORK.md) · [Local operations and rollback](RC-OPERATIONS.md) · [Validation and metrics](RC-VALIDATION.md) · [Screenshots](rc-screenshots/README.md)
