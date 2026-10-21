import { ROLE_NAMES } from "../constants";
import AppShell from "../components/AppShell";
import { getSentIds } from "../partnerApi";

function Row({ label, value }) {
  return (
    <div className="row">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <b>{value}</b>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <div className="panel">
      <div className="panel-head"><h2>{title}</h2></div>
      <div className="panel-body">{children}</div>
    </div>
  );
}

export default function Home({ user, onLogout, onNavigate }) {
  const isStudent = user.role === "student";
  const sentCount = isStudent ? getSentIds(user).length : 0;

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="home">
      <main className="page">
        <h1>Welcome, {user.full_name}</h1>
        <p className="lead">{ROLE_NAMES[user.role]} · {user.campus} campus</p>

        {isStudent && (
          <div className="stats">
            <Stat label="Profile" value="Completed" />
            <Stat label="Group" value="Not formed" hint="Find a partner to start" />
            <Stat label="Requests sent" value={sentCount} />
            <Stat label="Supervisor" value="Not assigned" />
          </div>
        )}

        <div className="dash-grid">
          {isStudent && (
            <Panel title="Next step">
              <p className="sec-text pad">Find a project partner. Open a profile to see skills and tools, then send a request.</p>
              <div className="pad-b">
                <button type="button" className="btn-navy" onClick={() => onNavigate("partners")}>Find partner</button>
              </div>
            </Panel>
          )}
          <Panel title="Announcements">
            <p className="muted pad">No announcements yet.</p>
          </Panel>
          <Panel title="Upcoming deadlines">
            <p className="muted pad">No deadlines have been set yet.</p>
          </Panel>
          <Panel title="Your details">
            <Row label="ZAB ID" value={user.zab_id} />
            <Row label="E-mail" value={user.email} />
            <Row label="Role" value={ROLE_NAMES[user.role]} />
            <Row label="Campus" value={user.campus} />
            {user.program && <Row label="Program" value={user.program} />}
            {isStudent && user.batch && <Row label="Batch" value={user.batch} />}
          </Panel>
        </div>
      </main>
    </AppShell>
  );
}