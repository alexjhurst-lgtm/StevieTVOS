# StevieTVOS

Your television. Your art. Your home.

TV-first, household-first interface for Samsung Frame televisions. Development baseline only; no installable release yet.

Planned foundation: [CleanFrame](https://github.com/nthnclrk/CleanFrame). Preserve upstream history, licence and asset notices when importing. See [product specification](docs/PRODUCT.md) and [engineering instructions](AGENTS.md).

## Core preview

With Node.js 22.13+ or 24+ and Python 3.10+, run `npm ci` and `npm run dev:public`. Open `http://127.0.0.1:4795/` and use the arrow keys, Enter and Escape. The browser uses labelled app and HDMI fixtures. The original CleanFrame launcher remains at `/home/`.

See the [WP01 architecture and recovery guide](docs/engineering/WP01-ARCHITECTURE.md) and the [TV-resolution screenshots](docs/engineering/wp01-screenshots/README.md).

See [WP02 Connected Intelligence](docs/engineering/WP02-IMPLEMENTATION.md) for the opt-in museum and weather services, local imports, and optional companion bridge.

## StevieTVOS 1.0 release candidate

Review the [feature and hardware acceptance matrix](docs/engineering/RC-ACCEPTANCE.md), [catalogue audit](docs/engineering/RC-ARTWORK.md), [local installation and recovery](docs/engineering/RC-OPERATIONS.md), and [interface screenshots](docs/engineering/rc-screenshots/README.md).
