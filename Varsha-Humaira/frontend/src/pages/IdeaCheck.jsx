import { useState } from "react";
import { api } from "../api";
import AppShell from "../components/AppShell";
import SimilarityGraph from "../components/SimilarityGraph";
import "../IdeaCheck.css";

const MIN_DESC = 30;    // same limit as the backend
const MAX_DESC = 4000;
const MIN_MATCH = 45;   

const LEVEL_TEXT = {
  Low: "No close match in the archive. Your idea looks different from the past projects.",
  Medium: "Some archived projects are similar to your idea. Read them and make sure yours is clearly different.",
  High: "A very similar project already exists in the archive. Please change your idea or its focus.",
};

export default function IdeaCheck({ user, onLogout, onNavigate }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const descLen = description.trim().length;
  const ready = title.trim().length >= 3 && descLen >= MIN_DESC && !busy;

  async function check() {
    if (!ready) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const data = await api("/idea-check", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), description: description.trim() }),
      });
      const matches = data.matches.filter((m) => m.similarity >= MIN_MATCH);
      setResult({ ...data, matches, level: matches.length ? data.level : "Low" });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function clearAll() {
    setTitle("");
    setDescription("");
    setResult(null);
    setError("");
  }

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="overlap">
      <main className="page">
        <h1>Idea overlap check</h1>
        <p className="lead">
          Write your project idea and see how much it overlaps with past final year projects in the archive.
        </p>

        <div className="ideac-card">
          <label className="ideac-label" htmlFor="idea-title">Project title</label>
          <input
            id="idea-title"
            className="input"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="For example: Smart FYP management portal"
          />

          <label className="ideac-label" htmlFor="idea-desc">Description</label>
          <textarea
            id="idea-desc"
            className="input ideac-text"
            rows={7}
            value={description}
            maxLength={MAX_DESC}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What will the project do, who will use it and how? A few sentences give the best result."
          />
          <div className={"ideac-count" + (descLen > 0 && descLen < MIN_DESC ? " warn" : "")}>
            {descLen < MIN_DESC
              ? `${descLen} / ${MIN_DESC} characters minimum`
              : `${descLen} / ${MAX_DESC}`}
          </div>

          <div className="ideac-actions">
            <button type="button" className="ideac-btn" onClick={check} disabled={!ready}>
              {busy ? "Checking..." : "Check"}
            </button>
            {(title || description || result) && !busy && (
              <button type="button" className="btn-back" onClick={clearAll}>Clear</button>
            )}
          </div>
          {busy && (
            <p className="muted ideac-wait">
              Comparing with the archive. The very first check can take a minute while the model loads.
            </p>
          )}
        </div>

        {error && <div className="error" style={{ marginTop: 16 }}>{error}</div>}

        {result && (
          <section className="ideac-result" aria-live="polite">
            <div className="ideac-summary">
              <span className={`ideac-level ideac-${result.level.toLowerCase()}`}>
                {result.level} overlap
              </span>
              <span className="ideac-best">Closest match: {result.best_match}%</span>
            </div>
            <p className="ideac-msg">{LEVEL_TEXT[result.level]}</p>

            {result.matches.length > 0 && (
              <>
                <SimilarityGraph items={result.matches} />

                <h2 className="ideac-sub">Most similar archived projects</h2>
                <div className="ideac-list">
                  {result.matches.map((m, i) => (
                    <article className="ideac-item" key={i}>
                      <div className="ideac-item-head">
                        <b>{m.project_name}</b>
                        <span className="ideac-pct">{m.similarity}%</span>
                      </div>
                      <div className="ideac-bar" aria-hidden="true">
                        <span style={{ width: Math.min(100, m.similarity) + "%" }} />
                      </div>
                      <div className="ideac-meta">
                        {m.batches.length > 0 && <span className="ideac-chip">Batch {m.batches.join(" / ")}</span>}
                        {m.fyp_year && <span className="ideac-chip">FYP {m.fyp_year}</span>}
                        {m.domains.map((d) => <span className="ideac-chip" key={d}>{d}</span>)}
                      </div>
                      {m.description && <p className="ideac-desc">{m.description}</p>}
                    </article>
                  ))}
                </div>
              </>
            )}
            <p className="muted ideac-foot">Compared with {result.archive_size} archived projects.</p>
          </section>
        )}
      </main>
    </AppShell>
  );
}