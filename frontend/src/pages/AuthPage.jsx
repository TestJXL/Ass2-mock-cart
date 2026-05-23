import { useState } from "react";
import { api, saveAuth } from "../lib/api.js";
import { isEmail, isPasswd } from "../lib/validate.js";

// mode: "login" | "register" | "admin"
export default function AuthPage({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [err, setErr] = useState("");

  // Login fields
  const [email, setEmail] = useState("");
  const [passwd, setPasswd] = useState("");

  // Register-only fields
  const [fname, setFname] = useState("");
  const [lname, setLname] = useState("");

  // Admin
  const [username, setUsername] = useState("");

  const [busy, setBusy] = useState(false);

  function clearAll() {
    setErr("");
    setEmail(""); setPasswd(""); setFname(""); setLname(""); setUsername("");
  }

  async function submitLogin(e) {
    e.preventDefault();
    setErr("");
    if (!isEmail(email)) return setErr("Please enter a valid email.");
    if (!isPasswd(passwd)) return setErr("Password must be more than 5 characters.");
    setBusy(true);
    try {
      const r = await api.login(email, passwd);
      saveAuth({ token: r.Jwt_token, uid: r.uid, role: "user" });
      onLogin("user");
    } catch (e2) {
      setErr("Wrong credentials or user does not exist.");
    } finally {
      setBusy(false);
    }
  }

  async function submitRegister(e) {
    e.preventDefault();
    setErr("");
    if (!fname.trim() || !lname.trim()) return setErr("First and last name required.");
    if (!isEmail(email)) return setErr("Please enter a valid email.");
    if (!isPasswd(passwd)) return setErr("Password must be more than 5 characters.");
    setBusy(true);
    try {
      const r = await api.register(fname.trim(), lname.trim(), email, passwd);
      saveAuth({ token: r.Jwt_token, uid: r.uid, role: "user" });
      onLogin("user");
    } catch (e2) {
      const msg = e2.data?.detail?.msg || e2.data?.detail || "Registration failed.";
      setErr(typeof msg === "string" ? msg : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitAdmin(e) {
    e.preventDefault();
    setErr("");
    if (!username.trim()) return setErr("Username required.");
    if (!passwd) return setErr("Password required.");
    setBusy(true);
    try {
      const r = await api.adminLogin(username.trim(), passwd);
      saveAuth({ token: r.Jwt_token, uid: r.uid, role: "admin" });
      onLogin("admin");
    } catch (e2) {
      setErr("Wrong credentials or admin does not exist.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        {mode !== "admin" && (
          <div className="auth-switch">
            <button
              className={mode === "login" ? "active" : ""}
              disabled={mode === "login"}
              onClick={() => { clearAll(); setMode("login"); }}
            >
              Login
            </button>
            <button
              className={mode === "register" ? "active" : ""}
              disabled={mode === "register"}
              onClick={() => { clearAll(); setMode("register"); }}
            >
              Register
            </button>
          </div>
        )}

        {mode === "login" && (
          <form onSubmit={submitLogin}>
            <h2>Sign in</h2>
            <label>Email
              <input type="email" value={email}
                onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label>Password
              <input type="password" value={passwd}
                onChange={(e) => setPasswd(e.target.value)} autoComplete="current-password" />
            </label>
            <div className="err">{err}</div>
            <button className="submit" type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}

        {mode === "register" && (
          <form onSubmit={submitRegister}>
            <h2>Create account</h2>
            <label>First name
              <input value={fname} onChange={(e) => setFname(e.target.value)} />
            </label>
            <label>Last name
              <input value={lname} onChange={(e) => setLname(e.target.value)} />
            </label>
            <label>Email
              <input type="email" value={email}
                onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label>Password
              <input type="password" value={passwd}
                onChange={(e) => setPasswd(e.target.value)} autoComplete="new-password" />
            </label>
            <div className="err">{err}</div>
            <button className="submit" type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create account"}
            </button>
          </form>
        )}

        {mode === "admin" && (
          <form onSubmit={submitAdmin}>
            <h2>Admin sign in</h2>
            <label>Username
              <input value={username} onChange={(e) => setUsername(e.target.value)} />
            </label>
            <label>Password
              <input type="password" value={passwd}
                onChange={(e) => setPasswd(e.target.value)} />
            </label>
            <div className="err">{err}</div>
            <button className="submit" type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in as admin"}
            </button>
            <button
              type="button"
              className="admin-link"
              style={{ position: "static", display: "block", margin: "12px auto 0" }}
              onClick={() => { clearAll(); setMode("login"); }}
            >
              ← Back to user login
            </button>
          </form>
        )}
      </div>

      {mode !== "admin" && (
        <button className="admin-link" onClick={() => { clearAll(); setMode("admin"); }}>
          Admin login
        </button>
      )}
    </div>
  );
}
