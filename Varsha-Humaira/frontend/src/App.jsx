import { useEffect, useState } from "react";
import { api, setUnauthorizedHandler, TOKEN_KEY } from "./api";
import { applyProfile, getProfile, hasExpertise } from "./profileApi";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import VerifyOtp from "./pages/Verifyotp";
import Home from "./pages/Home";
import Expertise from "./pages/Expertise";
import Profile from "./pages/Profile";
import Partners from "./pages/Partners";
import PartnerProfile from "./pages/PartnerProfile";
import MyGroup from "./pages/MyGroup";
import Supervisors from "./pages/Supervisors";
import Archive from "./pages/Archive";
import IdeaCheck from "./pages/IdeaCheck";
import logo from "./assets/logo.png";
import { NavContext } from "./NavContext";
import "./nav.css";

// A sign-up that is waiting for its e-mail code. It is kept for this browser tab only,
// so refreshing the page on the OTP screen does not lose it.
const PENDING_KEY = "zabhub_pending_signup";
function readPending() {
  try { return JSON.parse(sessionStorage.getItem(PENDING_KEY)); } catch { return null; }
}
function savePending(value) {
  try {
    if (value) sessionStorage.setItem(PENDING_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch { /* storage blocked: the OTP screen still works, it just won't survive a refresh */ }
}

export default function App() {
  const [page, setPage] = useState("loading");   // loading / login / signup / verify / home
  const [view, setView] = useState("home");      // inside the logged-in area: home / profile / partners / partner
  const [selected, setSelected] = useState(null); // the student whose profile is open in "partner"
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState("");
  const [prefill, setPrefill] = useState({ zab_id: "", campus: "Karachi" });
  const [pending, setPending] = useState(readPending);   // { email, zab_id, campus } waiting for the OTP
  const [signupForm, setSignupForm] = useState(null);    // so "Go back" does not empty the form
  const [trail, setTrail] = useState([]);                // screens we came from, newest last (for Back)
  const [authPrev, setAuthPrev] = useState(null);        // screen the Login page was opened from (for its Back)

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setNotice("");
    setView("home");
    setSelected(null);
    setTrail([]);
    setAuthPrev(null);
    setPage("login");
  }

  // remember the screen we are leaving, so Back can return to it
  function remember() {
    setTrail((t) => [...t, { view, selected }].slice(-30));
  }

  // sidebar / avatar / ZabHub-name navigation
  function go(key) {
    if (key === view && !selected) return;   // already on this screen
    remember();
    setSelected(null);
    setView(key);
  }

  // Find partner: open one student's profile
  function openPartner(student) {
    remember();
    setSelected(student);
    setView("partner");
  }

  function goBack() {
    if (trail.length === 0) return;
    const previous = trail[trail.length - 1];
    setTrail(trail.slice(0, -1));
    setView(previous.view);
    setSelected(previous.selected);
  }

  // the Login link in the banner of the sign-up / OTP screens
  function openLogin(from) {
    setNotice("");
    setAuthPrev(from || null);
    setPage("login");
  }

  // Back on the Login page: return to the sign-up / OTP screen it was opened from
  function loginBack() {
    if (!authPrev) return;
    // the OTP screen only exists while its sign-up is still waiting for the code
    setPage(authPrev === "verify" && !pending ? "signup" : authPrev);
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
      setPage(readPending() ? "verify" : "login");
    }
  }, []);

  // sign-up form accepted: the backend has e-mailed the code, show the OTP screen
  function onOtpSent({ email, zab_id, campus, form }) {
    const waiting = { email, zab_id, campus };
    setPending(waiting);
    savePending(waiting);
    setSignupForm(form);
    setNotice("");
    setPage("verify");
  }

  // correct code: the account now exists, so go to login (ZAB ID and campus are filled in)
  function onVerified() {
    setPrefill({ zab_id: pending.zab_id, campus: pending.campus });
    setPending(null);
    savePending(null);
    setSignupForm(null);
    setNotice("E-mail verified and account created. Please log in.");
    setAuthPrev(null);
    setPage("login");
  }

  // "wrong e-mail?" or the code can no longer be used
  function backToSignup() {
    setPending(null);
    savePending(null);
    setPage("signup");
  }

  // set-up saved: reload the user (profile_completed = true) and open the dashboard
  async function onProfileSaved() {
    await loadUser();
    setTrail([]);
    setView("home");
  }

  if (page === "loading") return null;

  // The login / sign-up page is the "home" page. Going there logs out (token removed), so a refresh stays on login.
  // ZabHub name -> login page. Back -> the earlier screen, or the login page when there is none (dashboard).
  const nav = { canBack: true, back: trail.length > 0 ? goBack : logout, home: logout };

  function loggedInScreen() {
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
                       onOpen={openPartner} />;
    }
    if (view === "supervisors") {
      return <Supervisors user={me} onNavigate={go} onLogout={logout} />;
    }
    if (view === "archive") {
      return <Archive user={me} onNavigate={go} onLogout={logout} />;
    }
    if (view === "overlap") {
      return <IdeaCheck user={me} onNavigate={go} onLogout={logout} />;
    }
    if (view === "group") {
      return <MyGroup user={me} onNavigate={go} onLogout={logout} />;
    }
    if (view === "partner" && selected) {
      return <PartnerProfile user={me} partner={selected} onNavigate={go} onLogout={logout} />;
    }
    // 4) the dashboard
    return <Home user={me} onLogout={logout} onNavigate={go} />;
  }

  if (page === "home") {
    return <NavContext.Provider value={nav}>{loggedInScreen()}</NavContext.Provider>;
  }

  return (
    <div>
      <div className="banner">
        <div className="top-links">
          {page === "verify" && (
            <a href="#" className="banner-back"
               onClick={(e) => { e.preventDefault(); backToSignup(); }}>
              <span aria-hidden="true">&larr;</span> Back
            </a>
          )}
          <a href="#" className={page === "login" ? "active" : ""} onClick={(e) => { e.preventDefault(); openLogin(page === "login" ? authPrev : page); }}>Login</a>
          <a href="#" className={page === "signup" ? "active" : ""} onClick={(e) => { e.preventDefault(); setPage("signup"); }}>Sign-up</a>
        </div>
        <div className="banner-text">
          {/* plain logo + name: clicking it here does nothing (no jumping back to login/sign-up) */}
          <div className="banner-home">
            <span className="logo-ring"><img src={logo} alt="SZABIST University logo" /></span>
            <h1>ZABHUB</h1>
          </div>
          <p>Your whole FYP journey in one place</p>
        </div>
      </div>

      {page === "login" && (
        <Login prefill={prefill} notice={notice} onLoggedIn={loadUser} goSignup={() => setPage("signup")} />
      )}
      {page === "signup" && (
        <Signup onOtpSent={onOtpSent} savedForm={signupForm} goLogin={() => openLogin("signup")} />
      )}
      {page === "verify" && pending && (
        <VerifyOtp email={pending.email} onVerified={onVerified} goBack={backToSignup} />
      )}
    </div>
  );
}