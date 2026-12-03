# Release candidate artwork audit

The RC selects **12,000 visual artworks** from two open collections. It contains records for 6,390 paintings, 2,124 photographs, 1,036 drawings and 2,450 prints. It excludes object classes such as coins, weapons, vessels and furniture, and support material such as title pages, bindings, fragments, frontispieces and verso-only views. Curation is based on museum metadata. It does not represent an individual visual review of all 12,000 works.

| Source | Entries | Source dimensions supplied | Source dimensions at least 3,840 × 2,160, including portrait orientation |
| --- | ---: | ---: | ---: |
| National Gallery of Art | 7,500 | 7,500 | 7,199 |
| Cleveland Museum of Art | 4,500 | Not supplied in the pinned CSV | Unclassified |
| Total | 12,000 | 7,500 | 7,199 |

The largest single-valued themes are classical painting (5,273), landscapes (2,637), photography (1,647), architecture (1,369) and botanical (597). Modern & contemporary (42) and Abstract (13) are thin areas. They receive priority when the source metadata supports those labels.

## Rights and curation

- The Cleveland snapshot at commit 53fcc39b0abb24920e605a323209c7249fe1de2e requires explicit per-record CC0 status and canonical web and print JPEG paths. The pipeline checks the official Git LFS digest, and carries attribution and source links. [Cleveland Open Access](https://www.clevelandart.org/open-access)
- The National Gallery snapshot at commit 52717a84e549447aeffc8b7b33521d59bd0f30cd joins CC0 object metadata to primary images individually marked openaccess=1. Open data terms alone do not license every object image. The image flag and official open-access image policy govern use. [Pinned open data](https://github.com/NationalGalleryOfArt/opendata/tree/52717a84e549447aeffc8b7b33521d59bd0f30cd) · [NGA image policy](https://www.nga.gov/artworks/free-images-and-open-access)
- Repeated object and image IDs and distinctive matching title/creator/date records are rejected. Generic names are insufficient for cross-collection deduplication. This process does not perform a perceptual image comparison.
- NGA display requests preserve aspect ratio within a 3,840-pixel bounding box. Cleveland requests the print JPEG with a web JPEG fallback. Dimensions vary with the original.
- Gallery supports thematic collections, favourites and recent-view history. Automatic matte fits portraits and works with unknown dimensions. Users can select matte or full bleed and choose fit, centre, top or bottom.
- Four-hour selection runs only in an active in-app viewer. It considers local time, artwork tone, recent history and the preferred-favourites setting. A paired bridge enables one-item prefetch into an 8–64 MiB session LRU. The unpaired browser controls its own HTTP cache. Offline, the metadata and bundled collection are still available.

## Live image sample

Twelve evenly spaced records per museum were sampled at both preview and large sizes. The audit parsed returned JPEG headers for size and recorded CORS.

| Source | Preview headers | Large headers | Large images meeting 4K dimensions above | CORS |
| --- | ---: | ---: | ---: | --- |
| Cleveland | 12/12 | 12/12 | 0/12 | 0/24 |
| National Gallery | 12/12 | 12/12 | 11/12 | 24/24 wildcard |

The 48 successful header probes do not certify all image links. Direct image display remains available for Cleveland. Its application-controlled byte cache requires the authenticated optional bridge. The bridge rejects unrecognised origins and URL shapes, response redirects, unexpected MIME types, and payloads over the configured upstream limit.

Rebuild with `python3 scripts/curate-release.py CMA_CSV NGA_OBJECTS_CSV NGA_IMAGES_CSV`. The script verifies the three pinned digests and prints the composition. Repeat the HTTP sample with `python3 -B scripts/sample-art.py`.
