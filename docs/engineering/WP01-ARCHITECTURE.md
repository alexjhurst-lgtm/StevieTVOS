# WP01 core architecture

StevieTVOS runs from `app/stevie.html`, the widget content entry. The runtime uses local HTML, CSS and ES5 JavaScript with Geist and Newsreader bundled under the SIL Open Font License. There are no new runtime dependencies or remote asset requests. The browser preview is a development server bound to loopback. A packaged instance opens its bundled files directly.

| Component | Responsibility |
| --- | --- |
| `stevie/shell.js` and `stevie/routes.js` | Render the rail and route outlet, retain route and overlay history, coordinate async requests, and restore focus by control ID |
| `stevie/focus.js` and `stevie/ui.js` | Directional focus and reusable semantic controls, status blocks, cards and action rows |
| `stevie/tokens.css` and `stevie/shell.css` | Forest and warm ivory palette, local typography, focus contrast, 16:9 viewport scaling and reduced motion |
| `stevie/entertainment.js`, `gallery.js`, `integrations.js`, `settings.js` | Route content and user actions |
| `stevie/platform.js` and `stevie/capabilities.js` | Select the simulator or native platform, expose read-only capability diagnostics and delegate native operations to the upstream `FrameDevice` adapter |
| `stevie/providers.js` | Asynchronous provider boundary, bundled photo provider, integration availability and error normalization |
| `stevie/state.js` | Validate, migrate, commit and reset local preferences |

## Navigation and entertainment

Left from the first content column returns to the active rail item. Right from the rail enters the page and OK opens the focused control. Back closes an overlay, cancels a pending app action, or returns to the invoking control. The rail establishes a new branch rooted at Home. The on-screen keyboard handles input names and Gallery search with the D-pad. Escape, Enter and arrow keys mirror the remote in the browser. Keyboard Tab remains available and stays inside a modal while it is open.

Installed apps and HDMI inputs come from `FrameDevice.apps` and `FrameDevice.sources` on a packaged file origin with Tizen present. HTTP preview always uses fixtures. `FrameDevice.launchApp` launches installed app IDs, and `FrameDevice.setSource` revalidates the selected port, requests that source, and opens the TV viewer. An input is remembered after the adapter confirms success. Watch displays connected, active and no-signal states reported by the adapter. In-progress completions from previous routes are ignored. Leaving a route cancels pending source work where the adapter can still cancel it. An already-issued Samsung call may still complete.

The Home action defaults to HDMI 1. Entertainment settings can use the last successful input as the Home action. The HDMI startup setting is a saved request with no native side effect. Launch, discovery and switching support on hardware remain unverified even when their API methods exist.

The simulator supplies explicit fixture labels and models HDMI selection and installed-app opening in memory. To check errors, add `?simulateFailure=apps,sources,launch,input` to `/home/stevie.html` and include the operations you want to fail. Reopening the page without the query restores normal fixtures.

## Provider contracts

Providers implement `read(query): Promise<Result<T>>`. The shell asks for an initial page, discards superseded replies, and reports loading while a request is pending. The wrapper skips calls to a provider marked `network: true` when the OS reports offline. It translates rejected calls and unrecognized result statuses into errors. Network providers should handle transport timeouts, aborts, validation and permitted caching internally. No network provider is registered in WP01.

```ts
type Query = { search: string; cursor: string | null; limit: number };
type ResultStatus = 'ready' | 'empty' | 'offline' | 'unavailable' | 'error' | 'stale';
type Result<T> = {
  status: ResultStatus;
  data: T | null;
  message: string;         // Safe for display to the household.
  updatedAt: string | null; // ISO 8601 timestamp when meaningful.
};
type Provider<T> = { network?: boolean; read(query: Query): Promise<Result<T>> };
type Artwork = {
  id: string;
  title: string;
  image: string;
  thumbnail: string;
  collection: string;
  rights: string;
  credit: string;
  source: string;
};
type GalleryPage = { items: Artwork[]; nextCursor: string | null };
type SectionSummary<Key extends string> = { sections: Partial<Record<Key, string>> };
type Today = SectionSummary<'Weather' | 'Calendar' | 'Reminders' | 'Briefing'>;
type Sports = SectionSummary<'Teams' | 'Golf'>;
type HomeControl = SectionSummary<'Lighting' | 'Heating' | 'Cameras'>;
type Memories = SectionSummary<'Albums' | 'On this day'>;
type Connect = SectionSummary<'Pairing' | 'Permissions'>;
```

