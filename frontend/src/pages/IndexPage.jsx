import { useCallback, useEffect, useState } from "react";
import { api, getAuth } from "../lib/api.js";
import TopBar from "../components/TopBar.jsx";
import SearchBar from "../components/SearchBar.jsx";

export default function IndexPage({ navigate, logout }) {
  const auth = getAuth();
  const [data, setData] = useState({ count: 0, list: [] });
  const [avatarUrl, setAvatarUrl] = useState("");

  const load = useCallback(async () => {
    if (!auth) { logout(); return; }
    try {
      const r = await api.indexView(auth.uid);
      setData(r);
    } catch (e) {
      if (e.status === 401) logout();
    }
  }, [auth, logout]);

  // also fetch profile to know avatar (best-effort)
  useEffect(() => {
    if (!auth) return;
    api.profileShow(auth.uid).then((p) => setAvatarUrl(p.img || ""))
      .catch(() => {});
  }, [auth]);

  useEffect(() => { load(); }, [load]);

  async function addToCart(pid) {
    try {
      await api.add(pid, auth.uid);
      setData((d) => ({ ...d, count: d.count + 1 }));
    } catch (e) {
      if (e.status === 401) logout();
    }
  }

  return (
    <>
      <TopBar
        variant="index"
        cartCount={data.count}
        avatarUrl={avatarUrl}
        onCartClick={() => navigate("cart")}
        onAvatarClick={() => navigate("profile")}
        onLogout={logout}
      >
        <SearchBar onAdd={addToCart} />
      </TopBar>
      <main className="page">
        <div className="grid">
          {data.list.map((p) => (
            <article className="product" key={p.pid}>
              <img src={p.img} alt={p.name}
                onError={(e) => { e.target.style.visibility = "hidden"; }} />
              <div className="body">
                <h3 className="name">{p.name}</h3>
                <p className="desc">{p.desc}</p>
                <div className="row">
                  <span className="price">${p.price.toFixed(2)}</span>
                  <button className="add" onClick={() => addToCart(p.pid)}>+</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </main>
    </>
  );
}
