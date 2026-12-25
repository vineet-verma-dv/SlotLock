export const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3002";

export function authHeaders(extra = {}) {
  const token = localStorage.getItem("token");
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}
