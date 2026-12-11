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
import logo from "./assets/logo.png";
import { NavContext } from "./NavContext";
import "./nav.css";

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
  const [page, setPage] = useState("loading");   
  const [view, setView] = useState("home");     
  const [selected, setSelected] = useState(null); 
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState("");
  const [prefill, setPrefill] = useState({ zab_id: "", campus: "Karachi" });
  const [pending, setPending] = useState(readPending); 
  const [signupForm, setSignupForm] = useState(null);   
  const [trail, setTrail] = useState([]);                
  const [authPrev, setAuthPrev] = useState(null);      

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

  function remember() {
    setTrail((t) => [...t, { view, selected }].slice(-30));
  }

  function go(key) {
    if (key === view && !selected) return;   
    remember();
    setSelected(null);
    setView(key);
  }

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

  function openLogin(from) {
    setNotice("");
    setAuthPrev(from || null);
    setPage("login");
  }

  function loginBack() {
    if (!authPrev) return;
    setPage(authPrev === "verify" && !pending ? "signup" : authPrev);
  }

  async function loadUser() {
    try {
      const userData = await api("/auth/me");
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

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
      setNotice("Your session has expired. Please log in again.");
    });
  }, []);

  useEffect(() => {
    if (localStorage.getItem(TOKEN_KEY)) {
      loadUser();
    } else {
      setPage(readPending() ? "verify" : "login");
    }
  }, []);

  function onOtpSent({ email, zab_id, campus, form }) {
    const waiting = { email, zab_id, campus };
    setPending(waiting);
    savePending(waiting);
    setSignupForm(form);
    setNotice("");
    setPage("verify");
  }

  function onVerified() {
    setPrefill({ zab_id: pending.zab_id, campus: pending.campus });
    setPending(null);
    savePending(null);
    setSignupForm(null);
    setNotice("E-mail verified and account created. Please log in.");
    setAuthPrev(null);
    setPage("login");
  }

  function backToSignup() {
    setPending(null);
    savePending(null);
    setPage("signup");
  }

  async function onProfileSaved() {
    await loadUser();
    setTrail([]);
    setView("home");
  }

  if (page === "loading") return null;

  const nav = { canBack: true, back: trail.length > 0 ? goBack : logout, home: logout };

  function loggedInScreen() {
    const me = applyProfile(user);

    if (me.role === "student" && !me.profile_completed) {
      return <Expertise user={me} onLogout={logout} onDone={onProfileSaved} />;
    }
    if (view === "profile") {
      return <Profile user={me} onNavigate={go} onLogout={logout} onUpdated={loadUser} />;
    }
    if (view === "partners") {
      return <Partners user={me} onNavigate={go} onLogout={logout}
                       onOpen={openPartner} />;
    }
    if (view === "supervisors") {
      return <Supervisors user={me} onNavigate={go} onLogout={logout} />;
    }
    if (view === "group") {
      return <MyGroup user={me} onNavigate={go} onLogout={logout} />;
    }
    if (view === "partner" && selected) {
      return <PartnerProfile user={me} partner={selected} onNavigate={go} onLogout={logout} />;
    }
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