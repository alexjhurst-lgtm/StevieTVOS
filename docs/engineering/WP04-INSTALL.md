# RC2 local installation and recovery

This workflow targets Apple Silicon, zsh, an existing uv-managed Python 3.12, Node 22 or later, Tizen Studio with the Samsung TV extension, and the existing public Samsung signing profile and SDB connection. It uses system OpenSSL and xmllint. It installs no prerequisites, uses no administrator privileges and performs no silent downloads.

From the repository root:

```zsh
./scripts/install-stevietvos.zsh --dry-run
./scripts/install-stevietvos.zsh
```

Dry-run checks the installed runtime versions, source, manifest and unsigned archive without SDK signing or device access. The normal flow discovers the SDK, checks its local CLI help and profile list, verifies one expected TV and the installed CleanFrame fallback, and creates and persists an independent SDK-generated identity. It stages and validates the signed archive before offering one **INSTALL** approval. Do not approve during playback or when Device Manager shows an unexpected target.

The installer uses Samsung’s documented serial argument for install and passes the full application ID to launch. RC1 passed only the package ID. It discovers installed Web templates and uses the existing SDK to generate the identity. The read-only Samsung TV SDB application inventory is inherited from the existing CleanFrame workflow. Its command and output are device-specific, and the installer stops if it cannot establish the inventory. [Samsung TV CLI](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/command-line-interface.html?device=htv) · [Tizen template and profile commands](https://github.com/Samsung/tizen-docs/blob/master/docs/sdk-tools/baseline-sdk/common-tools/command-line-interface.md)

## Local configuration only if discovery is incomplete

The tool looks for a standard SDK layout on PATH, standard home-directory SDK locations, and the existing ignored signing configuration. If another installer instance holds the local lock, wait for it to finish before retrying. Set STEVIE_TIZEN_SDK for an unusual SDK path or STEVIE_TIZEN_PROFILE if the active profile type cannot be inferred. Existing saved SDK certificate access remains the preferred password handling.

Use ignored .local/rc2-install.json only for missing inputs. A single online SDB target is selected automatically. These values remain private.

| Field | Purpose |
| --- | --- |
| serial | Select the existing target when several are visible |
| fallback_app_id | Identify the installed CleanFrame if its package or displayed name cannot be discovered unambiguously |
| sdk_profile and sdk_template | Exact names from the installed SDK’s Web template listing |
| candidate_identity | Optional independent SDK-generated app_id and package_id. Do not supply the existing CleanFrame identity |
| verified_target | Serial, model, platform and firmware read from the TV’s About screen if SDB omits those fields. This cannot override contradictory SDB evidence |
| bridge_origin | Optional exact private HTTPS origin for the signed-widget companion |

The journal and staged widgets stay under ignored .local. The package verifier checks independent identity, both XML signature entries, reference coverage and digests, certificate validity periods and the RSA signature bytes. An unsupported canonicalization or signature variant fails closed. Embedded key validation establishes archive integrity. Actual Samsung certificate trust and entitlement must still be checked on the owner’s SDK and TV. No production package was signed during this task. [Widget signature profile](https://www.w3.org/TR/widgets-digsig/)

## Failure and rollback

- Run the installer with --diagnose for read-only target and fallback checks. Add --reconnect only to permit one bounded reconnect to a known private network endpoint. It never resets the SDB server.
- An unrecognised package collision, a wrong identity, bad signature, expired certificate or unsupported TV stops the workflow. Correct the SDK profile, local configuration or target evidence before retrying.
- After approval, the workflow revalidates the target and inventory, then rechecks the exact archive digest, both signatures and author fingerprint. If a previously staged archive is damaged, move it out of the ignored staging directory before retrying. It records an install request before calling the SDK, verifies candidate and fallback IDs afterward, and checks the full-ID launch result. CLI success still requires checking the visible TV screen.
- After an interruption, use --diagnose and inspect the candidate in Device Manager. An ambiguously present candidate is not overwritten. Prior staged packages are kept by digest. Records contain no raw SDK output, certificate material or device details in shared logs.
- Run ./scripts/install-stevietvos.zsh --rollback to approve launch of the installed CleanFrame. The tool rechecks the target and fallback inventory after approval. Rollback does not remove, install or change either app. In-widget recovery also remains available.

## Consolidated physical session

Start with the read-only check, independent identity, signed-archive validation and existing CleanFrame launch. Verify all ten routes with the physical remote, couch readability, Gallery paging and chrome wake, local offline art, contrast and reduced motion. Try Netflix and a second installed app, HDMI1 and another source, a no-signal input, and normal return. Confirm nothing switches source or artwork during playback.

Test native Art Mode independently through Samsung’s normal flow. Confirm existing-art readback before any separately approved JPEG upload or matte check. The owner-local art command reconcile takes the one visually verified new artwork ID, compares the pre-upload catalogue and records the result locally. Multiple new IDs or a legacy journal without a baseline stay blocked. Confirm private TLS and revocation before relying on signed-widget pairing. Finish by testing both forms of CleanFrame recovery. [RC hardware checklist](RC-ACCEPTANCE.md)
