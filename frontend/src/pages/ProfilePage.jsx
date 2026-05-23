import { useEffect, useState } from "react";
import { api, getAuth } from "../lib/api.js";
import TopBar from "../components/TopBar.jsx";
import { isEmail, isPasswd } from "../lib/validate.js";

export default function ProfilePage({ navigate, logout }) {
  const auth = getAuth();
  const [form, setForm] = useState({
    fname: "", lname: "", email: "", img: "", passwd: "", passwd2: "",
  });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!auth) { logout(); return; }
    api.profileShow(auth.uid).then((p) => {
      setForm((f) => ({
        ...f,
        fname: p.fname || "",
        lname: p.lname || "",
        email: p.email || "",
        img: p.img || "",
      }));
    }).catch((e) => { if (e.status === 401) logout(); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function set(name, v) { setForm((f) => ({ ...f, [name]: v })); }

  async function submit(e) {
    e.preventDefault();
    setErr(""); setOk("");
    if (!form.fname.trim() || !form.lname.trim()) return setErr("Name required.");
    if (!isEmail(form.email)) return setErr("Invalid email.");
    const wantsPasswordChange = form.passwd !== "" || form.passwd2 !== "";
    if (wantsPasswordChange) {
      if (form.passwd !== form.passwd2) return setErr("Passwords do not match.");
      if (!isPasswd(form.passwd)) return setErr("Password must be more than 5 characters.");
    }
    setBusy(true);
    try {
      const payload = {
        uid: auth.uid,
        fname: form.fname.trim(),
        lname: form.lname.trim(),
        email: form.email,
        img: form.img,
      };
      if (wantsPasswordChange) payload.passwd = form.passwd;
      await api.profileUpdate(payload);
      setOk("Profile updated.");
      setForm((f) => ({ ...f, passwd: "", passwd2: "" }));
    } catch (e2) {
      const msg = e2.data?.detail?.msg || "Update failed.";
      setErr(typeof msg === "string" ? msg : "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar
        variant="profile"
        onIndexClick={() => navigate("index")}
        onCartClick={() => navigate("cart")}
        onLogout={logout}
      />
      <main>
        <form className="profile-card" onSubmit={submit}>
          <div
            className="avatar-big"
            style={form.img ? { backgroundImage: `url(${form.img})` } : {}}
          />
          <label>First name
            <input value={form.fname} onChange={(e) => set("fname", e.target.value)} />
          </label>
          <label>Last name
            <input value={form.lname} onChange={(e) => set("lname", e.target.value)} />
          </label>
          <label>Email
            <input type="email" value={form.email}
              onChange={(e) => set("email", e.target.value)} />
          </label>
          <label>Avatar URL
            <input value={form.img} onChange={(e) => set("img", e.target.value)} />
          </label>
          <label>New password <span style={{ color: "#8e8e93" }}>(blank = unchanged)</span>
            <input type="password" value={form.passwd}
              onChange={(e) => set("passwd", e.target.value)} autoComplete="new-password" />
          </label>
          <label>Confirm new password
            <input type="password" value={form.passwd2}
              onChange={(e) => set("passwd2", e.target.value)} autoComplete="new-password" />
          </label>
          <div className="err">{err}</div>
          <div className="ok">{ok}</div>
          <button className="save" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </form>
      </main>
    </>
  );
}
