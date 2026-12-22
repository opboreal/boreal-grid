# Release file

`latest.json` tells Op BOREAL nodes which version is current. Settings > Update reads the published copy at `https://content.opboreal.ca/catalog/releases/latest.json` (change it with `BOREAL_RELEASES_URL`). Nodes only read it; nothing about the node is sent, and nothing is installed. Code: `admin/app/boreal/release_check.ts`.

Publish a new `latest.json` only after the release it names is merged and tagged.

| Field | Required | Meaning |
| --- | --- | --- |
| `version` | yes | The current release, `MAJOR.MINOR.PATCH` (as in `VERSION`). A node shows an update when this is newer than its own. |
| `released` | no | Release date, ISO 8601. |
| `notes_url` | no | Release notes with the update steps. Only `https` addresses on opboreal.ca, content.opboreal.ca or `github.com/opboreal/...` are shown; anything else is ignored. |
| `summary.en`, `summary.fr` | no | One or two sentences shown with the update, up to 500 characters. |

Pre-release versions (`0.4.0-rc.1`) are never offered as updates.
