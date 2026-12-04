# Local installation, Native Art Mode and recovery

Candidate 1.0.0-rc.1 uses widget manifest version 1.0.0. Hardware scope is Samsung QE43LS03DAUXXU, 2024 LS03D, ARMv7 32-bit, Tizen 9, firmware T-PTMDDEUC-0090-2130.0 and Art API 5.0.1.0. Cloud validation did not contact the TV, sign or install a package.

## Consolidated SDK workflow

1. Create a separate SDK-generated package and application identity in the official project wizard. Keep the owner’s installed CleanFrame and original signing profile available. Put the candidate identity, local SDK path and profile in ignored `.local/signing.json`. Prefer Certificate Manager’s saved password handling. [Existing signing instructions](../development.md#local-tv-tools-and-signing)
2. Connect the TV in official Tizen Device Manager. Create ignored `.local/release-device.json` with fields `target` (Device Manager target name) and `fallback_package_id` (the owner’s installed CleanFrame package ID). Keep credentials, addresses and device identifiers local.
3. Run `npm run release:local -- preflight` for independent identity, SDK and source checks. This does not connect to the TV. `npm run export:public` produces the deterministic public-font unsigned inspection widget. It retains the upstream source identity and is not the install candidate.
4. Run `npm run release:local -- sign` locally and type SIGN. This uses the existing signing profile and verified SDK packaging path. It validates the staged signed widget at the historical internal path `dist/CleanFrame.wgt`. There is no device operation at this step.
5. Run `npm run release:local -- diagnose` and confirm the desired target in Tizen Device Manager. With the TV idle and the owner present, run `npm run release:local -- deploy` and type DEPLOY. It uses the official Tizen CLI install and run commands. Confirm the visible application after SDK success.
6. If a step fails, inspect SDK permissions, target selection and the author/distributor certificate using Device Manager. Use `npm run release:local -- rollback` to launch the existing CleanFrame package. A known-good independent StevieTVOS archive can be supplied with `--previous-widget PATH`; its identity and signature metadata are checked before an optional reinstall.
7. For immediate in-widget recovery, use Settings → Recovery → Open CleanFrame. The bundled original UI and preferences are preserved. Native system startup, app removal, firmware changes and native Home routing are outside this workflow.

The wrapper appends only timestamps, operation names, and outcomes to ignored .local/release-audit.jsonl. Store detailed SDK diagnostics locally. Record the validated step and observable outcome without including certificates, device identifiers, addresses or profile credentials in shared logs.

## Native Art Mode

Owner tests established WebSocket connectivity, status, artwork catalogue, current artwork, matte catalogue, and verified selection of existing personal artwork on the target. The owner’s 240-minute slideshow request returned error -7. Those results precede the RC. The uploaded image path and matte readback remain unverified on the physical target.

The widget uses its own foreground viewer. Neither the supported web widget runtime nor Samsung’s public launch and source APIs supplied a verified path for all native artwork operations. The RC therefore adds a standalone owner-local Art API workflow using pinned samsungtvws 3.0.7, with Art API 5.0.1.0 as a hard gate. The library’s WebSocket TLS treatment is suitable only on a trusted local network, with an already approved owner token, because the TV certificate is not validated as a public Web identity. [Library source](https://github.com/xchwarze/samsung-tv-ws-api) · [Pinned release](https://pypi.org/project/samsungtvws/3.0.7/)

Install the [audited optional requirements](../../scripts/requirements-native-art.txt) into an owner-local virtual environment. Set private local environment values `STEVIE_ART_HOST` (private TV IPv4 address) and `STEVIE_ART_TOKEN` (existing paired token). Keep both outside Git and terminal arguments.

| Local command | Purpose |
| --- | --- |
| `npm run art:local -- status` | Read status and current artwork ID when in Art Mode |
| `npm run art:local -- catalogue` | Read existing artwork IDs |
| `npm run art:local -- mattes` | Read recognised matte IDs |
| `npm run art:local -- select ARTWORK_ID` | Select an existing work and require matching current-artwork readback |
| `npm run art:local -- matte ARTWORK_ID --matte-id MATTE_ID` | Apply an advertised matte to the already selected artwork and verify readback when exposed |
| `npm run art:local -- upload LOCAL_JPEG` | Upload one authorised JPEG up to 12 MiB and 4,096 pixels per edge. Require a newly visible catalogue ID. Upload does not select artwork |

Before any mutation, use the TV’s normal Art Mode flow, visually confirm that no one is viewing, type ART MODE, and keep the TV in view during the operation. The tool queries fresh foreground Art Mode state immediately before the write and does not enter Art Mode itself. A status change or missing readback is a failure. The local journal saves a pending content hash before upload and prevents automatic retry across ambiguous failures. Reconcile the journal against the TV catalogue before resuming. No artwork deletion, native slideshow setting, background schedule, or viewing-to-art switch is implemented.

Public Tizen video-source selection supports explicit in-app HDMI actions. No evidence supports using it as an unprompted boot hook or to exit native Art Mode automatically. Use the TV’s normal manual Source flow and confirm it in the hardware plan.

## Companion and connected services

The bridge starts on loopback. For an authorised private LAN browser companion, explicitly configure a private IPv4 listener, an exact HTTPS origin and an owner-controlled certificate trusted by the phone or desktop:

```sh
npm run dev:bridge -- --listen PRIVATE_BRIDGE_ADDRESS --port 4797 \
  --origin https://TRUSTED_BRIDGE_NAME:4797 --certificate LOCAL_CERT_PATH --key LOCAL_KEY_PATH
```

Open the exact origin on the authorised browser screen and origin plus /home/companion.html on the companion. Use separate one-use codes from the local console. Session tokens expire, support disconnect and are cleared when the bridge stops. Keep the listener on the private LAN without forwarding a public port. For an owner-approved Tizen trial, add the same exact HTTPS value as bridge_origin in ignored .local/signing.json and start the private HTTPS bridge with --allow-tv-file. The local SDK build writes the origin to both the staged manifest and runtime configuration. Public archives omit it. Do not publish the customised widget. Connect with the screen pairing code on the TV. The server permits controlled Origin: null requests in this explicitly enabled mode because a file-origin widget cannot present a distinct Web origin. Pairing and bearer roles establish authorisation. Validate certificate trust, file-origin requests, token rejection and revocation on the target before relying on this path.

| Optional local configuration | What it enables |
| --- | --- |
| `STEVIE_CALENDAR_URL` | Authorised read-only iCalendar subscription over HTTPS. The bridge limits data size, rejects redirects and caches for 15 minutes. The Today screen opts in separately and redacts names by default |
| `STEVIE_FOOTBALL_TOKEN`, `STEVIE_FOOTBALL_COMPETITION` | Owner’s football-data.org access and one supported competition, default PL. Provider plan controls coverage and delay. The Sports screen labels freshness, and golf remains available via licensed local snapshot |
| `STEVIE_HA_ORIGIN`, `STEVIE_HA_TOKEN`, `STEVIE_HA_ALLOWLIST` | Dedicated credential and explicit read allowlist for a Home Assistant deployment |
| `STEVIE_HA_WRITES` | Explicit subset of the read allowlist. Lights can toggle on/off; active heating only uses advertised eco/comfort presets. Every command needs screen confirmation, a fresh capability check and readback |

The Home Assistant camera proxy requires upstream authentication and a secure media permission flow. Cameras and doorbells remain discovery-only. The RC exposes no private stream, image, event history or camera command. [Home Assistant REST API](https://developers.home-assistant.io/docs/api/rest/) · [football-data.org plan access](https://www.football-data.org/pricing)
