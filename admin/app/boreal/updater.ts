/*
 * Op BOREAL updater (ADR 0008 decision 4), added 2027-01-01; not part of upstream NOMAD.
 *
 * For nodes installed with bench/install-opboreal.sh (folder BOREAL_HOME, default
 * /opt/opboreal: releases/<version>, current, config/, state/). Settings installs
 * an update in two halves:
 *
 *  1. Here, in the dashboard: read the stamped manifest of the new version, check
 *     the stamp with the key built into this image, download the release files and
 *     check every one, stage them in releases/<new>, and pull every image by digest.
 *     Nothing running changes.
 *  2. bench/updater/apply.sh, in a short-lived container that outlives this
 *     dashboard's restart: back up the database, start the new version, wait until
 *     it is healthy, switch `current`, or go back to the old version if it isn't.
 *
 * The previous version's files and images stay, so Settings can roll back.
 * Install and Roll back need the update PIN (BOREAL_UPDATE_PIN), because the
 * dashboard has no login yet. Progress is written to state/update-status in the
 * format Settings > Check for Updates already polls.
 */
import axios from 'axios'
import Docker from 'dockerode'
import { timingSafeEqual } from 'node:crypto'
import { createWriteStream, existsSync, readFileSync } from 'node:fs'
import {
  chmod,
  copyFile,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { extract } from 'tar'
import { isNewerVersion } from '../utils/version.js'
import { BOREAL_RELEASES_URL } from './config.js'
import {
  parseManifest,
  sha256File,
  verifyManifest,
  type ReleaseManifest,
} from './release_verify.js'

export const BOREAL_HOME = process.env.BOREAL_HOME?.trim() || '/opt/opboreal'
/** The release key this image trusts (Dockerfile copies bench/opboreal-release.pub here). */
const TRUSTED_KEY_FILE = process.env.BOREAL_RELEASE_KEY_FILE?.trim() || '/app/opboreal-release.pub'
const GRID_RAW = 'https://raw.githubusercontent.com/opboreal/boreal-grid'
const ARCHIVE_PREFIX = 'https://github.com/opboreal/boreal-grid/'
const BUSY_STAGES = new Set(['starting', 'pulling', 'pulled', 'recreating'])
const STALE_MS = 45 * 60 * 1000

export type UpdaterStatus = {
  stage: 'idle' | 'starting' | 'pulling' | 'pulled' | 'recreating' | 'complete' | 'error'
  progress: number
  message: string
  timestamp: string
  mode?: 'update' | 'rollback'
  from?: string
  to?: string
}

export type LastUpdate = { from: string; to: string; backup: string; at: string }

export type Deps = {
  docker: Pick<Docker, 'pull' | 'getImage' | 'getContainer' | 'createContainer' | 'modem'>
  http: Pick<typeof axios, 'get'>
  trustedKeys: () => Promise<string[]>
  saveNextKey: (key: string) => Promise<void>
  pin: () => string
  warn: (message: string) => void
}

// The app's logger and settings store load only inside the running dashboard,
// so the unit tests can pass their own.
const kv = async () => {
  const mod = await import('#models/kv_store')
  return mod.default
}

const defaultDeps = (): Deps => ({
  docker: new Docker({ socketPath: '/var/run/docker.sock' }),
  http: axios,
  trustedKeys: async () => {
    const keys: string[] = []
    if (existsSync(TRUSTED_KEY_FILE)) keys.push(await readFile(TRUSTED_KEY_FILE, 'utf8'))
    const store = await kv()
    const next = await store.getValue('boreal.release.nextKey')
    if (next) keys.push(next)
    return keys
  },
  saveNextKey: async (key) => {
    const store = await kv()
    await store.setValue('boreal.release.nextKey', key)
  },
  pin: () => process.env.BOREAL_UPDATE_PIN?.trim() ?? '',
  warn: (message) => {
    import('@adonisjs/core/services/logger').then((m) => m.default.warn(message)).catch(() => {})
  },
})

export class BorealUpdater {
  private failedPins: number[] = []

  private deps: Deps

  constructor(
    private home: string = BOREAL_HOME,
    deps: Partial<Deps> = {}
  ) {
    this.deps = { ...defaultDeps(), ...deps }
  }

  private get state() {
    return join(this.home, 'state')
  }

  /** True on a node installed with the Op BOREAL installer. */
  isManaged(): boolean {
    return (
      existsSync(join(this.home, 'current', 'VERSION')) && existsSync(join(this.home, 'config'))
    )
  }

  currentVersion(): string {
    return readFileSync(join(this.home, 'current', 'VERSION'), 'utf8').trim()
  }

  status(): UpdaterStatus {
    try {
      return JSON.parse(readFileSync(join(this.state, 'update-status'), 'utf8'))
    } catch {
      return { stage: 'idle', progress: 0, message: '', timestamp: new Date().toISOString() }
    }
  }

  logs(): string {
    try {
      return readFileSync(join(this.state, 'update-log'), 'utf8')
    } catch {
      return ''
    }
  }

  lastUpdate(): LastUpdate | null {
    try {
      const l = JSON.parse(readFileSync(join(this.state, 'last-update.json'), 'utf8'))
      return l?.from && l?.to ? l : null
    } catch {
      return null
    }
  }

  /** The version Roll back would return to, when the last update is the running one. */
  rollbackTarget(): string | null {
    if (!this.isManaged()) return null
    const l = this.lastUpdate()
    if (!l || l.to !== this.currentVersion()) return null
    return existsSync(join(this.home, 'releases', l.from, 'bench', 'compose.yaml')) ? l.from : null
  }

  private busy(): boolean {
    const s = this.status()
    return BUSY_STAGES.has(s.stage) && Date.now() - Date.parse(s.timestamp) < STALE_MS
  }

  /** Check the PIN. Five wrong PINs lock the buttons for ten minutes. */
  checkPin(pin: unknown): 'ok' | 'wrong' | 'locked' | 'unset' {
    const expected = this.deps.pin()
    if (!/^\d{4,12}$/.test(expected)) return 'unset'
    const now = Date.now()
    this.failedPins = this.failedPins.filter((t) => now - t < 10 * 60 * 1000)
    if (this.failedPins.length >= 5) return 'locked'
    const given = Buffer.from(String(pin ?? ''))
    const want = Buffer.from(expected)
    if (given.length === want.length && timingSafeEqual(given, want)) return 'ok'
    this.failedPins.push(now)
    return 'wrong'
  }

  private async write(s: Omit<UpdaterStatus, 'timestamp'>) {
    await mkdir(this.state, { recursive: true })
    const full: UpdaterStatus = { ...s, timestamp: new Date().toISOString() }
    await writeFile(join(this.state, 'update-status.tmp'), JSON.stringify(full) + '\n')
    await rename(join(this.state, 'update-status.tmp'), join(this.state, 'update-status'))
  }

  private async log(line: string) {
    await mkdir(this.state, { recursive: true })
    await writeFile(join(this.state, 'update-log'), `[${new Date().toISOString()}] ${line}\n`, {
      flag: 'a',
    })
  }

  /** Download and check the stamped manifest for a version, from the content site or GitHub. */
  async fetchManifest(
    version: string
  ): Promise<{ manifest: ReleaseManifest; data: Buffer; sig: string }> {
    if (!/^\d+\.\d+\.\d+([-.][0-9A-Za-z.]+)?$/.test(version))
      throw new Error(`"${version}" is not a version`)
    const contentBase = BOREAL_RELEASES_URL.replace(/\/[^/]*$/, '')
    const sources = [
      `${contentBase}/${version}`,
      `${GRID_RAW}/v${version}/catalog/releases/${version}`,
    ]
    const keys = await this.deps.trustedKeys()
    let lastError = 'no source answered'
    for (const base of sources) {
      try {
        const m = await this.deps.http.get(`${base}/manifest.json`, {
          responseType: 'arraybuffer',
          timeout: 30000,
        })
        const s = await this.deps.http.get(`${base}/manifest.json.minisig`, {
          responseType: 'text',
          timeout: 30000,
        })
        const data = Buffer.from(m.data)
        const manifest = verifyManifest(data, String(s.data), keys)
        if (manifest.version !== version) throw new Error(`the manifest is for ${manifest.version}`)
        return { manifest, data, sig: String(s.data) }
      } catch (e: any) {
        lastError = e?.message ?? String(e)
        this.deps.warn(`[BorealUpdater] manifest from ${base}: ${lastError}`)
      }
    }
    throw new Error(`Couldn't get a genuine manifest for ${version}: ${lastError}`)
  }

  /** Start installing `target`. Returns at once; progress goes to state/update-status. */
  async start(target: string, pin: unknown): Promise<{ ok: boolean; code?: string }> {
    if (!this.isManaged()) return { ok: false, code: 'notManaged' }
    const p = this.checkPin(pin)
    if (p !== 'ok') return { ok: false, code: `pin.${p}` }
    if (this.busy()) return { ok: false, code: 'busy' }
    const from = this.currentVersion()
    if (!isNewerVersion(target, from)) return { ok: false, code: 'notNewer' }
    await writeFile(join(await this.ensureState(), 'update-log'), '')
    await this.write({
      stage: 'starting',
      progress: 2,
      message: `Checking Op BOREAL ${target}`,
      mode: 'update',
      from,
      to: target,
    })
    this.prepare(from, target).catch(async (e: any) => {
      this.deps.warn(`[BorealUpdater] update to ${target} failed: ${e?.message ?? e}`)
      await this.log(`Stopped: ${e?.message ?? e}`)
      await this.write({
        stage: 'error',
        progress: 0,
        message: `${e?.message ?? e}. Nothing was changed; still on ${from}.`,
        mode: 'update',
        from,
        to: target,
      })
    })
    return { ok: true }
  }

  private async ensureState() {
    await mkdir(this.state, { recursive: true })
    return this.state
  }

  /** Half 1: everything that can be checked and staged without touching the running node. */
  async prepare(from: string, to: string): Promise<void> {
    const status = (stage: UpdaterStatus['stage'], progress: number, message: string) =>
      this.write({ stage, progress, message, mode: 'update', from, to })

    const { manifest, data, sig } = await this.fetchManifest(to)
    await this.log(
      `Stamp checked: Op BOREAL ${to} (${manifest.files.length} files, ${manifest.images.length} images)`
    )
    if (manifest.next_public_key) {
      await this.deps.saveNextKey(
        `untrusted comment: next Op BOREAL release key\n${manifest.next_public_key}\n`
      )
      await this.log('This release names the next release key; it is now trusted too.')
    }

    // Release files: download (resuming), unpack, check each listed file.
    const work = join(this.home, 'downloads', to)
    await mkdir(work, { recursive: true })
    const url = manifest.install.archive_url
    if (!url.startsWith(ARCHIVE_PREFIX))
      throw new Error('the manifest points to an unexpected download address')
    await status('pulling', 10, 'Downloading the release files')
    const archive = join(work, 'release.tar.gz')
    await this.download(url, archive)
    const unpacked = join(work, 'unpacked')
    await rm(unpacked, { recursive: true, force: true })
    await mkdir(unpacked, { recursive: true })
    await extract({
      file: archive,
      cwd: unpacked,
      strip: 1,
      // Only plain files and folders; links are never part of a release.
      filter: (_path, entry: any) => entry?.type === 'File' || entry?.type === 'Directory',
    })
    await status('pulling', 25, 'Checking the release files')
    for (const f of manifest.files) {
      const p = join(unpacked, f.path)
      if (!existsSync(p)) throw new Error(`${f.path} is missing from the download`)
      const h = await sha256File(p)
      if (h.size !== f.size || h.sha256 !== f.sha256)
        throw new Error(`${f.path} does not match the stamped manifest`)
    }
    await this.log('Every release file matches the manifest.')

    // Stage releases/<to> with only the listed files.
    const rel = join(this.home, 'releases', to)
    const staging = `${rel}.new`
    await rm(staging, { recursive: true, force: true })
    for (const f of manifest.files) {
      const dest = join(staging, f.path)
      await mkdir(dirname(dest), { recursive: true })
      await copyFile(join(unpacked, f.path), dest)
      if (f.path.endsWith('.sh')) await chmod(dest, 0o755)
    }
    const mdir = join(staging, 'catalog', 'releases', to)
    await mkdir(mdir, { recursive: true })
    await writeFile(join(mdir, 'manifest.json'), data)
    await writeFile(join(mdir, 'manifest.json.minisig'), sig)
    await symlink(join(this.home, 'config', 'bench.env'), join(staging, 'bench', '.env'))
    await rm(rel, { recursive: true, force: true })
    await rename(staging, rel)
    await this.log(`Staged ${rel}`)

    // Images, by digest; the running version's images stay for rollback.
    let n = 0
    for (const img of manifest.images) {
      n++
      await status(
        'pulling',
        30 + Math.round((40 * n) / manifest.images.length),
        `Downloading ${img.service}`
      )
      const repo = img.ref.replace(/:[^:/]*$/, '')
      const byDigest = `${repo}@${img.digest}`
      await this.pull(byDigest)
      if (img.service === 'updater') continue
      const [tagRepo, tag] = img.service === 'admin' ? ['boreal/base-node', to] : splitRef(img.ref)
      await this.deps.docker.getImage(byDigest).tag({ repo: tagRepo, tag })
      await this.log(`Image ${img.service}: ${byDigest}`)
    }
    await status('pulled', 75, 'Ready; starting the new version')
    await this.launch(manifest, 'update', from, to)
  }

  /** Go back to the version before the last update. */
  async rollback(pin: unknown): Promise<{ ok: boolean; code?: string }> {
    if (!this.isManaged()) return { ok: false, code: 'notManaged' }
    const p = this.checkPin(pin)
    if (p !== 'ok') return { ok: false, code: `pin.${p}` }
    if (this.busy()) return { ok: false, code: 'busy' }
    const target = this.rollbackTarget()
    if (!target) return { ok: false, code: 'nothingToRollBack' }
    const from = this.currentVersion()
    const mpath = join(this.home, 'releases', from, 'catalog', 'releases', from)
    let manifest: ReleaseManifest
    try {
      manifest = verifyManifest(
        await readFile(join(mpath, 'manifest.json')),
        await readFile(join(mpath, 'manifest.json.minisig'), 'utf8'),
        await this.deps.trustedKeys()
      )
    } catch (e: any) {
      return { ok: false, code: 'manifest' }
    }
    await writeFile(join(await this.ensureState(), 'update-log'), '')
    await this.write({
      stage: 'starting',
      progress: 10,
      message: `Going back to ${target}`,
      mode: 'rollback',
      from,
      to: target,
    })
    this.launch(manifest, 'rollback', from, target).catch(async (e: any) => {
      await this.write({
        stage: 'error',
        progress: 0,
        message: `${e?.message ?? e}. Still on ${from}.`,
        mode: 'rollback',
        from,
        to: target,
      })
    })
    return { ok: true }
  }

  /** Half 2: start bench/updater/apply.sh in its own container. */
  private async launch(
    manifest: ReleaseManifest,
    mode: 'update' | 'rollback',
    from: string,
    to: string
  ) {
    const u = manifest.images.find((i) => i.service === 'updater')
    if (!u) throw new Error('the manifest names no updater image')
    const image = `${u.ref.replace(/:[^:/]*$/, '')}@${u.digest}`
    await this.pull(image)
    const old = this.deps.docker.getContainer('boreal_updater')
    try {
      const info = await old.inspect()
      if (info.State?.Running) throw new Error('an update is already running')
      await old.remove({ force: true })
    } catch (e: any) {
      if (e?.message === 'an update is already running') throw e
    }
    const script = join(
      this.home,
      'releases',
      mode === 'update' ? to : from,
      'bench',
      'updater',
      'apply.sh'
    )
    const c = await this.deps.docker.createContainer({
      name: 'boreal_updater',
      Image: image,
      Cmd: ['sh', script, mode, from, to],
      Env: [`BOREAL_HOME=${this.home}`],
      Labels: { 'ca.opboreal.role': 'updater' },
      HostConfig: {
        AutoRemove: true,
        Binds: ['/var/run/docker.sock:/var/run/docker.sock', `${this.home}:${this.home}`],
      },
    })
    await c.start()
    await this.log(`Started the updater (${mode} ${from} -> ${to}).`)
  }

  private pull(ref: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.deps.docker.pull(ref, (err: any, stream: any) => {
        if (err) return reject(new Error(`couldn't download ${ref}: ${err.message ?? err}`))
        this.deps.docker.modem.followProgress(stream, (e: any) =>
          e ? reject(new Error(`couldn't download ${ref}: ${e.message ?? e}`)) : resolve()
        )
      })
    })
  }

  /** Download with resume: a partial file is continued when the server allows it. */
  private async download(url: string, dest: string): Promise<void> {
    const part = `${dest}.part`
    let start = 0
    try {
      const info = await stat(part)
      start = info.size
    } catch {
      start = 0
    }
    const res = await this.deps.http.get(url, {
      responseType: 'stream',
      timeout: 60000,
      maxRedirects: 5,
      headers: start ? { Range: `bytes=${start}-` } : {},
      validateStatus: (s) => s === 200 || s === 206,
    })
    const append = res.status === 206 && start > 0
    await pipeline(res.data, createWriteStream(part, { flags: append ? 'a' : 'w' }))
    await rename(part, dest)
  }
}

/** "mysql:8.0" -> ["mysql", "8.0"]; "ghcr.io/a/b:1" -> ["ghcr.io/a/b", "1"]. */
export function splitRef(ref: string): [string, string] {
  const m = ref.match(/^(.*):([^:/]+)$/)
  return m ? [m[1], m[2]] : [ref, 'latest']
}

let shared: BorealUpdater | null = null
export const borealUpdater = () => (shared ??= new BorealUpdater())

export { parseManifest }
