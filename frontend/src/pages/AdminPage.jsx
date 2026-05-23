import { useEffect, useState, useCallback } from "react";
import { api, getAuth } from "../lib/api.js";
import { isEmail, isPasswd } from "../lib/validate.js";

// ============================================================
// AdminPage — top-level with tabs
// ============================================================
export default function AdminPage({ logout }) {
  const auth = getAuth();
  const [tab, setTab] = useState("items");

  if (!auth || auth.role !== "admin") {
    logout();
    return null;
  }

  return (
    <div className="admin-page">
      <header className="topbar" style={{ marginBottom: 16 }}>
        <div className="left"><strong>Admin Dashboard</strong></div>
        <div className="right">
          <span style={{ color: "#6e6e73", fontSize: 13 }}>admin uid: {auth.uid}</span>
          <button className="logout" onClick={logout}>Sign out</button>
        </div>
      </header>
      <div className="admin-tabs">
        <button className={tab === "items" ? "active" : ""} onClick={() => setTab("items")}>
          Items
        </button>
        <button className={tab === "users" ? "active" : ""} onClick={() => setTab("users")}>
          Users
        </button>
      </div>
      {tab === "items" ? <ItemsManager auth={auth} logout={logout} />
                       : <UsersManager auth={auth} logout={logout} />}
    </div>
  );
}

// ============================================================
// Items table
// ============================================================
function ItemsManager({ auth, logout }) {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState({ text: "", err: false });
  const [newRow, setNewRow] = useState({ name: "", desc: "", img: "", price: "" });

  const load = useCallback(async () => {
    try {
      const r = await api.adminItemsView(auth.uid);
      setItems(r.items.map((i) => ({ ...i, _draft: { ...i } })));
    } catch (e) {
      if (e.status === 401) logout();
      else setStatus({ text: "Failed to load items.", err: true });
    }
  }, [auth.uid, logout]);

  useEffect(() => { load(); }, [load]);

  function setDraft(pid, field, value) {
    setItems((arr) => arr.map((x) =>
      x.pid === pid ? { ...x, _draft: { ...x._draft, [field]: value } } : x
    ));
  }

  async function apply(pid) {
    const it = items.find((x) => x.pid === pid);
    if (!it) return;
    const d = it._draft;
    const price = parseFloat(d.price);
    if (!d.name.trim()) return setStatus({ text: "Name required.", err: true });
    if (Number.isNaN(price) || price < 0) return setStatus({ text: "Price must be a positive number.", err: true });
    try {
      await api.adminItemEdit({
        uid: auth.uid, pid,
        name: d.name, desc: d.desc, img: d.img, price,
      });
      setItems((arr) => arr.map((x) => x.pid === pid ? { ...d, pid, _draft: { ...d } } : x));
      setStatus({ text: `Saved "${d.name}".`, err: false });
    } catch (e) {
      if (e.status === 401) logout();
      else setStatus({ text: "Edit failed.", err: true });
    }
  }

  async function remove(pid) {
    if (!confirm("Delete this product?")) return;
    try {
      await api.adminItemDel(auth.uid, pid);
      setItems((arr) => arr.filter((x) => x.pid !== pid));
      setStatus({ text: "Item deleted.", err: false });
    } catch (e) {
      if (e.status === 401) logout();
      else setStatus({ text: "Delete failed.", err: true });
    }
  }

  async function addNew() {
    const price = parseFloat(newRow.price);
    if (!newRow.name.trim()) return setStatus({ text: "Name required.", err: true });
    if (Number.isNaN(price) || price < 0) return setStatus({ text: "Price must be a positive number.", err: true });
    try {
      const r = await api.adminItemAdd({
        uid: auth.uid, name: newRow.name, desc: newRow.desc, img: newRow.img, price,
      });
      const created = { pid: r.pid, ...newRow, price, _draft: { ...newRow, price } };
      setItems((arr) => [...arr, created]);
      setNewRow({ name: "", desc: "", img: "", price: "" });
      setStatus({ text: `Added "${newRow.name}".`, err: false });
    } catch (e) {
      if (e.status === 401) logout();
      else setStatus({ text: "Add failed.", err: true });
    }
  }

  return (
    <>
      <h2>Manage products</h2>
      <div className="admin-table">
        <table>
          <thead>
            <tr>
              <th style={{ width: 60 }}>PID</th>
              <th>Name</th>
              <th>Description</th>
              <th>Image URL</th>
              <th style={{ width: 100 }}>Price</th>
              <th style={{ width: 180 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.pid}>
                <td>{it.pid}</td>
                <td><input value={it._draft.name}
                  onChange={(e) => setDraft(it.pid, "name", e.target.value)} /></td>
                <td><input value={it._draft.desc}
                  onChange={(e) => setDraft(it.pid, "desc", e.target.value)} /></td>
                <td><input value={it._draft.img}
                  onChange={(e) => setDraft(it.pid, "img", e.target.value)} /></td>
                <td><input type="number" step="0.01" value={it._draft.price}
                  onChange={(e) => setDraft(it.pid, "price", e.target.value)} /></td>
                <td>
                  <button className="btn-apply" onClick={() => apply(it.pid)}>Apply</button>
                  <button className="btn-remove" onClick={() => remove(it.pid)}>Remove</button>
                </td>
              </tr>
            ))}
            <tr className="new-row">
              <td>+</td>
              <td><input value={newRow.name}
                onChange={(e) => setNewRow({ ...newRow, name: e.target.value })}
                placeholder="Name" /></td>
              <td><input value={newRow.desc}
                onChange={(e) => setNewRow({ ...newRow, desc: e.target.value })}
                placeholder="Description" /></td>
              <td><input value={newRow.img}
                onChange={(e) => setNewRow({ ...newRow, img: e.target.value })}
                placeholder="https://…" /></td>
              <td><input type="number" step="0.01" value={newRow.price}
                onChange={(e) => setNewRow({ ...newRow, price: e.target.value })}
                placeholder="0.00" /></td>
              <td><button className="btn-add" onClick={addNew}>Add</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className={`admin-status${status.err ? " err" : ""}`}>{status.text}</div>
    </>
  );
}

