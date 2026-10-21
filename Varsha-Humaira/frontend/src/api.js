// Address of the FastAPI backend
export const API = "http://localhost:8000";
export const TOKEN_KEY = "zabhub_token";

// App.jsx gives us a function that logs the user out. We call it when the server says
// "your token is no longer valid" (for example after it expired).
let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

function readError(data) {
  // validation errors come as a list, our own errors as plain text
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

  // 401 on any page except the login form itself = the saved token is expired or invalid
  if (res.status === 401 && path !== "/auth/login" && onUnauthorized) onUnauthorized();

  if (!res.ok) {
    const error = new Error(readError(data));
    error.status = res.status;   // App.jsx uses this to tell a 401 from other errors
    throw error;
  }
  return data;
}