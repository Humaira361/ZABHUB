import logo from "../assets/logo.png";

function initials(name = "") {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
}

// Header for every logged-in screen: [hamburger] logo + name on the left,
// avatar (opens My profile) + Logout on the right.
// onMenu, onHome and onBack are given by AppShell; pages without them (the set-up page) simply
// have no hamburger, no Back button and a ZabHub name that is not clickable.
export default function TopBar({ user, onLogout, onProfile, onMenu, onHome, onBack, canBack }) {
  const who = (
    <>
      <span className="av">{initials(user.full_name)}</span>
      <span className="who-name">{user.full_name}</span>
    </>
  );

  return (
    <header className="home-top">
      <div className="top-left">
        {onMenu && (
          <button type="button" className="burger" onClick={onMenu} aria-label="Open menu" title="Menu">
            <i /><i /><i />
          </button>
        )}
        {onBack && (
          <button type="button" className="top-back" onClick={onBack} disabled={!canBack}
                  aria-label="Go back" title="Back">
            <span aria-hidden="true">&larr;</span>
            <span className="top-back-text">Back</span>
          </button>
        )}
        {onHome ? (
          <button type="button" className="brand brand-btn" onClick={onHome}
                  aria-label="ZabHub home" title="Go to the home page">
            <img src={logo} alt="SZABIST logo" />
            <span>ZabHub</span>
          </button>
        ) : (
          <div className="brand">
            <img src={logo} alt="SZABIST logo" />
            <span>ZabHub</span>
          </div>
        )}
      </div>

      <div className="top-right">
        {onProfile ? (
          <button type="button" className="who" onClick={onProfile} title="My profile">{who}</button>
        ) : (
          <div className="who static">{who}</div>
        )}
        <button type="button" className="logout-btn" onClick={onLogout}>Logout</button>
      </div>
    </header>
  );
}