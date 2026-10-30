import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import "./verifyOtp.css";

const LENGTH = 6;
// Same as RESEND_SECONDS in backend/app/otp.py: the server refuses a new code before this
const RESEND_WAIT = 60;

export default function VerifyOtp({ email, onVerified, goBack }) {
  const [digits, setDigits] = useState(Array(LENGTH).fill(""));
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [wait, setWait] = useState(RESEND_WAIT);   // seconds left before "Resend" works
  const [dead, setDead] = useState(false);          // the server forgot this sign-up (expired / too many tries)
  const boxes = useRef([]);

  const code = digits.join("");

  // the resend countdown
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    boxes.current[0]?.focus();
  }, []);

  function clearBoxes() {
    setDigits(Array(LENGTH).fill(""));
    boxes.current[0]?.focus();
  }

  // the backend tells us in words when the pending sign-up is gone
  function checkIfDead(message) {
    if (/sign up again/i.test(message)) setDead(true);
  }

  function changeDigit(i, e) {
    setError("");
    const value = e.target.value.replace(/\D/g, "").slice(-1);   // keep one digit only
    const next = [...digits];
    next[i] = value;
    setDigits(next);
    if (value && i < LENGTH - 1) boxes.current[i + 1]?.focus();
  }

  function handleKeyDown(i, e) {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      boxes.current[i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && i > 0) {
      boxes.current[i - 1]?.focus();
    } else if (e.key === "ArrowRight" && i < LENGTH - 1) {
      boxes.current[i + 1]?.focus();
    }
  }

  // paste the whole code into any box
  function handlePaste(e) {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, LENGTH);
    if (!text) return;
    e.preventDefault();
    setError("");
    const next = Array(LENGTH).fill("");
    text.split("").forEach((ch, k) => { next[k] = ch; });
    setDigits(next);
    boxes.current[Math.min(text.length, LENGTH - 1)]?.focus();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    if (code.length < LENGTH) {
      return setError("Enter all 6 digits of the code.");
    }

    setLoading(true);
    try {
      await api("/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, otp: code }),
      });
      onVerified();   // account is created: App.jsx opens the login page
    } catch (err) {
      setError(err.message);
      checkIfDead(err.message);
      clearBoxes();
      setLoading(false);
    }
  }

  async function handleResend() {
    setError("");
    setInfo("");
    setResending(true);
    try {
      await api("/auth/resend-otp", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setInfo("A new code was sent to " + email + ".");
      setWait(RESEND_WAIT);
      clearBoxes();
    } catch (err) {
      setError(err.message);
      checkIfDead(err.message);
      // "Please wait 23 seconds before asking for a new code"
      const m = /wait (\d+) seconds/.exec(err.message);
      if (m) setWait(Number(m[1]));
    } finally {
      setResending(false);
    }
  }

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h2>Verify your e-mail</h2>
      <p className="sub">Enter the 6-digit code we sent to</p>
      <p className="otp-email">{email}</p>

      <div className="otp-boxes" role="group" aria-label="6-digit verification code">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => (boxes.current[i] = el)}
            className="otp-box"
            value={d}
            inputMode="numeric"
            maxLength={1}
            autoComplete="off"
            aria-label={"Digit " + (i + 1)}
            disabled={dead}
            onChange={(e) => changeDigit(i, e)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
          />
        ))}
      </div>

      {info && <div className="success">{info}</div>}
      {error && <div className="error">{error}</div>}

      <button className="btn" type="submit" disabled={loading || dead || code.length < LENGTH}>
        {loading ? "Verifying..." : "Verify and create account"}
      </button>

      <div className="otp-resend">
        {wait > 0 ? (
          <span>Resend code in {wait}s</span>
        ) : (
          <span>
            Didn't get it?{" "}
            <button type="button" className="otp-link" onClick={handleResend} disabled={resending || dead}>
              {resending ? "Sending..." : "Resend code"}
            </button>
          </span>
        )}
      </div>

      <div className="switch-text">
        {dead ? "This code can no longer be used. " : "Wrong e-mail? "}
        <a href="#" onClick={(e) => { e.preventDefault(); goBack(); }}>Go back to sign-up</a>
      </div>
      <p className="otp-note">The code is valid for 10 minutes. Check your spam folder if you can't see it.</p>
    </form>
  );
}