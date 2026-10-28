
// Profile + expertise calls in one place.
// USE_MOCK = true  -> data is saved in browser localStorage.
// USE_MOCK = false -> data is saved through the real backend.

import { api, API, TOKEN_KEY } from "./api";

export const USE_MOCK = false;

export const OPTIONS = [
  // DOMAINS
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

  // PROGRAMMING LANGUAGES
  { category: "language", label: "Python" },
  { category: "language", label: "Java" },
  { category: "language", label: "JavaScript" },
  { category: "language", label: "TypeScript" },
  { category: "language", label: "C" },
  { category: "language", label: "C++" },
  { category: "language", label: "C#" },
  { category: "language", label: "Dart" },
  { category: "language", label: "Kotlin" },
  { category: "language", label: "Swift" },
  { category: "language", label: "PHP" },
  { category: "language", label: "Go" },
  { category: "language", label: "Rust" },
  { category: "language", label: "SQL" },
  { category: "language", label: "R" },
  { category: "language", label: "MATLAB" },

  // GENERAL SKILLS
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

  // TECHNOLOGIES AND TOOLS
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
  "Weekday mornings",
  "Weekday afternoons",
  "Weekday evenings",
  "Weekends",
  "Flexible",
];

// --------------------------------------------------
// MOCK PROFILE HELPERS
// --------------------------------------------------

const key = (zab) => `zabhub_mock_profile_${zab}`;

function read(zab) {
  try {
    return JSON.parse(localStorage.getItem(key(zab)));
  } catch {
    return null;
  }
}

function write(zab, data) {
  try {
    localStorage.setItem(key(zab), JSON.stringify(data));
  } catch {
    // Ignore browser storage errors.
  }
}

// Adds profile information to the user object in mock mode.
export function applyProfile(user) {
  if (!user || !USE_MOCK || user.role !== "student") {
    return user;
  }

  const p = read(user.zab_id);

  return {
    ...user,
    profile_completed: !!(p && p.profile_completed),
    full_name: (p && p.full_name) || user.full_name,
    batch: (p && p.batch) || user.batch,
  };
}

// --------------------------------------------------
// EXPERTISE OPTIONS
// --------------------------------------------------

export async function getOptions() {
  if (USE_MOCK) {
    return OPTIONS;
  }

  try {
    const res = await api("/profile/options");

    // Keep backend options where available.
    // Use local options for categories not yet returned by the backend.
    const categories = ["domain", "language", "skill", "tool"];
    const allOptions = [];

    for (const category of categories) {
      const backendItems = Array.isArray(res?.[category])
        ? res[category]
        : [];

      const items = backendItems.length
        ? backendItems
        : OPTIONS
            .filter((option) => option.category === category)
            .map((option) => option.label);

      allOptions.push(
        ...items.map((label) => ({
          category,
          label:
            typeof label === "string"
              ? label
              : label?.label || label?.name || "",
        })).filter((option) => option.label)
      );
    }

    return allOptions;
  } catch (err) {
    console.error(
      "Could not load backend options. Using local options.",
      err
    );

    return OPTIONS;
  }
}

// --------------------------------------------------
// PROFILE NORMALIZATION HELPERS
// --------------------------------------------------

function names(list) {
  if (typeof list === "string") {
    list = list.split(",");
  }

  return (Array.isArray(list) ? list : [])
    .map((item) => {
      if (typeof item === "string") {
        return item.trim();
      }

      if (item && typeof item === "object") {
        return (
          item.label ||
          item.name ||
          item.title ||
          item.skill ||
          item.domain ||
          item.language ||
          item.tool ||
          ""
        );
      }

      return "";
    })
    .filter(Boolean);
}

function findKey(obj, test, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 2) {
    return undefined;
  }

  for (const [key, value] of Object.entries(obj)) {
    if (
      test(key.toLowerCase()) &&
      value != null &&
      typeof value !== "boolean"
    ) {
      return value;
    }
  }

  for (const value of Object.values(obj)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const result = findKey(value, test, depth + 1);

      if (result !== undefined) {
        return result;
      }
    }
  }

  return undefined;
}

// Converts relative photo paths to full URLs.
export function photoUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return "";
  }

  if (/^(https?:|data:|blob:)/.test(value)) {
    return value;
  }

  return API + (value.startsWith("/") ? "" : "/") + value;
}

// Converts backend profile responses into a consistent format.
export function normalizeProfile(data) {
  data = data || {};

  const flat =
    Object.values(data).find(
      (value) =>
        Array.isArray(value) &&
        value.length &&
        value[0] &&
        typeof value[0] === "object" &&
        value[0].category
    ) || [];

  const byCategory = (pattern) =>
    flat.filter((item) =>
      pattern.test(String(item.category).toLowerCase())
    );

  const pick = (keyPattern, categoryPattern) => {
    const values = names(
      findKey(data, (key) => keyPattern.test(key))
    );

    return values.length ? values : names(byCategory(categoryPattern));
  };

  const bio = findKey(data, (key) => /bio|about/.test(key));
  const rawPhoto = findKey(data, (key) =>
    /photo|avatar|picture|image/.test(key)
  );

  return {
    ...data,

    photo: photoUrl(rawPhoto),

    is_visible:
      (data.profile ? data.profile.is_visible : data.is_visible) !== false,

    bio: typeof bio === "string" ? bio : "",

    domains: pick(/domain/, /domain/),

    languages: pick(/languages?/, /language/),

    skills: pick(/skills?/, /skill/),

    // Do not include programming languages in the tools fallback.
    tools: pick(/tools?|technologies|frameworks?/, /tool/),
  };
}

// True when the student has saved any profile expertise.
export function hasExpertise(profile) {
  return !!(
    profile &&
    (
      (profile.bio && profile.bio.trim()) ||
      profile.domains?.length ||
      profile.languages?.length ||
      profile.skills?.length ||
      profile.tools?.length
    )
  );
}

// --------------------------------------------------
// GET AND SAVE PROFILE
// --------------------------------------------------

export async function getProfile(user) {
  if (!USE_MOCK) {
    const data = await api("/profile/me");

    console.log("GET /profile/me ->", data);

    return normalizeProfile(data);
  }

  const profile = read(user.zab_id);

  return (
    profile || {
      bio: "",
      domains: [],
      languages: [],
      skills: [],
      tools: [],
      is_visible: true,
      looking_for_partner: true,
    }
  );
}

export async function saveProfile(user, body) {
  if (!USE_MOCK) {
    console.log("PUT /profile/me sends", body);

    const response = await api("/profile/me", {
      method: "PUT",
      body: JSON.stringify(body),
    });

    console.log("PUT /profile/me answered", response);

    return response;
  }

  const oldProfile = read(user.zab_id) || {};

  write(user.zab_id, {
    ...oldProfile,
    ...body,
    profile_completed: true,
  });
}

// --------------------------------------------------
// PROFILE PHOTO
// --------------------------------------------------

const PHOTO_FIELD = "file";

export async function uploadPhoto(file) {
  const form = new FormData();

  form.append(PHOTO_FIELD, file);

  let response;

  try {
    response = await fetch(API + "/profile/photo", {
      method: "POST",
      headers: {
        Authorization:
          "Bearer " + localStorage.getItem(TOKEN_KEY),
      },
      body: form,
    });
  } catch {
    throw new Error(
      "Cannot reach the server. Is the backend running?"
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      Array.isArray(data.detail)
        ? data.detail[0].msg
        : data.detail || "Could not upload the photo"
    );
  }

  return data;
}

export function removePhoto() {
  return api("/profile/photo", {
    method: "DELETE",
  });
}
