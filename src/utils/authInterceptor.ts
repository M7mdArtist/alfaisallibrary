/**
 * Utility to extract authentication headers from active session in localStorage (faisal_library_user).
 * Can be safely imported and used anywhere without modifying global window.fetch.
 */
export function getStoredAuthHeaders(): Record<string, string> {
  try {
    const rawUser = localStorage.getItem('faisal_library_user');
    if (!rawUser) return {};
    const user = JSON.parse(rawUser);
    if (!user) return {};

    const headers: Record<string, string> = {};
    const token = localStorage.getItem('faisal_library_token');
    if (token) {
      headers['authorization'] = `Bearer ${token}`;
      headers['x-auth-token'] = token;
    }
    if (user.id) headers['x-caller-id'] = String(user.id);
    if (user.full_name || user.username) {
      headers['x-caller-name'] = encodeURIComponent(user.full_name || user.username);
    }
    if (user.role) headers['x-caller-role'] = user.role;
    if (user.username) headers['x-caller-username'] = encodeURIComponent(user.username);
    return headers;
  } catch {
    return {};
  }
}
