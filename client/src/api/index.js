const BASE = import.meta.env.VITE_API_BASE || '/api';

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const err = new Error(data?.error || `请求失败 (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  bootstrap: () => request('/bootstrap'),
  getPeriods: () => request('/periods'),
  savePeriods: (periods) => request('/periods', { method: 'PUT', body: { periods } }),

  getItems: () => request('/items'),
  createItem: (payload) => request('/items', { method: 'POST', body: payload }),
  updateItem: (id, payload) => request(`/items/${id}`, { method: 'PUT', body: payload }),
  deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),

  getSchedule: (date) => request(`/schedules/${date}`),
  createSchedule: (date, selections) => request('/schedules', { method: 'POST', body: { date, selections } }),
  patchSchedule: (id, payload) => request(`/schedules/${id}`, { method: 'PATCH', body: payload }),
  archiveSchedule: (id, mode = 'manual') => request(`/schedules/${id}/archive`, { method: 'POST', body: { mode } }),
  voidPeriod: (id, periodId, voided) =>
    request(`/schedules/${id}/periods/${periodId}/void`, { method: 'PATCH', body: { voided } }),
  voidAll: (id, voided) => request(`/schedules/${id}/void`, { method: 'PATCH', body: { voided } }),
  replacePeriodItems: (id, periodId, itemKeys) =>
    request(`/schedules/${id}/periods/${periodId}/items`, { method: 'PATCH', body: { itemKeys } }),
  fillPeriod: (id, periodKey, itemKeys) =>
    request(`/schedules/${id}/periods/${periodKey}/fill`, { method: 'PUT', body: { itemKeys } }),
  deleteSchedule: (id) => request(`/schedules/${id}`, { method: 'DELETE' }),

  getRecords: () => request('/records'),
  getRecord: (id) => request(`/records/${id}`),
  getMonth: (month) => request(`/month?month=${month}`),

  getFocusOverview: () => request('/focus/overview'),
  saveFocusSession: (payload) => request('/focus/sessions', { method: 'POST', body: payload }),
  pinFocusItem: (itemId, pinned, replaceItemId) =>
    request('/focus/pin', { method: 'POST', body: { itemId, pinned, replaceItemId } }),

  backupData: () => request('/admin/backup'),
  importData: (payload) => request('/admin/import', { method: 'POST', body: payload }),
  loadSeed: () => request('/admin/seed', { method: 'POST', body: {} }),
  clearSeed: () => request('/admin/seed/clear', { method: 'POST', body: {} }),
  clearAll: () => request('/admin/clear', { method: 'POST', body: {} }),
};
