# WP02 Connected Intelligence

Built on the approved WP01 commit `efa1a3e`. The core launcher remains usable from its widget files offline. All external requests start only after someone enables a provider or enters a pairing code.

## Capabilities

| Surface | Working in WP02 | Boundary |
| --- | --- | --- |
| Gallery | 12,000 searchable, categorized Cleveland Museum of Art records with rights, creator, date, museum source, web image and print JPEG references. Paginated results, favourites, recent-view history, opt-in image requests, full bleed or matte presentation, and web-size fallback on a failed print image. | The museum returned JPEGs without a CORS header. Direct display uses the browser image loader. The optional local bridge enables an application-managed, byte-accounted image LRU with an 8–64 MiB quota. It is session-only. Browser-managed HTTP cache is independent. |
| In-app art rotation | Explicit foreground rotation for bundled scenes, local four-hour time slots, dark/light selection, bounded persisted history, no immediate repeats and pause controls. | Rotation runs only inside an active in-app viewer with focus and visibility. No background, HDMI, streaming or native Art Mode automation. |
| Native Art Mode | Transport contract and synthetic tests for upload, selection, readback, viewing guard, duplicate IDs, timeouts, storage limits and retry backoff. | Native transport is disabled. There is no verified public transport for all three operations on LS03D/Tizen 9. |
| Today | Opt-in Open-Meteo current conditions using approximate coordinates; authorised local iCalendar import, local reminders, privacy redaction, briefing and dated stale forecast while offline. | Forecast cache lives in memory and expires after 24 hours. Calendar export is a session snapshot. Recurrences and custom VTIMEZONE definitions are not expanded. |
| Sports | Import licensed or household-owned schedule and score snapshots, select a team, show/hide golf and display event times in the device timezone. | Live scores require a separately licensed feed. The interface labels the source and timestamp of each imported snapshot. |
| Home Control | Read-only Home Assistant adapter via optional bridge, explicit pairing and source allowlist for lighting, heating and camera discovery. | Camera state/stream data, device writes and consequential commands are unavailable. A configured household hub has not been tested. |
| Ambient | Four bundled scenes, full-screen presentation, pause/resume rotation and opt-in local audio with a mute control. | Runs while StevieTVOS is visible. The display stays in normal app mode. |
| Memories | Explicit local JPEG/PNG/WebP import, album naming, local-file date filtering, no previews on route overview, hidden names by default, full-screen viewing and session removal. | One album per session replaces the previous album. Dates reflect file modification metadata. Tizen file-picker availability and access to a TV photo store remain hardware gates. |
| Connect | Responsive companion, single-use pairing codes, revocable session tokens, narrowly scoped display-preference staging and explicit review on the screen. | The optional bridge binds to loopback and works between browser tabs on the same computer. A packaged TV widget cannot access it through a cross-origin or public LAN endpoint. |

## Catalogue provenance and reproduction

The imported museum data comes from the Cleveland Museum of Art Open Access repository at `53fcc39b0abb24920e605a323209c7249fe1de2e`. The official CSV Git LFS object is 131,710,476 bytes with SHA-256 `9bd1a3cc2d627e5e0592a2aae18a058c8c8a4997e1de39459f5aa3c96eff60e1`. Ingestion verified the digest and examined 68,979 records. Of these, 42,637 were marked CC0, and 41,869 unique records met the identifier, title and web-JPEG requirements. The deterministic first 12,000 qualifying records are shipped as 1.2 MiB of lazily loaded metadata. All 12,000 include a museum print-JPEG reference. Print dimensions vary. WP02 does not claim every print exceeds 4K.

| Curated category | Count |
| --- | ---: |
| Paintings | 426 |
| Drawings | 309 |
| Prints | 4,103 |
| Photography | 2 |
| Textiles | 888 |
| Objects | 6,272 |

