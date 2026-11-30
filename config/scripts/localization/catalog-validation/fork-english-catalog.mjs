import fs from 'node:fs/promises'
import path from 'node:path'

// Fork copy lives outside en.json so upstream syncs of the English catalog never conflict with it.
export const FORK_ENGLISH_CATALOG_PATH = path.join('src', 'renderer', 'src', 'i18n', 'fork-en.json')
export const FORK_KEY_NAMESPACE = 'fork'

export function isForkKey(key) {
  return key === FORK_KEY_NAMESPACE || key.startsWith(`${FORK_KEY_NAMESPACE}.`)
}

export async function readForkEnglishCatalog(root) {
  const catalog = JSON.parse(await fs.readFile(path.join(root, FORK_ENGLISH_CATALOG_PATH), 'utf8'))
  const outside = Object.keys(catalog).filter((key) => key !== FORK_KEY_NAMESPACE)
  if (outside.length > 0) {
    throw new Error(
      `${FORK_ENGLISH_CATALOG_PATH} may only hold the "${FORK_KEY_NAMESPACE}" namespace; found: ${outside.join(', ')}`
    )
  }
  return catalog
}

/** en.json plus the fork catalog, for checks that compare source references with English copy. */
export function mergeForkEnglishCatalog(englishCatalog, forkCatalog) {
  if (FORK_KEY_NAMESPACE in englishCatalog) {
    throw new Error(`en.json must not hold the fork-owned "${FORK_KEY_NAMESPACE}" namespace`)
  }
  return { ...englishCatalog, ...forkCatalog }
}
