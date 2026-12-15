import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Project } from '../../shared/project/project-types'
import { carryProjectStateThroughIdentityChange } from '../../shared/project/catalog/project-identity-succession'
import {
  getOrcaProfileDirectory,
  getProfileUserDataPath
} from '../orca-profiles/profile-storage-paths'
import { writePluginFileAtomically } from '../plugins/installation/plugin-atomic-file-write'
import { isDefinitiveAbsence } from '../../shared/errors/definitive-filesystem-absence'

// Fork data lives in its own file in the profile folder: upstream builds opening the same profile
// never see or drop it, deleting the profile deletes it, and it moves with projects (fork-store-project-carry).
const FORK_STORE_FILE_NAME = 'orca-fork.json'
const FORK_STORE_VERSION = 1
const SAVE_RETRY_MS = 5_000
// A disk that keeps refusing is tried less often, then only with the next change.
const SAVE_RETRY_MAX_MS = 5 * 60_000
const SAVE_RETRIES = 10

export function forkStoreFile(profileId: string, userDataPath = getProfileUserDataPath()): string {
  return join(getOrcaProfileDirectory(profileId, userDataPath), FORK_STORE_FILE_NAME)
}

export type ForkRecord = { key: string; projectId: string | null; value: unknown }

/** `names`: other projects the value refers to, kept here so they follow id changes too. */
type StoredRecord = { projectId: string | null; value: unknown; names?: string[] }

type ForkStoreDocument = {
  version: number
  records: Record<string, Record<string, StoredRecord>>
  /** The projects this store last saw, so it can follow Orca's project id changes. */
  projects: Project[]
}

