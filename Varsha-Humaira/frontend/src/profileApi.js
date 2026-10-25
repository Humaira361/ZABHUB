// Profile + expertise calls, in ONE place.
// USE_MOCK = true  -> everything is saved in this browser (localStorage), no backend needed.
// USE_MOCK = false -> real backend (GET /profile/options, GET/PUT /profile/me, and /auth/me
//                     must return profile_completed). Nothing else in the screens has to change.
import { api, API, TOKEN_KEY } from "./api";

export const USE_MOCK = false;

export const OPTIONS = [
  { category: "domain", label: "Artificial Intelligence / Machine Learning" },
  { category: "domain", label: "Web Development" },
  { category: "domain", label: "Mobile Development" },
  { category: "domain", label: "Data Science" },
  { category: "domain", label: "Cybersecurity" },
  { category: "domain", label: "Internet of Things" },
  { category: "domain", label: "Cloud Computing" },
  { category: "domain", label: "Game Development" },
  { category: "domain", label: "UI / UX Design" },
  { category: "domain", label: "Software Testing" },
  { category: "domain", label: "Natural Language Processing" },
  { category: "domain", label: "Computer Vision" },
  { category: "domain", label: "Blockchain" },
  { category: "domain", label: "Augmented / Virtual Reality" },
  { category: "domain", label: "Embedded Systems" },
  { category: "domain", label: "DevOps" },
  { category: "skill", label: "Python" },
  { category: "skill", label: "Java" },
  { category: "skill", label: "JavaScript" },
  { category: "skill", label: "TypeScript" },
  { category: "skill", label: "C" },
  { category: "skill", label: "C++" },
  { category: "skill", label: "C#" },
  { category: "skill", label: "Dart" },
  { category: "skill", label: "Kotlin" },
  { category: "skill", label: "Swift" },
  { category: "skill", label: "PHP" },
  { category: "skill", label: "Go" },
  { category: "skill", label: "Rust" },
  { category: "skill", label: "SQL" },
  { category: "skill", label: "R" },
  { category: "skill", label: "MATLAB" },
  { category: "skill", label: "HTML / CSS" },
  { category: "skill", label: "Data Analysis" },
  { category: "skill", label: "Machine Learning" },
  { category: "skill", label: "Deep Learning" },
  { category: "skill", label: "UI Design" },
  { category: "skill", label: "Technical Writing" },
  { category: "skill", label: "Teamwork" },
  { category: "skill", label: "Problem Solving" },
  { category: "skill", label: "Project Management" },
  { category: "skill", label: "Database Design" },
  { category: "skill", label: "API Development" },
  { category: "skill", label: "Software Testing" },
  { category: "skill", label: "Communication" },
  { category: "skill", label: "Research" },
  { category: "skill", label: "Leadership" },
  { category: "skill", label: "Requirements Analysis" },
  { category: "tool", label: "React" },
  { category: "tool", label: "Node.js" },
  { category: "tool", label: "Flutter" },
  { category: "tool", label: "Django" },
  { category: "tool", label: "FastAPI" },
  { category: "tool", label: "Spring Boot" },
  { category: "tool", label: "PostgreSQL" },
  { category: "tool", label: "MySQL" },
  { category: "tool", label: "MongoDB" },
  { category: "tool", label: "Git / GitHub" },
  { category: "tool", label: "Docker" },
  { category: "tool", label: "Figma" },
  { category: "tool", label: "Firebase" },
  { category: "tool", label: "TensorFlow" },
  { category: "tool", label: "PyTorch" },
  { category: "tool", label: "Postman" },
  { category: "tool", label: "Jira" },
  { category: "tool", label: "VS Code" },
  { category: "tool", label: "Android Studio" },
  { category: "tool", label: "Power BI" },
  { category: "tool", label: "Jupyter" },
  { category: "tool", label: "Tailwind CSS" },
];

export const AVAILABILITY = [
  "Weekday mornings", "Weekday afternoons", "Weekday evenings", "Weekends", "Flexible",
];

const key = (zab) => `zabhub_mock_profile_${zab}`;
function read(zab) {
  try { return JSON.parse(localStorage.getItem(key(zab))); } catch { return null; }
}
function write(zab, data) {
  try { localStorage.setItem(key(zab), JSON.stringify(data)); } catch { /* storage blocked: ignore */ }
}

// Put on the user object right after it is loaded: adds profile_completed (and the edited name/batch)
export function applyProfile(user) {
  if (!user || !USE_MOCK || user.role !== "student") return user;
  const p = read(user.zab_id);
  return {
    ...user,
    profile_completed: !!(p && p.profile_completed),
    full_name: (p && p.full_name) || user.full_name,
    batch: (p && p.batch) || user.batch,
  };
}

