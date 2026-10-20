import { useEffect, useState } from "react";
import { api, setUnauthorizedHandler, TOKEN_KEY } from "./api";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Home from "./pages/Home";
import logo from "./assets/logo.png";

export default function App() {
  const [page, setPage] = useState("loading");   // loading / login / signup / home
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState("");
  const [prefill, setPrefill] = useState({ zab_id: "", campus: "Karachi" });

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setNotice("");
    setPage("login");
  }

  // the backend knows who we are from the token
  async function loadUser() {
    setUser(await api("/auth/me"));
    setPage("home");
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
      loadUser().catch((err) => {
        // a 401 is already handled above (logout + message)
        // any other error (for example the server is off): keep the token, just show the login page
        if (err.status !== 401) setPage("login");
      });
    } else {
      setPage("login");
    }
  }, []);

  function onSignedUp(zab_id, campus) {
    setPrefill({ zab_id, campus });
    setNotice("Account created. Please log in.");
    setPage("login");
  }

  if (page === "loading") return null;
  if (page === "home") return <Home user={user} onLogout={logout} />;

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