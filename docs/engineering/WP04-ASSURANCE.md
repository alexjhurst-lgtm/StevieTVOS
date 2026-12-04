# StevieTVOS RC2 assurance and release notes

RC2 starts from 6a016a9 and retains WP01, WP02, RC1 and the CleanFrame ancestry. The acceptance rows below separate software evidence from the physical release gate.

| Area | RC2 evidence | Remaining gate |
| --- | --- | --- |
| Home, Watch and remote | Cinematic Home, quiet expanding rail, primary Watch action, app shelf, corrected Left navigation and focus recovery | Physical remote, couch readability, installed-app launch and HDMI/streaming return |
| Gallery | 12,000 rights-cleared records retained. Landscape discovery prioritises near-TV aspect and known 4K size. Larger inset artwork, matte, crop, source credits, same-work image fallback and foreground rotation | Image delivery sample does not certify every record. Decoder and cache behaviour need TV checks |
| Native Samsung Art Mode | Pinned samsungtvws methods reviewed. Upload journal records the prior catalogue. Reconciliation accepts one owner-reviewed new ID and writes only local state | Actual native upload, matte readback and standby remain unverified. Native scheduling, native Home replacement and automatic HDMI startup/return remain disabled |
| Today and Sports | Active summaries outrank setup. Stale forecast, authorised imports and timezone tests retained. Calendar recurrence is explicitly labelled as unexpanded | Live football depends on authorised provider access. Live golf is unavailable |
| Home Control | Confirmed allowlisted commands retain fresh capability checks and readback. Bridge serializes the write/readback sequence | Owner’s configured devices need testing. Secure camera and doorbell video remain unavailable |
| Memories and Ambient | Private photo/date/album paths and quota retained. Editorial scenery and auto-hiding viewer controls. Interaction wakes controls without activating a hidden button | Picker, EXIF, audio, standby and storage on the physical TV |
| Companion | Responsive editorial layout. User-revoked sessions clear local auth upon a 401, with no stale retry | Actual trusted local HTTPS handshake and signed-widget pairing |
| Architecture and security | Reuse the rail DOM, suppress inactive-provider redraws, retain bounded cache, preserve upstream attribution and optional network architecture. Audited stored preferences, auth, readback, art and deployment journals | SDK- and firmware-dependent behaviour is explicitly gated |
| Apple Silicon deployment | One uv/zsh entry point, offline dry-run, separate SDK identity, signed digest/identity checks, bounded private reconnect, verified inventory and full-ID launch, non-destructive fallback | Owner’s installed SDK, certificate profile, inventory format and TV are untested |

The highest-risk RC1 issues were accepting signature filenames without cryptographic verification, launching by package ID, and having no automated stop on an ambiguous upload or upgrade identity. RC2 verifies both signatures and inventory, uses the full app ID, and makes ambiguity a stop condition. Legal image access and device model checks are release guardrails, with conclusions scoped to the sources and fixtures actually checked.

[Design review](WP04-DESIGN.md) · [Installation and recovery](WP04-INSTALL.md) · [Visual evidence](wp04-evidence/README.md) · [Tests and measurements](WP04-VALIDATION.md)
