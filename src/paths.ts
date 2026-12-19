/** Where the site lives: "/" on its own address, "/cricvis/" on GitHub Pages. Always ends in a slash. */
export const HOME = import.meta.env.BASE_URL;
export const PLANNER = `${HOME}planner/`;
/** The browser keeps the sign-in session under this name; it exists only while someone is signed in. */
export const SESSION_KEY = 'cav-auth';
