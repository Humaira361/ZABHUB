import { useEffect, useState } from "react";
import TopBar from "./TopBar";

// Every logged-in page (dashboard, find partner, profile...) sits inside this:
// TopBar on top (with the hamburger), the menu opens as a drawer on the left, the page below.
// "soon: true" items are the features that come later. They are already in the
// menu so the dashboard looks final; they switch on when the feature is built.
const NAV = [
  { key: "home", label: "Dashboard" },
  { key: "partners", label: "Find partner", roles: ["student"] },
  { key: "supervisors", label: "Find supervisor", roles: ["student"], soon: true },
  { key: "overlap", label: "Idea overlap check", roles: ["student"], soon: true },
  { key: "archive", label: "Project archive", soon: true },
  { key: "proposal", label: "Proposal", roles: ["student"], soon: true },
  { key: "profile", label: "My profile" },
];

export default function AppShell({ user, onLogout, onNavigate, active, children }) {
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => !n.roles || n.roles.includes(user.role));

  // Esc closes the menu
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function go(key) {
    setOpen(false);
    onNavigate(key);
  }

  return (
    <div>
      <TopBar user={user} onLogout={onLogout} onProfile={() => go("profile")} onMenu={() => setOpen(true)} />

      <div className={"drawer-shade" + (open ? " on" : "")} onClick={() => setOpen(false)} />
      <nav className={"drawer" + (open ? " on" : "")} aria-label="Main menu" aria-hidden={!open}>
        <div className="drawer-head">
          <b>Menu</b>
          <button type="button" className="drawer-x" aria-label="Close menu" onClick={() => setOpen(false)}>×</button>
        </div>
        <div className="drawer-list">
          {items.map((n) => (
            <button
              key={n.key}
              type="button"
              className={"nav-item" + (active === n.key ? " active" : "")}
              disabled={n.soon}
              aria-current={active === n.key ? "page" : undefined}
              onClick={() => go(n.key)}
            >
              <span>{n.label}</span>
              {n.soon && <em className="soon">Soon</em>}
            </button>
          ))}
        </div>
      </nav>

      <div className="content">{children}</div>
    </div>
  );
}