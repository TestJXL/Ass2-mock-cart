import { useEffect, useState } from "react";
import { getAuth, clearAuth } from "./lib/api.js";
import AuthPage from "./pages/AuthPage.jsx";
import IndexPage from "./pages/IndexPage.jsx";
import CartPage from "./pages/CartPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import AdminPage from "./pages/AdminPage.jsx";

// Views: "auth", "index", "cart", "profile", "admin"
export default function App() {
  const [view, setView] = useState(() => {
    const a = getAuth();
    if (!a) return "auth";
    return a.role === "admin" ? "admin" : "index";
  });

  // If a request 401s anywhere, the API helper will throw. Components
  // catch and call this to drop back to auth.
  function logout() {
    clearAuth();
    setView("auth");
  }

  // When auth changes (login/register), pick the right landing view.
  function afterLogin(role) {
    setView(role === "admin" ? "admin" : "index");
  }

  switch (view) {
    case "auth":
      return <AuthPage onLogin={afterLogin} />;
    case "index":
      return <IndexPage navigate={setView} logout={logout} />;
    case "cart":
      return <CartPage navigate={setView} logout={logout} />;
    case "profile":
      return <ProfilePage navigate={setView} logout={logout} />;
    case "admin":
      return <AdminPage logout={logout} />;
    default:
      return <AuthPage onLogin={afterLogin} />;
  }
}
