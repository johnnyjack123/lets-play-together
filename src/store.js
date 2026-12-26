import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The only place in the project that touches the file system: fixed names in one folder, never a name from a client.
const FOLDER = process.env.SAVE_DIR || join(dirname(fileURLToPath(import.meta.url)), '..', 'save');

/**
 * Path of a file in the data folder, for libraries that open their file themselves.
 *
 * @param {string} name - Fixed file name; must not come from a client.
 * @returns {string} Absolute path. The folder exists afterwards.
 */
export function dataFile(name) {
  mkdirSync(FOLDER, { recursive: true });
  return join(FOLDER, name);
}

const fileOf = (name) => join(FOLDER, `${name}.json`);

/**
 * Loads the saved progress of a game.
 *
 * @param {string} name - Fixed name of the game; must not come from a client.
 * @returns {any} The saved data, or `null` if there is none. A damaged file is kept with the ending `.broken`.
 */
export function loadProgress(name) {
  const file = fileOf(name);
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    // Starting empty would overwrite progress that is merely unreadable at the moment.
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    renameSync(file, `${file}.broken`);
    console.error(`  Spielstand war beschädigt und liegt jetzt als ${name}.json.broken im Ordner save.`);
    return null;
  }
}

/**
 * Gives progress a new name, unless there already is something with that name.
 *
 * @param {string} from - Old name; must not come from a client.
 * @param {string} to - New name; must not come from a client.
 */
export function renameProgress(from, to) {
  if (existsSync(fileOf(from)) && !existsSync(fileOf(to))) {
    renameSync(fileOf(from), fileOf(to));
  }
}

/**
 * Deletes the progress of a closed lobby.
 *
 * @param {string} name - Name of the file; must not come from a client.
 */
export function deleteProgress(name) {
  rmSync(fileOf(name), { force: true });
}

/**
 * Saves the progress. The old file is replaced only after the new one is complete.
 *
 * @param {string} name - Fixed name of the game; must not come from a client.
 * @param {object} data - JSON-serializable progress.
 */
export function saveProgress(name, data) {
  const file = fileOf(name);
  try {
    mkdirSync(FOLDER, { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(data));
    renameSync(`${file}.tmp`, file);
  } catch (error) {
    console.error('  Spielstand konnte nicht gespeichert werden:', error.message);
  }
}
