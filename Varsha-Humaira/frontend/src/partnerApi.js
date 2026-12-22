import { api } from "./api";
import { normalizeProfile } from "./profileApi";

const LIST_PATH = "/profile/students";      
const ONE_PATH = (id) => `/profile/students/${id}`;  

function shape(d) {
  const p = normalizeProfile(d);
  const u = d.user || {};
  return {
    ...p,
    id: d.user_id ?? d.id ?? d.zab_id ?? u.zab_id,
    zab_id: String(d.zab_id ?? u.zab_id ?? ""),
    full_name: d.full_name ?? u.full_name ?? "Unnamed student",
    email: d.email ?? u.email ?? "",
    program: d.program ?? u.program ?? "",
    batch: d.batch ?? u.batch ?? "",
    campus: d.campus ?? u.campus ?? "",
    role: d.role ?? u.role ?? "student",
    visible: d.is_visible !== false,
    looking: d.looking_for_partner !== false,
  };
}

export async function listPartners(me) {
  const res = await api(LIST_PATH);
  const arr = Array.isArray(res) ? res : res.items || res.profiles || res.students || res.results || [];
  return arr
    .map(shape)
    .filter((s) => s.role === "student" && s.visible && s.zab_id !== String(me.zab_id));
}

export async function getPartner(summary) {
  try {
    const res = await api(ONE_PATH(summary.id));
    const fresh = shape(res);
    if (!fresh.zab_id || fresh.full_name === "Unnamed student") return summary;
    const merged = { ...summary };
    for (const [k, v] of Object.entries(fresh)) {
      const empty = v == null || v === "" || (Array.isArray(v) && v.length === 0);
      if (!empty) merged[k] = v;
    }
    return merged;
  } catch {
    return summary;
  }
}

// my waiting requests as { zab_id: request id }
export async function getSentRequests() {
  try {
    const list = await api("/partner-requests/sent");
    return Object.fromEntries(list.map((r) => [String(r.zab_id), r.id]));
  } catch {
    return {};
  }
}

export async function sendRequest(me, partner) {
  if (!partner.zab_id) throw new Error("This student has no ZAB ID, so the request cannot be sent.");
  return api("/partner-requests", { method: "POST", body: JSON.stringify({ to_zab_id: partner.zab_id }) });
}

export const acceptRequest = (id) => api(`/partner-requests/${id}/accept`, { method: "POST" });
export const cancelRequest = (id) => api(`/partner-requests/${id}/cancel`, { method: "POST" });
export const declineRequest = (id) => api(`/partner-requests/${id}/decline`, { method: "POST" });
