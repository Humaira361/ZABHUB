export const API = "http://localhost:8000";
export const TOKEN_KEY = "zabhub_token";

let onUnauthorized = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

function readError(data) {
  if (Array.isArray(data.detail)) return data.detail[0].msg;
  return data.detail || "Something went wrong";
}

export async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = "Bearer " + token;

  let res;
  try {
    res = await fetch(API + path, { ...options, headers });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && path !== "/auth/login" && onUnauthorized) onUnauthorized();

  if (!res.ok) {
    const error = new Error(readError(data));
    error.status = res.status;   
    throw error;
  }
  return data;
}