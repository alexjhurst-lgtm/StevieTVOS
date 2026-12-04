# Third-party notices

The root MIT licence covers CleanFrame's original code and documentation. Third-party material retains the terms below. Keep these notices and the adjacent licence texts when sharing source or a build.

## Fonts

| Material | Terms and source record |
| --- | --- |
| Manrope | SIL Open Font License 1.1; `app/assets/manrope-OFL.txt` |
| Geist and Newsreader | SIL Open Font License 1.1; licences beside the files in `app/assets/fonts/`, with exact sources and hashes in `app/assets/fonts/SOURCES.json` |
| Optional PP Neue Montreal, PP Mori and PP Pangram Sans | Proprietary. Binaries stay in ignored `.local/` storage and are excluded from Git and public exports. The optional local overlay requires the user's own permission to use and embed those files. |

The public app uses Manrope, Geist and Newsreader. A personal widget containing proprietary fonts must stay private. See [Pangram's licensing information](https://pangrampangram.com/pages/eula).

## Icons and trademarks

| Material | Provenance and terms |
| --- | --- |
| Simple Icons service marks | CC0; exact revisions and adaptations in `app/assets/icons/SOURCES.json` and `ADDITIONAL-SOURCES.json`. The CC0 text is retained beside the icons. |
| Disney+, ABC and SBS marks | [Custom Brand Icons](https://github.com/elax46/custom-brand-icons), MIT. The retained licence is `app/assets/icons/CUSTOM-BRAND-ICONS-LICENSE.txt`. ABC and SBS sources were replaced during the public-source review. Exact revisions, source files and extraction/recolour notes are in `SOURCES.json`. |
| Art, apps, settings and home outlines | Original CleanFrame drawings, covered by the project's MIT licence. |

Brand marks identify services. Their owners retain trademark rights; this project claims no endorsement or affiliation. The older Australian TV icon archive's GPL text is retained for historical provenance only; no current icon uses that archive.

## Photographs and derived materials

The fifteen photo pages were individually checked on 20 October 2026. Each displayed its credited author and free use under the [Unsplash License](https://unsplash.com/license). The [asset source register](docs/asset-sources.md) links every page. Runtime paths are in `app/assets/wallpapers/SOURCES.json`.

Photographers retain their rights. Wallpapers, thumbnails, panel backgrounds and material fields derive from the credited photographs and retain their terms. The Unsplash licence permits copying, modification and distribution subject to its restrictions, including on selling unmodified images and building a competing image service.

## Development dependencies and exports

Development dependencies retain the licences in their npm packages. They are not copied into the TV JavaScript runtime.

`npm run export:public` excludes private fonts and includes this notice and the root MIT licence. Preserve the included font and icon licence texts. Review [public release preparation](docs/public-release.md) before publishing a repository or download.

## WP02 open data

| Material | Terms and source |
| --- | --- |
| Cleveland Museum of Art catalogue and linked images | Only records marked CC0 by the museum enter the normalized catalogue. Attribution and source links remain in the interface. The local file contains derived metadata only. [Museum Open Access](https://www.clevelandart.org/open-access) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Optional forecast from Open-Meteo | Data attributed on the Weather route under CC BY 4.0. The public endpoint is used for opt-in, noncommercial household access. [Open-Meteo API](https://github.com/open-meteo/open-meteo) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Ambient sound | `app/assets/ambient/forest-air.wav` is original generated filtered noise, distributed under the project licence. |

## StevieTVOS 1.0 release candidate additions

- **National Gallery of Art.** The normalized catalogue joins the Gallery’s CC0 object data with primary images individually marked for open access. Each item links to the artwork and credits the Gallery and artist. Preview and display URLs use the official IIIF service. [Open data](https://github.com/NationalGalleryOfArt/opendata) · [Open access images](https://www.nga.gov/artworks/free-images-and-open-access)
- **football-data.org.** An optional bridge retrieves an owner-authorised football feed under that provider’s plan terms. Fixtures retain provider attribution and freshness. API credentials and cached data are outside the widget and Git. [Terms and plan details](https://www.football-data.org/pricing)
- **samsungtvws.** The optional owner-local Art API tool uses a separately installed MIT-licensed library. Its code and dependencies are not bundled in the signed widget. [Upstream project](https://github.com/xchwarze/samsung-tv-ws-api)

## StevieTVOS 1.0 release candidate additions

- **National Gallery of Art.** Normalized object metadata is CC0. Images are eligible only when the primary image is individually marked for open access. The interface links to the artwork and credits the Gallery and artist. [Open data](https://github.com/NationalGalleryOfArt/opendata) · [Open access image policy](https://www.nga.gov/artworks/free-images-and-open-access)
- **football-data.org.** The optional bridge retrieves owner-authorised data under the selected provider plan. Fixtures retain attribution and freshness. Credentials and cached provider data stay outside the widget and Git. [Provider plans](https://www.football-data.org/pricing)
- **samsungtvws.** The optional owner-local Art API tool uses a separately installed MIT-licensed library and does not bundle it in the widget. [Upstream project](https://github.com/xchwarze/samsung-tv-ws-api)

## RC3 entertainment presentation

RC3 reuses the bundled streaming marks listed in the [icon source register](app/assets/icons/SOURCES.json) and its [additional sources](app/assets/icons/ADDITIONAL-SOURCES.json). Sky, BBC iPlayer and ITVX are identified by local monochrome typographic treatments, and the application does not imply affiliation or availability on a particular device. The monochrome navigation and input pictograms are original. The regraded Home crops derive from Cristina Gottardi’s already credited Sunlit ridges photograph. [Photo credit](app/assets/PHOTO-CREDIT.md)

## RC3 cinematic backdrops

The Home backdrop is derived from Alessandro Sacchi’s *Seceda mountains at dusk*, a CC0 photograph. The other plates are original generated photographic treatments. Credits, output rights and the preparation recipe are in the [backdrop source register](app/assets/stevie/scenes/SOURCES.md).