Gallery uses `Provider<GalleryPage>`. Search and cursor are applied to 15 bundled photos, which fit in one UI page. Gallery favourites are local IDs and have their own unfiltered provider view. Ambient uses `Provider<Artwork[]>` and offers four bundled scenes for explicit in-app display. Full-screen display uses a contained image and leaves via Back, with no native Art Mode call or timed rotation. Photo attribution is checked against the [upstream source register](../asset-sources.md).

Today, Sports, Home Control, Memories and Connect use their respective read-only section summaries. Their cards open section details and link to integration status in Settings. WP01 providers return `unavailable` with a specific explanation for each module. Future WP02 providers can add domain models behind these summaries and introduce explicit command contracts for authorised actions. The shell has no pairing endpoint or transport. It keeps the current response for each provider in memory and uses local bundled images. Persistent provider caches, image quotas, art scheduling and standby behavior belong to WP02 and device validation.

## Preferences and privacy

`stevietvos.preferences` holds a version 1 envelope with validated display preferences, local app IDs, HDMI aliases and favourites, the last successful input, startup intent, and Gallery favourite IDs. A version 0 envelope or unversioned object migrates on read and is rewritten on the next successful change. Corrupt data falls back to defaults. A future version is preserved and read-only until the user confirms reset. Failed writes preserve the previous effective state. CleanFrame keys are independent and are neither imported nor reset automatically, so the retained launcher can reuse its own preferences.

No credentials, connection tokens, photos, household provider payloads or device addresses are written to `localStorage`. Widget storage is neither an encrypted key store nor an isolation boundary against scripts in the widget. Connected releases need platform-supported secret storage or a separately authenticated service where necessary. Prefer permission-scoped credentials and keep any SDK signing credentials in local configuration outside tracked source.

## Packaging and rollback

The existing manifest identity and SDK workflow are retained. Only the content entry and display name changed. The upstream archive filenames remain for tooling compatibility. The public export is an offline unsigned widget and includes the licence and third-party notices. App identity overrides still apply only to the staged manifest. For a separately authorised hardware session, create a separate SDK-generated identity, select it with the ignored `.local/signing.json` template, and follow the [official-tool signing workflow](../development.md#local-tv-tools-and-signing). Keep the existing CleanFrame installation and known-good source revision available until hardware acceptance.

Open **Settings → Recovery → Open CleanFrame** for an in-widget rollback for the current session. It loads the unchanged CleanFrame entry and its own preferences. On an independent preview use `/home/`. To resume StevieTVOS, relaunch its widget or revisit the preview root. A later package rollback should use the owner-approved known-good build and its matching identity and certificate. No signing, installation, app removal or native Samsung settings changes are included in WP01.

## Hardware acceptance still open

- On the LS03D with Tizen 9, verify launch, frame pacing and readability at the living-room viewing distance. Validate D-pad, OK, Back, long presses and focus restoration on the physical remote.
- Verify discovery and actual launch of Netflix and a second installed app, then normal return from both.
- Test HDMI source enumeration, connected and no-signal inputs, failed selection and return from the Samsung viewer. Confirm that setting startup intent leaves native startup unchanged.
- Enter and exit native Art Mode through the existing Samsung flow. Confirm StevieTVOS leaves ongoing HDMI and streaming playback alone. Validate standby, relaunch, local preferences and rollback without assuming background execution.
- Leave native Home routing, Art Mode upload and background scheduling gated pending a separately authorised hardware review.
