# Product baseline — 1.0

Household-first, premium hybrid gallery and functional design, TV-first hosting, no ads or mandatory subscription. Target Samsung Frame LS03D, Tizen 9; other devices are not certified.

## Scope
- Home: contextual clock, date, HDMI primary action, gallery entry, configurable app dock; remote directional focus and back navigation.
- Watch: installed app discovery, launch, inputs, last-input preferences. HDMI1 startup and return from Art Mode are desired but capability-gated.
- Gallery: target 10,000+ rights-cleared catalogue entries, search, collections, favourites, bounded cache, native Art Mode where supported, adaptive four-hour rotation, mixed full-bleed and matte presentation. Never interrupt active viewing. Catalogue size is not a promise of local storage.
- Today: weather, opt-in calendars, reminders, briefing; clear stale/unavailable states.
- Sports: configurable teams and golf, licensed or permitted data sources.
- Home Control: opt-in supported lighting, heating and cameras; no unsolicited private camera feeds.
- Ambient and Memories: full-screen scenes and user-authorised photos; distinguish app display from native low-power Art Mode.
- Connect: companion configuration UI, authenticated pairing; optional local bridge where TV hosting is impossible.
- Settings: privacy, integrations, cache, accessibility, diagnostics, recovery.

## Acceptance
Remote-only navigation, usable offline launcher, no mandatory backend, real integrations clearly distinguished from demo data, no secrets in repo, signed package and rollback documented. Browser tests plus physical-device validation. Preserve streaming and native Art Mode. Unsupported capabilities must degrade gracefully.
