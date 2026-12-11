import logo from "../assets/logo.png";

function initials(name = "") {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
}

export default function TopBar({ user, onLogout, onProfile, onMenu, onHome }) {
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