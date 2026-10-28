import { useEffect, useState } from "react";
import { getProfile, saveProfile, uploadPhoto, removePhoto } from "../profileApi";
import AppShell from "../components/AppShell";
import PersonDetails from "../components/PersonDetails";
import ExpertiseForm from "../components/ExpertiseForm";

function Tags({ items }) {
  return items && items.length
    ? <div className="chips">{items.map((x) => <span key={x} className="chip">{x}</span>)}</div>
    : <span className="muted">Nothing added yet</span>;
}

function Section({ title, children }) {
  return (
    <section className="sec">
      <div className="sec-head">
        <h3>{title}</h3>
      </div>
      {children}
    </section>
  );
}

export default function Profile({ user, onLogout, onNavigate, onUpdated }) {
  const [p, setP] = useState(null);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [ver, setVer] = useState(0);              // changes after a new photo, so the browser reloads the picture
  const [photoBusy, setPhotoBusy] = useState(false);

  const load = () => getProfile(user).then(setP).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  // errors are thrown on purpose: the form shows them next to the Save button
  async function save(body) {
    await saveProfile(user, body);
    await load();
    await onUpdated();
    setEditing(false);
    setToast("Profile updated successfully!");
    setTimeout(() => setToast(""), 3000);
  }

  const isStudent = user.role === "student";

  function flash(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  async function changePhoto(file) {
    setError("");
    if (!/^image\/(jpeg|png)$/.test(file.type)) return setError("Only JPG or PNG photos are allowed.");
    if (file.size > 2 * 1024 * 1024) return setError("The photo must be 2 MB or smaller.");
    setPhotoBusy(true);
    try {
      await uploadPhoto(file);
      await load();
      await onUpdated();
      setVer(Date.now());
      flash("Photo updated.");
    } catch (e) {
      setError(e.message);
    }
    setPhotoBusy(false);
  }

  async function dropPhoto() {
    setError("");
    setPhotoBusy(true);
    try {
      await removePhoto();
      await load();
      await onUpdated();
      setVer(Date.now());
      flash("Photo removed.");
    } catch (e) {
      setError(e.message);
    }
    setPhotoBusy(false);
  }

  const photo = p && p.photo ? (p.photo.startsWith("data:") ? p.photo : p.photo + (p.photo.includes("?") ? "&" : "?") + "v=" + ver) : "";

  // clicking "My profile" in the sidebar / avatar while editing returns to the profile view
  function navigate(key) {
    if (key === "profile") return setEditing(false);
    onNavigate(key);
  }

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={navigate} active="profile">
      <main className="page">
        <button type="button" className="btn-back"
                onClick={editing ? () => setEditing(false) : () => onNavigate("home")}>
          <span aria-hidden="true">&larr;</span> Back
        </button>

        {editing && p ? (
          <>
            <h1>Edit profile</h1>
            <p className="lead">Keep your profile up to date so other students can find you.</p>
            <ExpertiseForm user={user} initial={p} onSave={save}
                           onCancel={() => setEditing(false)} submitLabel="Save changes" />
          </>
        ) : (
          <>
            <div className="page-head">
              <div>
                <h1>My profile</h1>
                <p className="lead">Your details and expertise.</p>
              </div>
              {isStudent && p && <button type="button" className="btn-navy" onClick={() => setEditing(true)}>Edit profile</button>}
            </div>
            {toast && <div className="success">{toast}</div>}
            {error && <div className="error">{error}</div>}

            {/* the details show instantly (they come from the login), the expertise fills in when loaded */}
            <div className="sheet">
              <PersonDetails user={user} photo={photo} busy={photoBusy}
                             onPhotoPick={p ? changePhoto : undefined} onPhotoRemove={dropPhoto} />

              {isStudent && !p && !error && (
                <section className="sec"><span className="muted">Loading your profile...</span></section>
              )}

              {isStudent && p && (
                <>
                  <Section title="About">
                    {p.bio ? <p className="sec-text">{p.bio}</p> : <span className="muted">Nothing added yet</span>}
                  </Section>
                  <Section title="Domains"><Tags items={p.domains} /></Section>
                  <Section title="Programming Languages"><Tags items={p.languages} /></Section>
                  <Section title="Skills"><Tags items={p.skills} /></Section>
                  <Section title="Technologies and tools"><Tags items={p.tools} /></Section>
                  <Section title="Partner Finder">
                    <p className="sec-text">
                      {p.is_visible ? "Visible in Find Partner" : "Hidden from Find Partner"}
                    </p>
                  </Section>
                </>
              )}
            </div>
          </>
        )}
      </main>
    </AppShell>
  );
}