function emptyDocument(): ForkStoreDocument {
  return { version: FORK_STORE_VERSION, records: {}, projects: [] }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseDocument(text: string, file: string): ForkStoreDocument {
  const parsed: unknown = JSON.parse(text)
  if (
    !isObject(parsed) ||
    parsed.version !== FORK_STORE_VERSION ||
    !isObject(parsed.records) ||
    !Array.isArray(parsed.projects)
  ) {
    throw new Error(`Unrecognized fork store file: ${file}`)
  }
  const records: ForkStoreDocument['records'] = {}
  for (const [kind, entries] of Object.entries(parsed.records)) {
    if (!isObject(entries)) {
      throw new Error(`Unrecognized fork store file: ${file}`)
    }
    records[kind] = {}
    for (const [key, entry] of Object.entries(entries)) {
      if (!isObject(entry) || !(entry.projectId === null || typeof entry.projectId === 'string')) {
        throw new Error(`Unrecognized fork store file: ${file}`)
      }
      const names = Array.isArray(entry.names)
        ? entry.names.filter((name): name is string => typeof name === 'string')
        : undefined
      records[kind][key] = {
        projectId: entry.projectId,
        value: entry.value,
        ...(names && { names })
      }
    }
  }
  const projects = parsed.projects.filter(
    (project): project is Project =>
      isObject(project) && typeof project.id === 'string' && Array.isArray(project.sourceRepoIds)
  )
  return { version: FORK_STORE_VERSION, records, projects }
}

/**
 * Small fork-owned data, held in memory and saved whole after each change. Typed callers own each
 * `kind`. A record tied to a project names it in `projectId`, so it follows the project through id
 * changes and transfers; a record whose key is the project id is rekeyed with it.
 */
export class ForkStore {
  private saving: Promise<void> = Promise.resolve()

  private constructor(
    readonly file: string | null,
    private document: ForkStoreDocument
  ) {}

  /** A store that is never saved, for checks of the record rules. */
  static inMemory(): ForkStore {
    return new ForkStore(null, emptyDocument())
  }

  static async load(file: string): Promise<ForkStore> {
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch (error) {
      if (isDefinitiveAbsence(error)) {
        return new ForkStore(file, emptyDocument())
      }
      throw error
    }
    return new ForkStore(file, parseDocument(text, file))
  }

  read(kind: string, key: string): unknown {
    return this.document.records[kind]?.[key]?.value
  }

  /** `names`: projects the value refers to besides `projectId`; read back with `readNames`. */
  write(
    kind: string,
    key: string,
    value: unknown,
    projectId: string | null = null,
    names?: readonly string[]
  ): void {
    const entries = (this.document.records[kind] ??= {})
    entries[key] = { projectId, value: structuredClone(value), ...(names && { names: [...names] }) }
    this.scheduleSave()
  }

  /** The projects a record was written as naming, under their current ids; null when it named none. */
  readNames(kind: string, key: string): string[] | null {
    const names = this.document.records[kind]?.[key]?.names
    return names ? [...names] : null
  }

  delete(kind: string, key: string): void {
    const entries = this.document.records[kind]
    if (entries && key in entries) {
      delete entries[key]
      this.scheduleSave()
    }
  }

  /** Drops the records of `kind` that `keep` turns down, saving once; how many went. */
  prune(kind: string, keep: (record: ForkRecord) => boolean): number {
    const dropped = this.list(kind).filter((record) => !keep(record))
    const entries = this.document.records[kind]
    for (const record of dropped) {
      delete entries?.[record.key]
    }
    if (dropped.length > 0) {
      this.scheduleSave()
    }
    return dropped.length
  }

  list(kind: string): ForkRecord[] {
    return Object.entries(this.document.records[kind] ?? {})
      .map(([key, entry]) => ({ key, projectId: entry.projectId, value: entry.value }))
      .sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0))
  }

  listForProject(projectId: string): (ForkRecord & { kind: string })[] {
    return Object.entries(this.document.records).flatMap(([kind, entries]) =>
      Object.entries(entries)
        .filter(([, entry]) => entry.projectId === projectId)
        .map(([key, entry]) => ({ kind, key, projectId, value: entry.value }))
    )
  }

  /** The project this store last saw registered from `repoId`. */
  projectOfRepo(repoId: string): Project | null {
    return this.document.projects.find((project) => project.sourceRepoIds.includes(repoId)) ?? null
  }

  /** Adds a project this store's profile now has, before Orca there next lists its projects (a
   *  transfer into a closed profile), so its records follow it from then on. */
  noteProject(project: Project): void {
    const known = this.document.projects.find((entry) => entry.id === project.id)
    if (known) {
      known.sourceRepoIds = [...new Set([...known.sourceRepoIds, ...project.sourceRepoIds])]
    } else {
      this.document.projects.push(projectIdentity(project))
    }
    this.scheduleSave()
  }

  /**
   * Follows Orca's project id changes (repo -> git -> GitHub identity promotion) with the same
   * matching Orca uses, against the projects this store last saw. Returns old id -> new id.
   */
  followProjects(currentProjects: readonly Project[]): ReadonlyMap<string, string> {
    const { remappedProjectIds } = carryProjectStateThroughIdentityChange(
      currentProjects,
      this.document.projects
    )
    for (const [from, to] of remappedProjectIds) {
      this.rekeyProject(from, to)
    }
    this.document.projects = currentProjects.map(projectIdentity)
    this.scheduleSave()
    return remappedProjectIds
  }

  private rekeyProject(from: string, to: string): void {
    for (const entries of Object.values(this.document.records)) {
      for (const [key, entry] of Object.entries(entries)) {
        if (entry.names?.includes(from)) {
          entry.names = [...new Set(entry.names.map((name) => (name === from ? to : name)))]
        }
        if (entry.projectId !== from) {
          continue
        }
        delete entries[key]
        entries[key === from ? to : key] = { ...entry, projectId: to }
      }
    }
  }

  /** Resolves once every change made so far is on disk; rejects if the latest save failed. A save
   *  waiting to be tried again is tried now. */
  flush(): Promise<void> {
    if (this.retry) {
      clearTimeout(this.retry)
      this.retry = null
      this.scheduleSave()
    }
    return this.saving
  }

  private retry: ReturnType<typeof setTimeout> | null = null
  private failedSaves = 0

  private scheduleSave(): void {
    const file = this.file
    if (!file) {
      return
    }
    // Each save writes the whole current document, so a failed one is repaired by the next; one is
    // tried again soon even if nothing else changes.
    const saving = this.saving
      .catch(() => undefined)
      .then(() => writePluginFileAtomically(file, `${JSON.stringify(this.document, null, 2)}\n`))
    this.saving = saving
    saving.then(
      () => {
        this.failedSaves = 0
      },
      (error: unknown) => {
        this.failedSaves += 1
        if (this.failedSaves > SAVE_RETRIES) {
          console.error(
            '[fork-store] Could not save the fork store; trying again with the next change.',
            error
          )
          return
        }
        console.error('[fork-store] Could not save the fork store; trying again shortly.', error)
        this.retryLater()
      }
    )
  }

  private retryLater(): void {
    if (this.retry) {
      return
    }
    this.retry = setTimeout(
      () => {
        this.retry = null
        this.scheduleSave()
      },
      Math.min(SAVE_RETRY_MS * 2 ** (this.failedSaves - 1), SAVE_RETRY_MAX_MS)
    )
    this.retry.unref?.()
  }
}

