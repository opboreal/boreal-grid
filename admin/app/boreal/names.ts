/*
 * Op BOREAL container, network and port names (added by Op BOREAL; not part of
 * upstream NOMAD).
 *
 * NOMAD names everything nomad_* on the project-nomad_default network, with its
 * dashboard on 8080 and its apps on 8090, 8100 to 8500, 6333 and 11434. Using
 * the same names made BOREAL replace NOMAD on any machine that ran both. These
 * names let the two run side by side on one host:
 *
 * - containers: boreal_* (dashboard boreal_admin, apps boreal_kiwix_server ...)
 * - compose project: boreal, so the network is boreal_default
 * - dashboard: host port 1867 (bench/compose.yaml; the year of Confederation)
 * - apps: NOMAD's host port + 10000 (Kiwix 18090, Qdrant 16333, Ollama 21434,
 *   Supply Depot 18400 to 18500, custom apps from 18600)
 *
 * Service names in constants/service_names.ts are the container names, so they
 * carry the same prefix. Fixed values, not settings: two BOREAL nodes on one
 * host is not a supported setup.
 */

/** Prefix of every container BOREAL runs, its own and the apps it installs. */
export const BOREAL_CONTAINER_PREFIX = 'boreal_'

/** Compose project of the dashboard stack (bench/compose.yaml `name:`). */
export const BOREAL_COMPOSE_PROJECT = 'boreal'

/** Network compose creates for that project; installed apps join it. */
export const BOREAL_NETWORK = `${BOREAL_COMPOSE_PROJECT}_default`

/** The dashboard's own container (bench/compose.yaml `container_name`). */
export const BOREAL_ADMIN_CONTAINER = `${BOREAL_CONTAINER_PREFIX}admin`

/** Compose project label on apps the dashboard installs (NOMAD: project-nomad-managed). */
export const BOREAL_MANAGED_PROJECT = 'boreal-managed'

/** Label that marks a container as installed by this BOREAL dashboard. */
export const BOREAL_MANAGED_LABEL = 'ca.opboreal.managed'

/** Host storage root when NOMAD_STORAGE_PATH is not set (bench default). */
export const BOREAL_DEFAULT_STORAGE_ROOT = '/opt/boreal-bench/storage'

/** Added to NOMAD's app host ports so the two never ask for the same port. */
export const BOREAL_APP_PORT_OFFSET = 10000
