import { useEffect, useState } from "react";
import { getOptions } from "../profileApi";
import PersonDetails from "./PersonDetails";

const LIMITS = { domains: 3, skills: 10, tools: 10 };
const BIO_MAX = 160;

// dropdown + "Add your own" + chips with x
function Picker({ title, placeholder, max, options, items, onChange }) {
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState("");
  const full = items.length >= max;
  const available = options.filter((o) => !items.includes(o));

  function add(raw) {
    const v = raw.trim();
    if (!v || full) return;
    if (items.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    onChange([...items, v]);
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
        <span className={"count" + (full ? " full" : "")}>{items.length} of {max}</span>
      </div>

      <div className="picker">
        <select
          className="input"
          value=""
          disabled={full}
          onChange={(e) => add(e.target.value)}
        >
          <option value="" disabled>{full ? "Limit reached" : placeholder}</option>
          {available.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <button type="button" className="btn-small" disabled={full} onClick={() => setAdding((a) => !a)}>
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
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
          />
          <button type="button" className="btn-small" onClick={addCustom}>Add</button>
        </div>
      )}

      {items.length > 0 && (
        <div className="chips">
          {items.map((x) => (
            <span key={x} className="chip">
              {x}
              <button type="button" aria-label={"Remove " + x} onClick={() => onChange(items.filter((i) => i !== x))}>×</button>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export default function ExpertiseForm({ user, initial = {}, onSave, onCancel, submitLabel = "Save changes", cancelLabel = "Cancel" }) {
  const [bio, setBio] = useState(initial.bio || "");
  const [domains, setDomains] = useState(initial.domains || []);
  const [skills, setSkills] = useState(initial.skills || []);
  const [tools, setTools] = useState(initial.tools || []);
  const [visible, setVisible] = useState(initial.is_visible ?? true);   // shown in Find Partner?
  const [options, setOptions] = useState({ domain: [], skill: [], tool: [] });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getOptions().then((list) => {
      const pick = (...cats) => list.filter((o) => cats.includes(o.category)).map((o) => o.label);
      setOptions({ domain: pick("domain"), skill: pick("skill"), tool: pick("tool") });
    });
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (domains.length === 0) return setError("Pick at least one domain.");
    if (skills.length === 0) return setError("Pick at least one skill.");
    setSaving(true);
    try {
      await onSave({
        bio: bio.trim(),
        domains,
        skills,
        tools,
        is_visible: visible,
      });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form className="sheet" onSubmit={handleSubmit}>
      <PersonDetails user={user} photo={initial.photo} note="Name, ZAB ID, program, batch, campus and e-mail come from your account and cannot be changed here." />

      <section className="sec">
        <h3>About you</h3>
        <textarea
          className="input"
          value={bio}
          maxLength={BIO_MAX}
          onChange={(e) => setBio(e.target.value)}
          placeholder="What do you work on, and what kind of teammate are you looking for?"
        />
        <div className="count right">{bio.length} / {BIO_MAX}</div>
      </section>

      <Picker title="Domains" placeholder="Select a domain" max={LIMITS.domains}
              options={options.domain} items={domains} onChange={setDomains} />
      <Picker title="Skills" placeholder="Select a skill" max={LIMITS.skills}
              options={options.skill} items={skills} onChange={setSkills} />
      <Picker title="Technologies and tools" placeholder="Select a technology" max={LIMITS.tools}
              options={options.tool} items={tools} onChange={setTools} />

      <section className="sec">
        <h3>Partner Finder</h3>
        <label className="tog">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
          <span>
            <b>Show my profile in Find Partner</b>
            <small>Other students can see you and send a partner request. Turn this off if you already have a partner.</small>
          </span>
        </label>
      </section>

      {error && <div className="error">{error}</div>}

      <div className="actions">
        <button className="btn" type="submit" disabled={saving}>{saving ? "Saving..." : submitLabel}</button>
        {onCancel && <button className="btn-small" type="button" onClick={onCancel}>{cancelLabel}</button>}
      </div>
    </form>
  );
}