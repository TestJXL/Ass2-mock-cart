import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { useDebounced } from "../lib/useDebounced.js";

export default function SearchBar({ onAdd }) {
  const [text, setText] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const debounced = useDebounced(text, 250);
  const wrapRef = useRef(null);

  // close dropdown on outside click
  useEffect(() => {
    function onClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // fire search on debounced text
  useEffect(() => {
    const q = debounced.trim();
    if (!q) {
      setResults([]);
      setOpen(false);
      return;
    }
    let cancelled = false;
    api.search(q).then((r) => {
      if (!cancelled) {
        setResults(r.result || []);
        setOpen(true);
      }
    }).catch(() => {
      if (!cancelled) { setResults([]); setOpen(true); }
    });
    return () => { cancelled = true; };
  }, [debounced]);

  return (
    <div className="search-wrap" ref={wrapRef}>
      <input
        placeholder="Search products…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={() => { if (text.trim()) setOpen(true); }}
      />
      {open && (
        <div className="search-dropdown">
          {results.length === 0 ? (
            <div className="search-empty">No matching products.</div>
          ) : (
            results.map((r) => (
              <div className="search-row" key={r.pid}>
                <img src={r.img} alt={r.name} onError={(e) => { e.target.style.visibility = "hidden"; }} />
                <span className="name">{r.name}</span>
                <span className="price">${r.price.toFixed(2)}</span>
                <button className="plus" onClick={() => onAdd(r.pid)} title="Add to cart">+</button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
