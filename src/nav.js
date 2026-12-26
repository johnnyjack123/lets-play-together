/** Place in a page where the server inserts the link to the administration, only for the administrator. */
export const ADMIN_SLOT = '<!--admin-->';

const LINKS = { '/': 'Spiele', '/lobby': 'Lobby', '/#freunde': 'Freunde', '/konto': 'Konto' };
const item = (path, title, active) => `<a href="${path}"${path === active ? ' aria-current="page"' : ''}${title === 'Freunde' ? ' data-friends' : ''}>${title}</a>`;

/**
 * Link to the administration.
 *
 * @param {string} active - Path of the page that shows it.
 * @returns {string} HTML for `ADMIN_SLOT`.
 */
export const adminLink = (active) => item('/verwaltung', 'Verwaltung', active);

/**
 * Navigation bar of all pages outside the games. The page also has to load `/social.js` for the friends menu.
 *
 * @param {string} active - Path of the current page.
 * @returns {string} HTML.
 */
export const nav = (active) => `<nav class="nav" aria-label="Hauptmenü">${Object.entries(LINKS).map(([path, title]) => item(path, title, active)).join('')}${ADMIN_SLOT}<a href="#" data-news aria-label="Benachrichtigungen">🔔</a></nav>`;
