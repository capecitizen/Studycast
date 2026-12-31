const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open('studycast', 1)
  req.onupgradeneeded = () => req.result.createObjectStore('documents', { keyPath: 'id' })
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})
async function run(mode, action) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('documents', mode)
    const req = action(tx.objectStore('documents'))
    tx.oncomplete = () => { db.close(); resolve(req.result) }
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
  })
}
export const listDocs = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.savedAt - a.savedAt)
export const removeDoc = id => run('readwrite', s => s.delete(id))
export const putDoc = doc => run('readwrite', s => s.put(doc))
export const clearDocs = () => run('readwrite', s => s.clear())
export async function saveDoc(doc) {
  await putDoc(doc)
  for (const old of (await listDocs()).slice(20)) await removeDoc(old.id)
}
