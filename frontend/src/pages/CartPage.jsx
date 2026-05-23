import { useCallback, useEffect, useState } from "react";
import { api, getAuth } from "../lib/api.js";
import TopBar from "../components/TopBar.jsx";

export default function CartPage({ navigate, logout }) {
  const auth = getAuth();
  const [items, setItems] = useState([]);
  const [avatarUrl, setAvatarUrl] = useState("");

  const load = useCallback(async () => {
    if (!auth) { logout(); return; }
    try {
      const r = await api.listCart(auth.uid);
      setItems(r.items || []);
    } catch (e) {
      if (e.status === 401) logout();
    }
  }, [auth, logout]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!auth) return;
    api.profileShow(auth.uid).then((p) => setAvatarUrl(p.img || ""))
      .catch(() => {});
  }, [auth]);

  // Optimistic local update + server sync. Server is source of truth for the next reload.
  async function plus(pid) {
    setItems((arr) => arr.map((x) => x.pid === pid ? { ...x, count: x.count + 1 } : x));
    try { await api.add(pid, auth.uid); }
    catch (e) { if (e.status === 401) logout(); load(); }
  }
  async function minus(pid) {
    setItems((arr) => arr.flatMap((x) => {
      if (x.pid !== pid) return [x];
      const n = x.count - 1;
      return n <= 0 ? [] : [{ ...x, count: n }];
    }));
    try { await api.minus(pid, auth.uid); }
    catch (e) { if (e.status === 401) logout(); load(); }
  }
  async function remove(pid) {
    setItems((arr) => arr.filter((x) => x.pid !== pid));
    try { await api.del(pid, auth.uid); }
    catch (e) { if (e.status === 401) logout(); load(); }
  }

  const total = items.reduce((sum, x) => sum + x.price * x.count, 0);

  return (
    <>
      <TopBar
        variant="cart"
        avatarUrl={avatarUrl}
        onIndexClick={() => navigate("index")}
        onAvatarClick={() => navigate("profile")}
        onLogout={logout}
      />
      <main className="page">
        {items.length === 0 ? (
          <div className="cart-list">
            <div className="cart-empty">Your cart is empty.</div>
          </div>
        ) : (
          <>
            <div className="cart-list">
              {items.map((x) => (
                <div className="cart-row" key={x.pid}>
                  <img src={x.img} alt={x.name}
                    onError={(e) => { e.target.style.visibility = "hidden"; }} />
                  <div className="name">{x.name}</div>
                  <div className="price">${x.price.toFixed(2)}</div>
                  <div className="controls">
                    <button onClick={() => minus(x.pid)}>−</button>
                    <span className="count">{x.count}</span>
                    <button onClick={() => plus(x.pid)}>+</button>
                  </div>
                  <button className="remove" onClick={() => remove(x.pid)} title="Remove">×</button>
                </div>
              ))}
            </div>
            <div className="cart-total">Total: ${total.toFixed(2)}</div>
          </>
        )}
      </main>
    </>
  );
}
