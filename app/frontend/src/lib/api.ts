// Get API base URL from environment variable
export const getApiUrl = () => {
  return import.meta.env.VITE_API_URL || 'http://localhost:3000';
};

export const getAbsoluteApiUrl = () => {
  const apiUrl = getApiUrl();
  if (typeof window === 'undefined') return apiUrl.replace(/\/$/, '');
  return new URL(apiUrl, window.location.origin).toString().replace(/\/$/, '');
};

export const getMockUrl = (projectToken: string, endpointPath = '', absolute = false) => {
  const baseUrl = absolute ? getAbsoluteApiUrl() : getApiUrl().replace(/\/$/, '');
  const path = endpointPath && !endpointPath.startsWith('/') ? `/${endpointPath}` : endpointPath;
  return `${baseUrl}/mock/${encodeURIComponent(projectToken)}${path}`;
};
