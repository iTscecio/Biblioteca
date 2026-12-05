export type StorageState = 'persistente' | 'normale' | 'non-supportato'

/** Chiede al browser di conservare i dati anche quando lo spazio scarseggia. */
export async function requestPersistentStorage(): Promise<StorageState> {
  if (!navigator.storage?.persist) return 'non-supportato'
  try {
    if (await navigator.storage.persisted()) return 'persistente'
    return (await navigator.storage.persist()) ? 'persistente' : 'normale'
  } catch {
    return 'normale'
  }
}

export async function getStorageState(): Promise<StorageState> {
  if (!navigator.storage?.persisted) return 'non-supportato'
  try {
    return (await navigator.storage.persisted()) ? 'persistente' : 'normale'
  } catch {
    return 'normale'
  }
}

/** Vero se l'app è aperta dalla schermata Home (modalità app) e non dentro Safari. */
export function isInstalled(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true
}