/** Only what Orca's id-change matching reads; the full record carries icons and is large. */
function projectIdentity(project: Project): Project {
  return {
    id: project.id,
    displayName: project.displayName,
    badgeColor: '',
    sourceRepoIds: [...project.sourceRepoIds],
    createdAt: project.createdAt,
    updatedAt: project.updatedAt
  }
}

export function loadForkStore(
  profileId: string,
  userDataPath = getProfileUserDataPath()
): Promise<ForkStore> {
  return ForkStore.load(forkStoreFile(profileId, userDataPath))
}

let activeForkStore: ForkStore | null = null
let activeForkStoreError: unknown = null
let activeForkProfile: string | undefined
let activeForkRetry: Promise<void> | undefined
let followedProjectsSignature: string | null = null

/**
 * Startup: switching profile relaunches Orca, so one store per process. An unreadable file must not
 * stop Orca starting; fork features then fail with its error instead.
 */
export async function loadActiveForkStore(profileId: string): Promise<void> {
  activeForkProfile = profileId
  try {
    activeForkStore = await loadForkStore(profileId)
    activeForkStoreError = null
  } catch (error) {
    activeForkStore = null
    activeForkStoreError = error
    console.error(
      '[fork-store] Could not read the fork store; fork features are unavailable.',
      error
    )
  }
}

export async function retryActiveForkStore(): Promise<void> {
  if (!activeForkStore && activeForkProfile) {
    activeForkRetry ??= loadActiveForkStore(activeForkProfile).finally(() => {
      activeForkRetry = undefined
    })
    await activeForkRetry
  }
}

/** At quit: the last save of the active store, if any is still on its way. */
export async function flushActiveForkStore(): Promise<void> {
  await activeForkStore?.flush().catch((error: unknown) => {
    console.error('[fork-store] The fork store could not be saved before quitting.', error)
  })
}

export function getActiveForkStore(): ForkStore {
  if (!activeForkStore) {
    throw activeForkStoreError ?? new Error('fork_store_not_loaded')
  }
  return activeForkStore
}

export function loadedForkStore(): ForkStore | null {
  return activeForkStore ?? null
}

/** The active store, after following any project id change since the last call. */
export function getActiveForkStoreFor(projects: readonly Project[]): ForkStore {
  const store = getActiveForkStore()
  const signature = projects
    .map((project) => `${project.id}:${project.sourceRepoIds.join(',')}`)
    .join('|')
  if (signature !== followedProjectsSignature) {
    store.followProjects(projects)
    followedProjectsSignature = signature
  }
  return store
}
