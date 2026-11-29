export function normalizeApiBaseUrl(value) {
  const baseUrl = String(value || '').trim().replace(/\/+$/, '');
  if (!baseUrl) return '';
  return /(?:\/api)+$/i.test(baseUrl) ? baseUrl.replace(/(?:\/api)+$/i, '/api') : `${baseUrl}/api`;
}
