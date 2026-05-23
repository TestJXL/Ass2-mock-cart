// Tiny wrapper around fetch + the cookies that store auth.
// Cookies (per spec): uid, token, role -- max-age 1800s

const TTL = 30 * 60; // 30 min

function setCookie(name, value) {
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${TTL}; path=/; SameSite=Lax`;
}
function getCookie(name) {
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}
function clearCookie(name) {
  document.cookie = `${name}=; max-age=0; path=/`;
}

export function saveAuth({ token, uid, role }) {
  setCookie("token", token);
  setCookie("uid", String(uid));
  setCookie("role", role);
}
export function clearAuth() {
  clearCookie("token");
  clearCookie("uid");
  clearCookie("role");
}
export function getAuth() {
  const token = getCookie("token");
  const uid = getCookie("uid");
  const role = getCookie("role");
  if (!token || !uid || !role) return null;
  return { token, uid: Number(uid), role };
}

async function request(path, { method = "POST", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const a = getAuth();
    if (a) headers["Authorization"] = `Bearer ${a.token}`;
  }
  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* may be empty */
  }
  if (!res.ok) {
    const err = new Error("Request failed");
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// === public ===
export const api = {
  login: (email, passwd) =>
    request("/api/v1/login", { body: { email, passwd }, auth: false }),

  register: (fname, lname, email, passwd) =>
    request("/api/v1/register", {
      body: { fname, lname, email, passwd },
      auth: false,
    }),

  adminLogin: (username, passwd) =>
    request("/api/v1/admin/login", {
      body: { username, passwd },
      auth: false,
    }),

  // user
  indexView: (uid) =>
    request(`/api/v1/index.view?uid=${uid}`, { method: "GET" }),

  add: (pid, uid) => request("/api/v1/add", { body: { pid, uid } }),
  minus: (pid, uid) => request("/api/v1/minus", { body: { pid, uid } }),
  del: (pid, uid) => request("/api/v1/del", { body: { pid, uid } }),

  search: (keyword) => request("/api/v1/search.item", { body: { keyword } }),

  listCart: (uid) => request("/api/v1/list.cart", { body: { uid } }),

  profileShow: (uid) => request("/api/v1/user.profile.show", { body: { uid } }),
  profileUpdate: (payload) =>
    request("/api/v1/user.profile.update", { body: payload }),

  // admin
  adminItemsView: (uid) =>
    request("/api/v1/admin/items.view", { body: { uid } }),
  adminItemAdd: (payload) =>
    request("/api/v1/admin/item.add", { body: payload }),
  adminItemEdit: (payload) =>
    request("/api/v1/admin/item.edit", { body: payload }),
  adminItemDel: (uid, pid) =>
    request("/api/v1/admin/item.del", { body: { uid, pid } }),

  adminUsersView: (uid) =>
    request("/api/v1/admin/users.view", { body: { uid } }),
  adminUserAdd: (payload) =>
    request("/api/v1/admin/users.add", { body: payload }),
  adminUserEdit: (payload) =>
    request("/api/v1/admin/users.edit", { body: payload }),
  adminUserDel: (uid, user_uid) =>
    request("/api/v1/admin/users.del", { body: { uid, user_uid } }),
};
