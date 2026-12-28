export function clearAuthSession(storage) {
  if (!storage || typeof storage.removeItem !== 'function') {
    throw new TypeError('A session storage interface is required');
  }
  storage.removeItem('cp_access');
  storage.removeItem('cp_refresh');
}
