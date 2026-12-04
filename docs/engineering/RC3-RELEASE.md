# StevieTVOS 1.0.0-rc.3

RC3 is an entertainment-first visual candidate for owner review. The approved RC2 app, installer and built-in CleanFrame recovery remain in its ancestry. The widget manifest retains its existing numeric version format and the public candidate package identifies itself as 1.0.0-rc.3. No SDK signing, installer upgrade, native Settings changes or production tag are part of this candidate review.

## Owner visual review

- Home puts Watch Sky and Gallery beside the retained credited photograph. An eight-slot charcoal dock uses services recognised from installed app metadata and permitted local assets, with a neutral app-grid icon for unknown services. Browser mode uses labelled Netflix, HBO Max, Disney+, Prime Video, Apple TV, YouTube, BBC iPlayer and ITVX fixtures.
- Entertainment opens HDMI sources directly. The HDMI 1 default is Sky. Entertainment settings holds aliases, device icon selection, pinning, manual discovery and the configurable Home dock. Previously saved aliases and last-input preferences still take precedence where applicable.
- Today shows current conditions, feels-like, high and low, rain and wind, six hours and up to five days of forecasts, agenda and reminders. Its independent settings page keeps configuration away from daily content. The browser-only `?demo=1` view uses labelled sample data. Standard mode requires opt-in weather and an authorised calendar or import.
- Sports remains available from Settings and returns to the rail when enabled with a favourite team. The app retains legacy settings and parsers and defers fixtures, results, leaderboards, live football, live golf and UK TV listings. RC3 adds no paid providers.
- Gallery, artwork credits and catalogue, Ambient, Memories, the companion bridge, household opt-ins and recovery retain the existing functional boundaries.

[Visual evidence at 1080p and 4K](rc3-evidence/README.md) · [Performance and verification](RC3-VALIDATION.md)

## Installation after acceptance and integration

Wait for explicit owner visual approval and successful CI on the integrated merge. Use the full approved integration SHA published with that merge for `pin` below. The placeholder deliberately cannot install an unpinned checkout. Keep the RC2 and CleanFrame checkouts untouched. This checkout keeps its own installer journal and generates an independent StevieTVOS identity by default. Confirm a distinct identity from CleanFrame in preflight. The owner’s `CleanFrame` SDK profile supplies the existing certificates.

```zsh
zsh -fc '
set -eu
pin=APPROVED_INTEGRATED_RC3_COMMIT
[[ "${#pin}" -eq 40 && "$pin" != *[^0-9a-f]* ]] ||
  { print -u2 "Use the exact approved RC3 integration commit."; exit 1; }
repo=https://github.com/alexjhurst-lgtm/StevieTVOS.git
dir="$HOME/Library/Application Support/StevieTVOS/rc3"
if [[ ! -d "$dir/.git" ]]; then
  mkdir -p "${dir:h}"
  git clone --no-checkout -- "$repo" "$dir"
  git -C "$dir" merge-base --is-ancestor "$pin" refs/remotes/origin/main
  git -C "$dir" -c core.hooksPath=/dev/null checkout --detach "$pin"
fi
cd "$dir"
[[ "$(git remote get-url origin)" == "$repo" && "$(git rev-parse HEAD)" == "$pin" &&
   -z "$(git status --porcelain --untracked-files=all)" ]] ||
  { print -u2 "RC3 checkout has the wrong origin, revision or local changes."; exit 1; }
git merge-base --is-ancestor "$pin" refs/remotes/origin/main
git fsck --strict --no-reflogs --no-dangling "$pin"
exec env STEVIE_TIZEN_PROFILE=CleanFrame ./scripts/install-stevietvos.zsh --reconnect
'
```

For recovery from that verified checkout, run the following and approve **ROLLBACK**. The workflow rechecks the target and launches the independent, installed CleanFrame fallback by its verified ID.

```zsh
cd "$HOME/Library/Application Support/StevieTVOS/rc3" && ./scripts/install-stevietvos.zsh --rollback --reconnect
```

The installer uses macOS/zsh, the existing uv Python 3.12, Node 22+, the Samsung Tizen SDK and its existing certificates and SDB connection. Keep the TV idle at approval. Physical 4K responsiveness, certificate acceptance, TV app launch, HDMI return, Art Mode upload and matte readback, private HTTPS pairing, and standby behaviour remain hardware gates. Native background scheduling, automatic HDMI startup and native Home replacement remain disabled.

[Installer, diagnostics and rollback](WP04-INSTALL.md) · [Physical hardware checklist](RC-ACCEPTANCE.md)

## Cinematic visual follow-up

The route surfaces still use warm-white marks, monochrome controls and charcoal tiles. Full-bleed plates restore colour and atmosphere behind those surfaces, from the CC0 Seceda photograph on Home to the cinema, museum, lake, living room, coastal and charcoal architectural scenes. Today selects a pregraded sky from provider conditions and day/night. Its default cloudscape is illustrative. Memories supports an explicitly enabled local album background and falls back to the coast when an album is unavailable. [Visual review and source rights](rc3-evidence/cinematic/README.md)

The cinematic update remains on PR #6 for owner approval. Installation, merge and physical checks remain deferred.
