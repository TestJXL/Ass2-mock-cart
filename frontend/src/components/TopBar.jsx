// Top bar used on Index, Cart, Profile.
// Props: variant ("index" | "cart" | "profile"), left/right slot content via flags.

export default function TopBar({
  variant,
  cartCount = 0,
  avatarUrl = "",
  onCartClick,
  onAvatarClick,
  onIndexClick,
  onLogout,
  children, // optional middle slot (search bar etc.)
}) {
  return (
    <header className="topbar">
      <div className="left">
        {variant === "index" && (
          <button className="cart-btn" onClick={onCartClick}>
            Cart <span className="badge">{cartCount}</span>
          </button>
        )}
        {(variant === "cart" || variant === "profile") && (
          <button className="nav-btn" onClick={onIndexClick}>← Home</button>
        )}
      </div>

      {children}

      <div className="right">
        {variant === "profile" && (
          <button className="nav-btn" onClick={onCartClick}>Cart</button>
        )}
        {variant !== "profile" && (
          <span
            className="avatar"
            onClick={onAvatarClick}
            style={avatarUrl ? { backgroundImage: `url(${avatarUrl})` } : {}}
            title="Profile"
          >
            {avatarUrl ? "" : "👤"}
          </span>
        )}
        <button className="logout" onClick={onLogout}>Sign out</button>
      </div>
    </header>
  );
}
