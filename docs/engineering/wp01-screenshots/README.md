# WP01 interface screenshots

Captured in public-font Chromium at 1920 × 1080 from the browser simulator. The keyboard focus ring is visible in each capture. App and HDMI names in simulator views are fixtures. Connected modules show their actual WP01 availability.

| Main route | Additional states |
| --- | --- |
| [Home](home.jpg) | Default HDMI action, app dock and household shortcuts |
| [Watch](watch.jpg) | [Favourite and last input](watch-customised.jpg), [input alias keyboard](input-keyboard.jpg), [dock editing](edit-dock.jpg), [adapter failure](watch-failure.jpg) |
| [Gallery](gallery.jpg) | [Photograph details](gallery-detail.jpg), [full-screen display](gallery-viewer.jpg) |
| [Today](today.jpg) | Weather, calendars, reminders and briefing availability |
| [Sports](sports.jpg) | Teams and golf availability |
| [Home Control](homeControl.jpg) | Lighting, heating and camera availability |
| [Ambient](ambient.jpg) | Bundled full-screen scenes |
| [Memories](memories.jpg) | Authorised photo-source availability |
| [Connect](connect.jpg) | Companion pairing and permission availability |
| [Settings](settings.jpg) | [Layout](settings-layout.jpg), [Accessibility](settings-accessibility.jpg), [Entertainment](settings-entertainment.jpg), [Privacy](settings-privacy.jpg), [Integrations](settings-integrations.jpg), [Diagnostics](settings-diagnostics.jpg), [Recovery](settings-recovery.jpg) |

To regenerate the captures, run:

```sh
STEVIE_SCREENSHOTS="$PWD/docs/engineering/wp01-screenshots" npm run check:stevie
```
