/**
 * Request header the proxy sets to the page's path and query, so a page
 * guard can send a session on (to the two-factor step) and back again.
 * The proxy overwrites any value a client sends.
 */
export const REQUEST_PATH_HEADER = 'x-pts-request-path'