export async function getOptions() {
  if (USE_MOCK) return OPTIONS;

  try {
    // Backend se data mangwayen
    const res = await api("/profile/options");

    let allOptions = [];
    // Backend list of strings bhejta hai, hum unhein { category, label } mein convert karte hain
    if (res.domain && res.domain.length > 0) allOptions.push(...res.domain.map(l => ({ category: "domain", label: l })));
    if (res.skill && res.skill.length > 0) allOptions.push(...res.skill.map(l => ({ category: "skill", label: l })));
    if (res.tool && res.tool.length > 0) allOptions.push(...res.tool.map(l => ({ category: "tool", label: l })));

    // Agar database khali hai (yani allOptions.length 0 hai), toh local OPTIONS list use karein
    if (allOptions.length === 0) {
      console.warn("Database empty hai, frontend wali local list use ho rahi hai.");
      return OPTIONS;
    }
    return allOptions;
  } catch (err) {
    console.error("Backend error, local list use ho rahi hai", err);
    return OPTIONS; // Agar backend band ho toh bhi local list dikhaye
  }
}

// The backend may name or shape things differently (strings or {label}/{name} objects, "about"
// instead of "bio", values nested one level down...). This turns whatever comes back into
// { bio, domains[], skills[], tools[] } so the screens always get the same thing.
function names(list) {
  if (typeof list === "string") list = list.split(",");
  return (Array.isArray(list) ? list : [])
    .map((x) => (typeof x === "string" ? x.trim() : x && (x.label || x.name || x.title || x.skill || x.domain || x.tool)))
    .filter(Boolean);
}
function findKey(obj, test, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 2) return undefined;
  for (const [k, v] of Object.entries(obj)) {
    if (test(k.toLowerCase()) && v != null && typeof v !== "boolean") return v;
  }
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const r = findKey(v, test, depth + 1);
      if (r !== undefined) return r;
    }
  }
  return undefined;
}
// "/uploads/x.jpg" -> "http://localhost:8000/uploads/x.jpg"; full links are kept as they are
export function photoUrl(v) {
  if (typeof v !== "string" || !v.trim()) return "";
  if (/^(https?:|data:|blob:)/.test(v)) return v;
  return API + (v.startsWith("/") ? "" : "/") + v;
}

export function normalizeProfile(d) {
  d = d || {};
  // one flat list of { category, label } ?
  const flat = Object.values(d).find((v) => Array.isArray(v) && v.length && v[0] && typeof v[0] === "object" && v[0].category) || [];
  const by = (re) => flat.filter((x) => re.test(String(x.category).toLowerCase()));
  const pick = (keyRe, catRe) => {
    const arr = names(findKey(d, (k) => keyRe.test(k)));
    return arr.length ? arr : names(by(catRe));
  };
  const bio = findKey(d, (k) => /bio|about/.test(k));
  const rawPhoto = findKey(d, (k) => /photo|avatar|picture|image/.test(k));
  return {
    ...d,
    photo: photoUrl(rawPhoto),
    is_visible: (d.profile ? d.profile.is_visible : d.is_visible) !== false,   // NEW: shown in Find Partner?
    bio: typeof bio === "string" ? bio : "",
    domains: pick(/domain/, /domain/),
    skills: pick(/skill/, /skill/),
    tools: pick(/tool|technolog|framework/, /tool|language/),
  };
}

// true when the student has saved anything at all
export function hasExpertise(p) {
  return !!(p && ((p.bio && p.bio.trim()) || p.domains?.length || p.skills?.length || p.tools?.length));
}

export async function getProfile(user) {
  // Backend ka rasta /profile/me hai
  if (!USE_MOCK) {
    const data = await api("/profile/me");
    console.log("GET /profile/me ->", data);   // check this in the browser console if sections look empty
    return normalizeProfile(data);
  }
  const p = read(user.zab_id);
  return p || { bio: "", domains: [], skills: [], tools: [], is_visible: true, looking_for_partner: true };
}

export async function saveProfile(user, body) {
  // Backend ka rasta /profile/me hai
  if (!USE_MOCK) {
    console.log("PUT /profile/me sends", body);
    const r = await api("/profile/me", { method: "PUT", body: JSON.stringify(body) });
    console.log("PUT /profile/me answered", r);
    return r;
  }
  const old = read(user.zab_id) || {};
  write(user.zab_id, { ...old, ...body, profile_completed: true });
}

/* ---------- profile photo (POST / DELETE /profile/photo) ---------- */
// The name of the file field in the backend. If the upload answers "Field required",
// open http://localhost:8000/docs -> POST /profile/photo and put the field's name here.
const PHOTO_FIELD = "file";

export async function uploadPhoto(file) {
  const form = new FormData();
  form.append(PHOTO_FIELD, file);
  let res;
  try {
    // no "Content-Type" here: the browser sets it (with the boundary) for a file upload
    res = await fetch(API + "/profile/photo", {
      method: "POST",
      headers: { Authorization: "Bearer " + localStorage.getItem(TOKEN_KEY) },
      body: form,
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(Array.isArray(data.detail) ? data.detail[0].msg : data.detail || "Could not upload the photo");
  }
  return data;
}

export function removePhoto() {
  return api("/profile/photo", { method: "DELETE" });
}