// ============================================================
// Users table
// ============================================================
function UsersManager({ auth, logout }) {
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState({ text: "", err: false });
  const [newRow, setNewRow] = useState({ fname: "", lname: "", email: "", passwd: "" });

  const load = useCallback(async () => {
    try {
      const r = await api.adminUsersView(auth.uid);
      // each user gets a draft including blank passwd field
      setUsers(r.users.map((u) => ({
        ...u,
        _draft: { fname: u.fname, lname: u.lname, email: u.email, passwd: "" },
      })));
    } catch (e) {
      if (e.status === 401) logout();
      else setStatus({ text: "Failed to load users.", err: true });
    }
  }, [auth.uid, logout]);

  useEffect(() => { load(); }, [load]);

  function setDraft(uid, field, value) {
    setUsers((arr) => arr.map((x) =>
      x.user_uid === uid ? { ...x, _draft: { ...x._draft, [field]: value } } : x
    ));
  }

  async function apply(user_uid) {
    const u = users.find((x) => x.user_uid === user_uid);
    if (!u) return;
    const d = u._draft;
    if (!d.fname.trim() || !d.lname.trim()) return setStatus({ text: "Name required.", err: true });
    if (!isEmail(d.email)) return setStatus({ text: "Invalid email.", err: true });
    const wantsPwChange = d.passwd !== "";
    if (wantsPwChange && !isPasswd(d.passwd)) {
      return setStatus({ text: "Password must be more than 5 characters.", err: true });
    }
    try {
      const payload = {
        uid: auth.uid, user_uid,
        fname: d.fname, lname: d.lname, email: d.email,
      };
      if (wantsPwChange) payload.passwd = d.passwd;
      await api.adminUserEdit(payload);
      setUsers((arr) => arr.map((x) => x.user_uid === user_uid
        ? { ...x, fname: d.fname, lname: d.lname, email: d.email,
            _draft: { ...d, passwd: "" } }
        : x));
      setStatus({ text: `Saved user ${user_uid}.`, err: false });
    } catch (e) {
      if (e.status === 401) { logout(); return; }
      const msg = e.data?.detail?.msg || "Edit failed.";
      setStatus({ text: msg, err: true });
    }
  }

  async function remove(user_uid) {
    if (!confirm("Delete this user (and their cart)?")) return;
    try {
      await api.adminUserDel(auth.uid, user_uid);
      setUsers((arr) => arr.filter((x) => x.user_uid !== user_uid));
      setStatus({ text: "User deleted.", err: false });
    } catch (e) {
      if (e.status === 401) logout();
      else setStatus({ text: "Delete failed.", err: true });
    }
  }

  async function addNew() {
    if (!newRow.fname.trim() || !newRow.lname.trim()) return setStatus({ text: "Name required.", err: true });
    if (!isEmail(newRow.email)) return setStatus({ text: "Invalid email.", err: true });
    if (!isPasswd(newRow.passwd)) return setStatus({ text: "Password must be more than 5 characters.", err: true });
    try {
      const r = await api.adminUserAdd({ uid: auth.uid, ...newRow });
      setUsers((arr) => [...arr, {
        user_uid: r.user_uid,
        fname: newRow.fname, lname: newRow.lname, email: newRow.email,
        _draft: { fname: newRow.fname, lname: newRow.lname, email: newRow.email, passwd: "" },
      }]);
      setNewRow({ fname: "", lname: "", email: "", passwd: "" });
      setStatus({ text: `Added user ${r.user_uid}.`, err: false });
    } catch (e) {
      if (e.status === 401) { logout(); return; }
      const msg = e.data?.detail?.msg || "Add failed.";
      setStatus({ text: msg, err: true });
    }
  }

  return (
    <>
      <h2>Manage users</h2>
      <div className="admin-table">
        <table>
          <thead>
            <tr>
              <th style={{ width: 60 }}>UID</th>
              <th>First name</th>
              <th>Last name</th>
              <th>Email</th>
              <th>Password</th>
              <th style={{ width: 180 }}></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.user_uid}>
                <td>{u.user_uid}</td>
                <td><input value={u._draft.fname}
                  onChange={(e) => setDraft(u.user_uid, "fname", e.target.value)} /></td>
                <td><input value={u._draft.lname}
                  onChange={(e) => setDraft(u.user_uid, "lname", e.target.value)} /></td>
                <td><input value={u._draft.email}
                  onChange={(e) => setDraft(u.user_uid, "email", e.target.value)} /></td>
                <td><input type="password" placeholder="blank = unchanged"
                  value={u._draft.passwd}
                  onChange={(e) => setDraft(u.user_uid, "passwd", e.target.value)} /></td>
                <td>
                  <button className="btn-apply" onClick={() => apply(u.user_uid)}>Apply</button>
                  <button className="btn-remove" onClick={() => remove(u.user_uid)}>Remove</button>
                </td>
              </tr>
            ))}
            <tr className="new-row">
              <td>+</td>
              <td><input value={newRow.fname}
                onChange={(e) => setNewRow({ ...newRow, fname: e.target.value })}
                placeholder="First" /></td>
              <td><input value={newRow.lname}
                onChange={(e) => setNewRow({ ...newRow, lname: e.target.value })}
                placeholder="Last" /></td>
              <td><input value={newRow.email}
                onChange={(e) => setNewRow({ ...newRow, email: e.target.value })}
                placeholder="email@example.com" /></td>
              <td><input type="password" value={newRow.passwd}
                onChange={(e) => setNewRow({ ...newRow, passwd: e.target.value })}
                placeholder="password" /></td>
              <td><button className="btn-add" onClick={addNew}>Add</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className={`admin-status${status.err ? " err" : ""}`}>{status.text}</div>
    </>
  );
}
