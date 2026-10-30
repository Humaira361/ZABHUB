import { useEffect, useState } from "react";
import { getOptions } from "../profileApi";
import PersonDetails from "./PersonDetails";

const LIMITS = {
  domains: 3,
  languages: 10,
  skills: 10,
  tools: 10,
};

const BIO_MAX = 160;

// Dropdown + "Add your own" + removable chips
function Picker({ title, placeholder, max, options, items, onChange }) {
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState("");
  const full = items.length >= max;
  const available = options.filter((option) => !items.includes(option));

  function add(raw) {
    const value = raw.trim();

    if (!value || full) return;

    if (items.some((item) => item.toLowerCase() === value.toLowerCase())) {
      return;
    }

    onChange([...items, value]);
  }

  function addCustom() {
    add(custom);
    setCustom("");
    setAdding(false);
  }

  return (
    <section className="sec">
      <div className="sec-head">
        <h3>{title}</h3>

        <span className={"count" + (full ? " full" : "")}>
          {items.length} of {max}
        </span>
      </div>

      <div className="picker">
        <select
          className="input"
          value=""
          disabled={full}
          onChange={(event) => add(event.target.value)}
        >
          <option value="" disabled>
            {full ? "Limit reached" : placeholder}
          </option>

          {available.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="btn-small"
          disabled={full}
          onClick={() => setAdding((current) => !current)}
        >
          + Add your own
        </button>
      </div>

      {adding && (
        <div className="custom">
          <input
            className="input"
            autoFocus
            value={custom}
            maxLength={80}
            placeholder="Type and press Enter"
            onChange={(event) => setCustom(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCustom();
              }
            }}
          />

          <button
            type="button"
            className="btn-small"
            onClick={addCustom}
          >
            Add
          </button>
        </div>
      )}

      {items.length > 0 && (
        <div className="chips">
          {items.map((item) => (
            <span key={item} className="chip">
              {item}

              <button
                type="button"
                aria-label={"Remove " + item}
                onClick={() =>
                  onChange(items.filter((value) => value !== item))
                }
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export default function ExpertiseForm({
  user,
  initial = {},
  onSave,
  onCancel,
  submitLabel = "Save changes",
  cancelLabel = "Cancel",
}) {
  const [bio, setBio] = useState(initial.bio || "");
  const [domains, setDomains] = useState(initial.domains || []);
  const [languages, setLanguages] = useState(initial.languages || []);
  const [skills, setSkills] = useState(initial.skills || []);
  const [tools, setTools] = useState(initial.tools || []);

  const [visible, setVisible] = useState(initial.is_visible ?? true);

  const [options, setOptions] = useState({
    domain: [],
    language: [],
    skill: [],
    tool: [],
  });

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    getOptions()
      .then((list) => {
        if (!active) return;

        const pick = (category) =>
          list
            .filter((option) => option.category === category)
            .map((option) => option.label);

        setOptions({
          domain: pick("domain"),
          language: pick("language"),
          skill: pick("skill"),
          tool: pick("tool"),
        });
      })
      .catch((err) => {
        console.error("Could not load expertise options:", err);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (domains.length === 0) {
      setError("Pick at least one domain.");
      return;
    }

    if (domains.length > LIMITS.domains) {
      setError("You can select a maximum of 3 domains.");
      return;
    }

    if (languages.length === 0) {
      setError("Pick at least one programming language.");
      return;
    }

    if (languages.length > LIMITS.languages) {
      setError("You can select a maximum of 10 programming languages.");
      return;
    }

    if (skills.length === 0) {
      setError("Pick at least one skill.");
      return;
    }

    if (skills.length > LIMITS.skills) {
      setError("You can select a maximum of 10 skills.");
      return;
    }

    if (tools.length > LIMITS.tools) {
      setError("You can select a maximum of 10 technologies and tools.");
      return;
    }

    setSaving(true);

    try {
      await onSave({
        bio: bio.trim(),
        domains,
        languages,
        skills,
        tools,
        is_visible: visible,
      });
    } catch (err) {
      setError(err.message || "Could not save your profile.");
      setSaving(false);
    }
  }

  return (
    <form className="sheet" onSubmit={handleSubmit}>
      <PersonDetails
        user={user}
        photo={initial.photo}
        note="Name, ZAB ID, program, batch, campus and e-mail come from your account and cannot be changed here."
      />

      <section className="sec">
        <h3>About you</h3>

        <textarea
          className="input"
          value={bio}
          maxLength={BIO_MAX}
          onChange={(event) => setBio(event.target.value)}
          placeholder="What do you work on, and what kind of teammate are you looking for?"
        />

        <div className="count right">
          {bio.length} / {BIO_MAX}
        </div>
      </section>

      <Picker
        title="Domains"
        placeholder="Select a domain"
        max={LIMITS.domains}
        options={options.domain}
        items={domains}
        onChange={setDomains}
      />

      <Picker
        title="Programming Languages"
        placeholder="Select a programming language"
        max={LIMITS.languages}
        options={options.language}
        items={languages}
        onChange={setLanguages}
      />

      <Picker
        title="Skills"
        placeholder="Select a skill"
        max={LIMITS.skills}
        options={options.skill}
        items={skills}
        onChange={setSkills}
      />

      <Picker
        title="Technologies and tools"
        placeholder="Select a technology or tool"
        max={LIMITS.tools}
        options={options.tool}
        items={tools}
        onChange={setTools}
      />

      <section className="sec">
        <h3>Partner Finder</h3>

        <label className="tog">
          <input
            type="checkbox"
            checked={visible}
            onChange={(event) => setVisible(event.target.checked)}
          />

          <span>
            <b>Show my profile in Find Partner</b>

            <small>
              Other students can see you and send a partner request.
              Turn this off if you already have a partner.
            </small>
          </span>
        </label>
      </section>

      {error && <div className="error">{error}</div>}

      <div className="actions">
        <button className="btn" type="submit" disabled={saving}>
          {saving ? "Saving..." : submitLabel}
        </button>

        {onCancel && (
          <button
            className="btn-small"
            type="button"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
        )}
      </div>
    </form>
  );
}