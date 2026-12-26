/**
 * Keeps own music files in this browser, so that they do not have to be picked again. The server never stores them for good.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @returns {{list: () => Promise<any[]>, add: (song: any, bytes: ArrayBuffer) => Promise<number>, bytes: (key: number) => Promise<ArrayBuffer>,
 *   update: (song: any) => Promise<any>, remove: (key: number) => Promise<any>}} The shelf. A song is `{key, name, size, seconds, bpm, beat, first, root, chords}`.
 *   Everything rejects if the browser does not allow storage or has no room left.
 */
export function createShelf() {
  let opened = null;

  function open() {
    opened ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('rs-songs', 1);
      request.onupgradeneeded = () => {
        // Two stores, because the list must not load all the music.
        request.result.createObjectStore('songs', { keyPath: 'key', autoIncrement: true });
        request.result.createObjectStore('files');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return opened;
  }

  /** Runs one transaction and resolves with the result of the request that `work` returns, once everything is written. */
  async function run(mode, work) {
    const base = await open();
    return new Promise((resolve, reject) => {
      const task = base.transaction(['songs', 'files'], mode);
      const request = work(task.objectStore('songs'), task.objectStore('files'));
      task.oncomplete = () => resolve(request.result);
      task.onerror = () => reject(task.error);
      task.onabort = () => reject(task.error);
    });
  }

  return {
    list: () => run('readonly', (songs) => songs.getAll()),
    bytes: (key) => run('readonly', (songs, files) => files.get(key)),
    update: (song) => run('readwrite', (songs) => songs.put(song)),
    remove: (key) => run('readwrite', (songs, files) => {
      files.delete(key);
      return songs.delete(key);
    }),
    add(song, bytes) {
      // Asks the browser not to throw the music away when space gets short. It may say no.
      navigator.storage?.persist?.().catch(() => {});
      return run('readwrite', (songs, files) => {
        const request = songs.add(song);
        request.onsuccess = () => files.put(bytes, request.result);
        return request;
      });
    },
  };
}
