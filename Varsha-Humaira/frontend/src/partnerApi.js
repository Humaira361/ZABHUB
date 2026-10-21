// Find Partner calls, in ONE place (same idea as profileApi.js).
//
// Profiles are REAL (they come from the database). Only "send request" is local for now,
// because that backend is not written yet: sent requests are remembered in this browser.
// When the backend is ready, only sendRequest() / getSentIds() below have to change.
import { api } from "./api";
import { normalizeProfile } from "./profileApi";

// 👇 the ONE place to change if your backend uses another path
const LIST_PATH = "/profile/students";          // GET -> list of student profiles
const ONE_PATH = (id) => `/profile/students/${id}`;   // GET -> one student profile (optional)

// Turns whatever the backend sends into one fixed shape for the screens.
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

// The list already has everything. This only tries to get fresher data, and it can NEVER
// make the profile blank: an answer that is not a real student card is ignored, and empty
// values never overwrite what the list already knows.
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

/* ---------- requests (local for now) ---------- */
const key = (me) => `zabhub_sent_requests_${me.zab_id}`;

export function getSentIds(me) {
  try { return (JSON.parse(localStorage.getItem(key(me))) || []).filter(Boolean); } catch { return []; }
}

export async function sendRequest(me, partner) {
  // TODO backend: POST /partner-requests { to_zab_id: partner.zab_id }
  if (!partner.zab_id) throw new Error("This student has no ZAB ID, so the request cannot be sent.");
  const ids = getSentIds(me);
  if (!ids.includes(partner.zab_id)) ids.push(partner.zab_id);
  try { localStorage.setItem(key(me), JSON.stringify(ids)); } catch { /* storage blocked */ }
}