The app bundles no new full-resolution museum images. The delivery screenshots use separately downloaded public museum JPEGs. The ingest script selects only explicitly CC0 records, validates and deduplicates accession and object IDs, attributes the museum, and normalizes fields. To reproduce, save the pinned [official LFS CSV](https://media.githubusercontent.com/media/ClevelandMuseumArt/openaccess/53fcc39b0abb24920e605a323209c7249fe1de2e/data.csv) locally and run `python3 scripts/ingest-cma.py PATH_TO_CSV`.

The Met's Open Access policy and Cleveland's terms were reachable. The tested Met API search returned HTTP 410. Chicago's official API/documentation and Cleveland's query API returned HTTP 403 in this environment. Those results are environment observations, not permanent service status. Cleveland's official bulk export succeeded. The first web and print JPEGs returned HTTP 200 without CORS. Actual source JPEGs were retrieved for screenshot review. [Cleveland dataset and terms](https://github.com/ClevelandMuseumArt/openaccess) · [Cleveland Open Access](https://www.clevelandart.org/open-access) · [Met Open Access](https://www.metmuseum.org/about-the-met/policies-and-documents/open-access) · [Art Institute API](https://api.artic.edu/docs/)

## Provider contracts and permissions

- Gallery reads `{search, category, cursor, limit, ids}` and returns `{items, total, nextCursor}` in the WP01 envelope. The normalized items expose ID, CC0 rights, title, creator, date, collection, source, web image and optional high-resolution URL. The browser requests the image only after the owner enables Museum images and visits the collection. The Tizen manifest permits only the weather and museum origins.
- Lifestyle providers return `{status, data: {sections, rows, photos}, message, updatedAt}`. Rows are structured `{title, detail}` data for the currently selected section. Offline and stale weather status are explicit. Coordinates are rounded to one decimal before storage or transmission to Open-Meteo. The tested public weather endpoint returned HTTP 200 with `Access-Control-Allow-Origin: *`. The route credits Open-Meteo, whose free API is for noncommercial use. [Provider terms](https://github.com/open-meteo/open-meteo#features)
- Sports accepts a local, permitted JSON file of up to 512 KiB and 300 event rows. `version` is 1. `source` and an ISO 8601 `updatedAt` with an explicit offset are required. Each event needs a unique `id`, a `kind` of `team` or `golf`, a `title`, and an ISO 8601 `startsAt` with an explicit offset. Optional `team`, `status` and `score` fields are strings. Multiple exact team names can be separated by commas or semicolons. Imported values are source data and not verified scores. The interface marks snapshots older than 24 hours as stale.
- Native Art Mode transport methods are `upload(artwork, idempotencyKey)`, `select(nativeId)` and `readback()`. A future implementation must honour the stable upload idempotency key after ambiguous timeouts. The orchestration checks that viewing state is positively idle before every operation, verifies readback, and backs off after errors. No production transport is registered.
- Preference schema 2 migrates schema 0 and 1 without overwriting CleanFrame state. Local reminder text and approximate coordinates reside in widget preferences. Redaction is a screen privacy control, not encryption. Pairing tokens, calendars, photo blobs, sports snapshots and weather readings are session-only. Clear caches and Disconnect controls are in Settings, with a confirmed reset under Recovery.

## Optional companion and Home Assistant setup

The signed Tizen web widget can consume the bundled files and documented platform APIs. There is no verified path in this widget to host a private inbound HTTP server, or to authenticate a TV widget against an arbitrary LAN listener. WP02 therefore uses a same-origin browser-only bridge without exposing a TV endpoint.

Run `npm run dev:bridge` on your own computer. It binds to loopback on port 4797 and prints separate one-use eight-digit codes for the screen and companion. Open `http://127.0.0.1:4797/` in the screen tab and `http://127.0.0.1:4797/home/companion.html` in a second tab. In Connect, enter the screen code. Use the companion code on the companion page. To use staged changes, select **Review companion preferences** in Connect and confirm on the screen.

Pairing codes expire in 10 minutes and bearer sessions expire in 30 minutes. Tokens live in memory and are cleared on disconnect. Origin and Host checks apply to the loopback application. API routes enforce role and rate limits. The companion can stage only layout, motion, clock, contrast and matte preferences. The screen can review those preferences, read allowlisted Home Assistant state, or retrieve validated Cleveland JPEGs. The proxy rejects arbitrary endpoints and redirects and caps JPEG reads at 12 MiB. The app does not publish, discover across the LAN, or forward a socket. Keep the binding local.

For read-only Home Assistant discovery, inject these values locally from a private launcher or secret manager before starting the bridge:

| Environment variable | Value |
| --- | --- |
| `STEVIE_HA_ORIGIN` | Owner-approved Home Assistant HTTPS origin, or a loopback HTTP origin |
| `STEVIE_HA_TOKEN` | A dedicated least-privilege Home Assistant account token. Kept in the bridge process environment |
| `STEVIE_HA_ALLOWLIST` | A comma-separated list of up to 12 explicit `light`, `climate` or `camera` entity IDs |

Only read-only `GET /api/states/{entity_id}` requests are issued for the allowlist. Cameras return a presence label, never a stream URL or image. There are no device command endpoints. An unavailable entity is labelled separately. No Home Assistant credentials or entity IDs are required for the launcher, preview or tests.

## Rollback and open gates

WP01's original CleanFrame recovery entry remains available. With no network opt-in and no bridge, entertainment and bundled scenes run locally. Reverting to a separately approved known-good app should use the established widget identity and SDK recovery process. See [WP01 architecture and rollback](WP01-ARCHITECTURE.md).

Before a TV release, verify a signed owner-approved build on the LS03D/Tizen 9 with the physical remote, HDMI and streaming, standby, file selection, outbound origin policy, image decoding and memory. Check native Art Mode separately for upload, selection, readback and suspend behavior before enabling any native transport. A licensed sports data provider and an authenticated TV-to-companion transport remain unconfigured. No TV access, native writes, signing or deployment took place in WP02.
