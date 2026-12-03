# WP02 validation

| Command or probe | Observed result |
| --- | --- |
| `npm run check` | ES5 lint, widget identity and resources, and synthetic Tizen device-adapter suite passed |
| `npm run check:core` | 7 core tests passed |
| `npm run check:connected` | 9 connected provider, catalogue, LRU, scheduler and native-transport tests passed. 6 bridge security contract tests passed |
| `npm run check:tools` | 15 tooling tests passed with a synthetic SDK |
| `CLEANFRAME_PUBLIC_FONTS=1 npm run check:browser` | 421 retained CleanFrame checks passed, zero failures |
| `npm run check:stevie` | 11 retained StevieTVOS browser scenarios passed |
| `npm run check:connected-browser` | 5 connected browser scenarios passed. Coverage includes rights and search, offline stale weather, imports, privacy, rotation, audio, pairing, origin rejection, companion review and disconnect |
| `npm run check:public` | Public-source and reachable-history checks passed. No local private fonts were present for the byte comparison |
| `npm run export:public` | Offline unsigned archive passed validation |
| Pinned Cleveland Museum of Art bulk CSV | SHA-256 matched the official Git LFS pointer. 68,979 records examined; 12,000 unique CC0 artwork references packaged as metadata |
| Live Cleveland image and Open-Meteo probes | Actual public JPEG access succeeded, including a 423,188-byte sample through the bridge’s HTTP client. Open-Meteo returned HTTP 200 and wildcard CORS for public test coordinates. Browser tests used controlled weather fixtures |
| Screenshots | 8 television captures at 1920 × 1080 and one companion capture at 430 × 900. [Review images](wp02-screenshots/README.md) |

Browser tests caught two import issues. A route refresh could remove the file picker while open, and ISO timestamps with fractional seconds were rejected. The picker now survives renders, and the parser accepts standard ISO timestamps with milliseconds and explicit offsets. The corrected browser scenarios passed.

[Implementation, setup and capability matrix](WP02-IMPLEMENTATION.md) records the remaining limits. The companion was tested locally, Home Assistant was tested at the contract boundary, and native Art Mode orchestration used synthetic transports. Live sports feeds, a household hub, TV pairing and physical TV behaviour were not verified. No television was contacted, no Samsung settings were changed, and no package was signed or deployed.
