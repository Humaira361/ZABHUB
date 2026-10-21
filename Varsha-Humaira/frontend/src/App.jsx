import { useEffect, useState } from "react";
import { api, setUnauthorizedHandler, TOKEN_KEY } from "./api";
import { applyProfile, getProfile, hasExpertise } from "./profileApi";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Home from "./pages/Home";
import Expertise from "./pages/Expertise";
import Profile from "./pages/Profile";
import Partners from "./pages/Partners";
import PartnerProfile from "./pages/PartnerProfile";
import logo from "./assets/logo.png";

export default function App() {
  const [page, setPage] = useState("loading");   // loading / login / signup / home
  const [view, setView] = useState("home");      // inside the logged-in area: home / profile / partners / partner
  const [selected, setSelected] = useState(null); // the student whose profile is open in "partner"
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState("");
  const [prefill, setPrefill] = useState({ zab_id: "", campus: "Karachi" });

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setNotice("");
    setView("home");
    setSelected(null);
    setPage("login");
  }

  // sidebar / avatar navigation
  function go(key) {
    setSelected(null);
    setView(key);
  }

  // the backend knows who we are from the token
  async function loadUser() {
    try {
      const userData = await api("/auth/me");
      // A student whose profile already has anything saved is "completed", whatever /auth/me says.
      // So the set-up screen only ever shows for someone who has never saved a profile.
      if (userData.role === "student" && userData.profile_completed !== true) {
        try {
          if (hasExpertise(await getProfile(userData))) userData.profile_completed = true;
        } catch { /* profile could not be read: leave it as the backend said */ }
      }
      setUser(userData);
      setPage("home");
    } catch (err) {
      if (err.status !== 401) setPage("login");
    }
  }

  // if any request later answers 401 (token expired), log out and say why
  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
      setNotice("Your session has expired. Please log in again.");
    });
  }, []);

  // already logged in from before? go straight to the home page
  useEffect(() => {
    if (localStorage.getItem(TOKEN_KEY)) {
      loadUser();
    } else {
      setPage("login");
    }
  }, []);

  function onSignedUp(zab_id, campus) {
    setPrefill({ zab_id, campus });
    setNotice("Account created. Please log in.");
    setPage("login");
  }

  // set-up saved: reload the user (profile_completed = true) and open the dashboard
  async function onProfileSaved() {
    await loadUser();
    setView("home");
  }

  if (page === "loading") return null;

  if (page === "home") {
    // adds profile_completed (and an edited name/batch) from the saved profile
    const me = applyProfile(user);

    // 1) a student who has NOT completed the profile yet (first login after sign-up)
    //    sees the welcome + set-up screen. Once saved, it never shows again.
    if (me.role === "student" && !me.profile_completed) {
      return <Expertise user={me} onLogout={logout} onDone={onProfileSaved} />;
    }
    // 2) My profile (view + Edit). onUpdated={loadUser}: after an edit, refresh the user but STAY here
    if (view === "profile") {
      return <Profile user={me} onNavigate={go} onLogout={logout} onUpdated={loadUser} />;
    }
    // 3) Find partner: list of all profiles, then one full profile
    if (view === "partners") {
      return <Partners user={me} onNavigate={go} onLogout={logout}
                       onOpen={(s) => { setSelected(s); setView("partner"); }} />;
    }
    if (view === "partner" && selected) {
      return <PartnerProfile user={me} partner={selected} onNavigate={go} onLogout={logout}
                             onBack={() => go("partners")} />;
    }
    // 4) the dashboard
    return <Home user={me} onLogout={logout} onNavigate={go} />;
  }

  return (
    <div>
      <div className="banner">
        <div className="top-links">
          <a href="#" className={page === "login" ? "active" : ""} onClick={(e) => { e.preventDefault(); setNotice(""); setPage("login"); }}>Login</a>
          <a href="#" className={page === "signup" ? "active" : ""} onClick={(e) => { e.preventDefault(); setPage("signup"); }}>Sign-up</a>
        </div>
        <div className="banner-text">
          <img src={logo} alt="SZABIST University logo" />
          <h1>ZABHUB</h1>
          <p>Your whole FYP journey in one place</p>
        </div>
      </div>

      {page === "login" && (
        <Login prefill={prefill} notice={notice} onLoggedIn={loadUser} goSignup={() => setPage("signup")} />
      )}
      {page === "signup" && <Signup onSignedUp={onSignedUp} goLogin={() => setPage("login")} />}
    </div>
  );
}