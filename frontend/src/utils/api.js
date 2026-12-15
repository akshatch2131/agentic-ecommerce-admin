import axios from 'axios';

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
if (!API_BASE) {
  console.error('Missing required frontend environment variable: VITE_API_URL');
}

const api = axios.create({
  baseURL: API_BASE,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * Trigger an authenticated binary file download via Axios blob.
 */
export async function downloadFile(urlPath, filename) {
  const res = await api.get(urlPath, { responseType: 'blob' });
  const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}

export default api;
