// In development, requests are forwarded to the backend via the "proxy"
// entry in package.json, so relative paths reach it correctly regardless
// of whether the page itself is being viewed through a host/port the
// browser can otherwise reach directly (e.g. a preview environment that
// only exposes the frontend's own origin). REACT_APP_API_BASE remains
// available as an explicit override for anyone who does need to point at
// a different backend origin.
const API_BASE = process.env.REACT_APP_API_BASE || '';

async function request(path, options) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });

  const contentType = res.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => null);
  }

  if (!res.ok || data === null) {
    const message = (data && data.error) || `Request to ${path} failed with ${res.status}`;
    throw new Error(message);
  }
  return data;
}

export function getProjects() {
  return request('/api/projects');
}

export function createProject(name, budget) {
  return request('/api/projects', { method: 'POST', body: JSON.stringify({ name, budget }) });
}

export function deleteProject(id) {
  return request(`/api/projects/${id}`, { method: 'DELETE' });
}

export function addMilestone(projectId, title, percent) {
  return request(`/api/projects/${projectId}/milestones`, {
    method: 'POST',
    body: JSON.stringify({ title, percent })
  });
}

export function payMilestone(projectId, milestoneId) {
  return request(`/api/projects/${projectId}/milestones/${milestoneId}/pay`, { method: 'PUT' });
}

export function removeMilestone(projectId, milestoneId) {
  return request(`/api/projects/${projectId}/milestones/${milestoneId}`, { method: 'DELETE' });
}
