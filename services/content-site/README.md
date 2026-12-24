# content.opboreal.ca (content host)

The public, read-only files that Op BOREAL nodes download. This folder builds a small nginx image that
serves the repository's `catalog/` folder at `https://content.opboreal.ca/catalog/`. Nothing is sent to
it by nodes except the request itself, and it stores nothing.

## What nodes fetch from it

Addresses are set in `admin/app/boreal/config.ts`; each can be changed with the environment variable
shown.

| Address | Used for | Variable | Fetched by a bench node (`bench/compose.yaml`)? |
| --- | --- | --- | --- |
| `/catalog/releases/latest.json` | Settings > Update | `BOREAL_RELEASES_URL` | **Yes**, always from here |
| `/catalog/ai/models.json` | Settings > Models (AI model list) | `BOREAL_MODELS_URL` | Yes since 0.3.x (hosted catalog); its own copy if this one can't be read |
| `/catalog/en/*.json`, `/catalog/fr/*.json` | Content catalog (Wikipedia, Kiwix packs, maps) | `BOREAL_CATALOG_URL` | Yes, same fallback |
| `/catalog/maps/index.json` | Map update listing (empty `[]` until map packs exist) | `BOREAL_MAP_LISTING_URL` | Yes, same fallback |
| `/zim/*.zim`, `/places/*.geojson` | Op BOREAL's own packs and Places layers named in the catalog (from 0.4.0) | catalog entry `url` | When someone installs one |

0.3.0 nodes fetch only the release file from here. Nodes on the hosted-catalog change read the whole
catalog from here and fall back to the copy that ships with their install (`BOREAL_CATALOG_FALLBACK_URL`)
when this host can't be reached or serves a broken file. So a Redeploy here is how a catalog change
reaches nodes: see "Publishing catalog changes" in `catalog/README.md`.

## Access logs and privacy

Nodes send nothing to this host beyond the request itself, but like any web server it sees each
node's IP address, the time and the file asked for. nginx writes these to its access log (the
container log in Coolify). The dashboard's privacy statement (Settings > Legal) says so. Keep the logs
only as long as the website's access logs (30 days per the opboreal.ca privacy policy), and don't
add analytics here.

Map packs (`.pmtiles`, gigabytes each) are not served from here. The catalog's map addresses use
`https://content.opboreal.ca/maps/`; when packs are built they go to object storage (the plan is an OVH
bucket in Beauharnois), and the map path gets routed there.

## Which repository it deploys from

From **boreal-grid** (the public repository), for three reasons:

- It's public, so Coolify needs no GitHub access to it.
- boreal-grid only changes when a release is copied in, so the content host always matches the
  released code, and an unreleased `latest.json` can't go out early.
- A public repository has no webhook to Coolify, so nothing redeploys by itself: you press Redeploy
  after each release.

Before boreal-grid has this folder (that is, before the first copy), the same settings work from
the private development repository through Coolify's GitHub app, as for benchmarks.opboreal.ca. Then switch **auto deploy
off**, or every merge to main publishes the catalog and release file before the release exists.

## Set it up in Coolify 4 (once)

1. **DNS.** At the DNS provider for opboreal.ca, add a record for `content` that points where
   `benchmarks` points: copy the benchmarks record (same type, same target, same proxy setting if you
   use one). Check from PowerShell; both should give the same address:

   ```powershell
   Resolve-DnsName content.opboreal.ca
   Resolve-DnsName benchmarks.opboreal.ca
   ```

2. **New resource.** In Coolify, open the project that holds the benchmark receiver: **+ New** >
   **Public Repository**. Repository URL `https://github.com/opboreal/boreal-grid`, branch `main`.
   Pick the same server and destination as benchmarks.

3. **Build settings.**

   | Setting | Value |
   | --- | --- |
   | Build pack | Dockerfile |
   | Base directory | `/` |
   | Dockerfile location | `/services/content-site/Dockerfile` |
   | Ports exposes | `80` |
   | Domains | `https://content.opboreal.ca` |
   | Health check (optional) | path `/healthz`, port `80` |

   No environment variables, database or secrets. One directory mount for the pack files: see "Pack files" below. The base directory must be `/` (not
   `/services/content-site`), because the image copies the repository's `catalog/` folder.

4. **Deploy.** Coolify builds the image (under a minute) and asks Let's Encrypt for the certificate
   once DNS resolves. If the certificate fails, DNS hasn't reached the server yet: wait and redeploy.

## Check it (PowerShell)

```powershell
curl.exe -s https://content.opboreal.ca/healthz                         # ok
curl.exe -s https://content.opboreal.ca/catalog/releases/latest.json    # "version" of the newest release
curl.exe -s -o NUL -w "%{http_code}`n" https://content.opboreal.ca/catalog/ai/models.json     # 200
curl.exe -s -o NUL -w "%{http_code}`n" https://content.opboreal.ca/catalog/en/wikipedia.json  # 200
curl.exe -s https://content.opboreal.ca/catalog/maps/index.json         # []
curl.exe -sI https://content.opboreal.ca/catalog/releases/latest.json   # Content-Type: application/json
```

Then on a 0.3.0 node: Settings > Update should say it's up to date (instead of "couldn't check").

## Pack files (`/zim/` and `/places/`, from 0.4.0)

Op BOREAL's own packs (built with `content-build/`) are too big for git, so they live in a folder on the
Coolify server and the container reads them from `/srv/packs`. Set this up once:

1. **Make the folder on the server** (SSH in as a user who can use sudo):

   ```sh
   sudo mkdir -p /srv/opboreal-packs/zim /srv/opboreal-packs/places
   sudo chown -R "$USER" /srv/opboreal-packs
   ```

2. **Mount it.** In Coolify, open the content host resource > **Persistent Storage** > **+ Add** >
   **Directory Mount**: source path `/srv/opboreal-packs`, destination path `/srv/packs`. Save, then
   **Redeploy**.

3. **Check** with a small test file (a listing of `/zim/` gives 403 with or without the mount, so it proves
   nothing):

   ```sh
   echo ok > /srv/opboreal-packs/zim/test.txt
   curl -s https://content.opboreal.ca/zim/test.txt     # ok   (404 means the mount isn't there)
   rm /srv/opboreal-packs/zim/test.txt
   ```

Uploading a pack (from the machine that built it, after `content-build/mark_ready.py` has put the
file in `content-build/out/publish/`):

```sh
rsync -av --ignore-existing content-build/out/publish/ YOU@SERVER:/srv/opboreal-packs/
```

`--ignore-existing` never overwrites a published file: each file name carries its version, and nodes
check the catalog's checksum, so a changed file under the same name would fail on every node. Upload
the files **before** the catalog that names them is redeployed. Files are served with a one-day cache
and support resumed downloads.

## At each release

After the new release is committed and published in boreal-grid (with `catalog/releases/latest.json`
naming it), open the resource in Coolify and press **Redeploy**, then run the second check above.

## Try it locally

```sh
docker build -f services/content-site/Dockerfile -t boreal/content-site .
docker run --rm -p 18080:80 boreal/content-site
curl -s localhost:18080/catalog/releases/latest.json
```
