"""
E-commerce Shopping Cart - Backend
FastAPI + SQLite + Redis
"""
import os
import json
import time
import hmac
import hashlib
import base64
import sqlite3
import random
import string
import re
from typing import Optional, Any
from contextlib import contextmanager

import redis
from fastapi import FastAPI, HTTPException, Header, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field

# -----------------------------------------------------------------------------
# Config
# -----------------------------------------------------------------------------
DB_PATH = os.environ.get("CART_DB_PATH", "./cart.db")
JWT_SECRET = "jet+++112233--"
JWT_ALG = "HS256"
JWT_TTL_SECONDS = 30 * 60  # 30 minutes
REDIS_HOST = os.environ.get("REDIS_HOST", "localhost")
REDIS_PORT = int(os.environ.get("REDIS_PORT", "6379"))
REDIS_DB = 1

# -----------------------------------------------------------------------------
# Redis
# -----------------------------------------------------------------------------
r = redis.Redis(host=REDIS_HOST, port=REDIS_PORT, db=REDIS_DB, decode_responses=True)

# -----------------------------------------------------------------------------
# Password hashing (SHA256(password + JWT_SECRET))
# -----------------------------------------------------------------------------
def hash_password(plain: str) -> str:
    return hashlib.sha256((plain + JWT_SECRET).encode("utf-8")).hexdigest()

# -----------------------------------------------------------------------------
# SQLite helpers
# -----------------------------------------------------------------------------
@contextmanager
def db_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()

def init_db() -> None:
    with db_conn() as conn:
        c = conn.cursor()
        c.execute("""
            CREATE TABLE IF NOT EXISTS users (
                email TEXT PRIMARY KEY,
                passwd TEXT NOT NULL,
                fname TEXT NOT NULL,
                lname TEXT NOT NULL,
                img TEXT NOT NULL DEFAULT ''
            )
        """)
        c.execute("""
            CREATE TABLE IF NOT EXISTS products (
                name TEXT NOT NULL,
                desc TEXT NOT NULL,
                price REAL NOT NULL,
                img TEXT NOT NULL
            )
        """)
        c.execute("""
            CREATE TABLE IF NOT EXISTS admin (
                username TEXT NOT NULL,
                passwd TEXT NOT NULL
            )
        """)
        c.execute("""
            CREATE TABLE IF NOT EXISTS cart (
                uid INTEGER NOT NULL,
                pid INTEGER NOT NULL,
                count INTEGER NOT NULL,
                UNIQUE(uid, pid)
            )
        """)




# -----------------------------------------------------------------------------
# JWT (HS256) — manual implementation
# -----------------------------------------------------------------------------
def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

def _b64url_decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + pad)

def _rand_jti() -> str:
    alphabet = string.ascii_lowercase + string.digits
    return "".join(random.choices(alphabet, k=8))

def make_jwt(uid: int, role: str) -> tuple[str, dict]:
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "uid": uid,
        "exp": int(time.time()) + JWT_TTL_SECONDS,
        "role": role,
        "jti": _rand_jti(),
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode())
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode())
    signing_input = f"{h_b64}.{p_b64}".encode()
    sig = hmac.new(JWT_SECRET.encode(), signing_input, hashlib.sha256).digest()
    s_b64 = _b64url_encode(sig)
    return f"{h_b64}.{p_b64}.{s_b64}", payload

def verify_jwt(token: str) -> dict:
    """Returns the payload dict if valid; raises HTTPException(401) otherwise.

    Verification steps per spec:
      1. base64-decode header and payload
      2. Look up redis key usr_{uid}:{jti}; ensure it matches the payload JSON
      3. Re-sign HEADER.PAYLOAD with HS256 and compare to SIGNATURE
    """
    try:
        h_b64, p_b64, s_b64 = token.split(".")
    except ValueError:
        raise HTTPException(status_code=401, detail="Malformed token")

    try:
        header = json.loads(_b64url_decode(h_b64))
        payload = json.loads(_b64url_decode(p_b64))
    except Exception:
        raise HTTPException(status_code=401, detail="Token decode failed")

    if header.get("alg") != "HS256":
        raise HTTPException(status_code=401, detail="Unsupported alg")

    jti = payload.get("jti")
    uid = payload.get("uid")
    if jti is None or uid is None:
        raise HTTPException(status_code=401, detail="Missing claims")

    # Redis check
    redis_key = f"usr_{uid}:{jti}"
    stored = r.get(redis_key)
    if stored is None:
        raise HTTPException(status_code=401, detail="Session not found")
    try:
        if json.loads(stored) != payload:
            raise HTTPException(status_code=401, detail="Session mismatch")
    except json.JSONDecodeError:
        raise HTTPException(status_code=401, detail="Corrupt session")

    # Signature check
    signing_input = f"{h_b64}.{p_b64}".encode()
    expected_sig = hmac.new(JWT_SECRET.encode(), signing_input, hashlib.sha256).digest()
    try:
        given_sig = _b64url_decode(s_b64)
    except Exception:
        raise HTTPException(status_code=401, detail="Bad signature encoding")
    if not hmac.compare_digest(expected_sig, given_sig):
        raise HTTPException(status_code=401, detail="Bad signature")

    # Expiry check
    if int(time.time()) > int(payload.get("exp", 0)):
        raise HTTPException(status_code=401, detail="Token expired")

    return payload

def store_session(uid: int, payload: dict) -> None:
    key = f"usr_{uid}:{payload['jti']}"
    r.setex(key, JWT_TTL_SECONDS, json.dumps(payload, separators=(",", ":")))

# -----------------------------------------------------------------------------
# Auth dependencies
# -----------------------------------------------------------------------------
def require_auth(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()
    return verify_jwt(token)

def require_user(payload: dict = Depends(require_auth)) -> dict:
    if payload.get("role") != "user":
        raise HTTPException(status_code=403, detail="User role required")
    return payload

def require_admin(payload: dict = Depends(require_auth)) -> dict:
    if payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin role required")
    return payload

# -----------------------------------------------------------------------------
# Pydantic models
# -----------------------------------------------------------------------------
class LoginIn(BaseModel):
    email: str
    passwd: str

class RegisterIn(BaseModel):
    fname: str
    lname: str
    email: str
    passwd: str

class AdminLoginIn(BaseModel):
    username: str
    passwd: str

class UidIn(BaseModel):
    uid: int

class AddIn(BaseModel):
    pid: int
    uid: int

class SearchIn(BaseModel):
    keyword: str

class ProfileUpdateIn(BaseModel):
    uid: int
    fname: str
    lname: str
    email: str
    img: Optional[str] = ""
    passwd: Optional[str] = None  # absent or empty => unchanged

class ItemAddIn(BaseModel):
    uid: int
    name: str
    img: str
    desc: str
    price: float

class ItemEditIn(BaseModel):
    uid: int
    pid: int
    name: str
    img: str
    desc: str
    price: float

class ItemDelIn(BaseModel):
    uid: int
    pid: int

class AdminUserAddIn(BaseModel):
    uid: int
    fname: str
    lname: str
    email: str
    passwd: str

class AdminUserEditIn(BaseModel):
    uid: int
    user_uid: int
    fname: str
    lname: str
    email: str
    passwd: Optional[str] = None  # absent or empty => unchanged

class AdminUserDelIn(BaseModel):
    uid: int
    user_uid: int

# -----------------------------------------------------------------------------
# App
# -----------------------------------------------------------------------------
app = FastAPI(title="Mock E-Commerce Cart")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def _startup():
    init_db()

# -----------------------------------------------------------------------------
# Validation helpers
# -----------------------------------------------------------------------------
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

def validate_email_str(email: str) -> bool:
    return bool(EMAIL_RE.match(email))

def validate_passwd(p: str) -> bool:
    return isinstance(p, str) and len(p) > 5

# =============================================================================
# AUTH ENDPOINTS
# =============================================================================
@app.post("/api/v1/login")
def login(body: LoginIn):
    with db_conn() as conn:
        row = conn.execute(
            "SELECT rowid AS uid, passwd FROM users WHERE email = ?",
            (body.email,),
        ).fetchone()
    if row is None or row["passwd"] != hash_password(body.passwd):
        raise HTTPException(status_code=403, detail="Invalid credentials")
    token, payload = make_jwt(row["uid"], "user")
    store_session(row["uid"], payload)
    return {"Jwt_token": token, "uid": row["uid"]}


@app.post("/api/v1/register")
def register(body: RegisterIn):
    if not validate_email_str(body.email):
        raise HTTPException(status_code=403, detail={"msg": "invalid email"})
    if not body.fname.strip() or not body.lname.strip():
        raise HTTPException(status_code=403, detail={"msg": "name required"})
    if not validate_passwd(body.passwd):
        raise HTTPException(status_code=403, detail={"msg": "passwd too short"})

    with db_conn() as conn:
        existing = conn.execute(
            "SELECT 1 FROM users WHERE email = ?", (body.email,)
        ).fetchone()
        if existing:
            raise HTTPException(status_code=403, detail={"msg": "email occupied"})
        cur = conn.execute(
            "INSERT INTO users (email, passwd, fname, lname, img) VALUES (?, ?, ?, ?, '')",
            (body.email, hash_password(body.passwd), body.fname, body.lname),
        )
        # email is PRIMARY KEY (text) so we need rowid explicitly
        uid = conn.execute(
            "SELECT rowid AS uid FROM users WHERE email = ?", (body.email,)
        ).fetchone()["uid"]

    token, payload = make_jwt(uid, "user")
    store_session(uid, payload)
    return {"Jwt_token": token, "uid": uid}


@app.post("/api/v1/admin/login")
def admin_login(body: AdminLoginIn):
    with db_conn() as conn:
        row = conn.execute(
            "SELECT rowid AS uid, passwd FROM admin WHERE username = ?",
            (body.username,),
        ).fetchone()
    if row is None or row["passwd"] != hash_password(body.passwd):
        raise HTTPException(status_code=403, detail="Invalid credentials")
    token, payload = make_jwt(row["uid"], "admin")
    store_session(row["uid"], payload)
    return {"Jwt_token": token, "uid": row["uid"]}


# =============================================================================
# USER ENDPOINTS (all need JWT, role=user)
# =============================================================================
@app.get("/api/v1/index.view")
def index_view(uid: int, payload: dict = Depends(require_user)):
    if payload["uid"] != uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        total = conn.execute(
            "SELECT COALESCE(SUM(count), 0) AS n FROM cart WHERE uid = ?", (uid,)
        ).fetchone()["n"]
        rows = conn.execute(
            "SELECT rowid AS pid, name, desc, price, img FROM products"
        ).fetchall()
    return {
        "count": int(total),
        "list": [
            {"pid": row["pid"], "name": row["name"], "desc": row["desc"],
             "price": row["price"], "img": row["img"]}
            for row in rows
        ],
    }


@app.post("/api/v1/add")
def cart_add(body: AddIn, payload: dict = Depends(require_user)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        existing = conn.execute(
            "SELECT count FROM cart WHERE uid = ? AND pid = ?",
            (body.uid, body.pid),
        ).fetchone()
        if existing:
            conn.execute(
                "UPDATE cart SET count = count + 1 WHERE uid = ? AND pid = ?",
                (body.uid, body.pid),
            )
        else:
            conn.execute(
                "INSERT INTO cart (uid, pid, count) VALUES (?, ?, 1)",
                (body.uid, body.pid),
            )
    return {"pid": body.pid, "uid": body.uid}


@app.post("/api/v1/search.item")
def search_item(body: SearchIn, payload: dict = Depends(require_user)):
    keyword = (body.keyword or "").strip()
    if not keyword:
        return {"result": []}
    with db_conn() as conn:
        rows = conn.execute(
            "SELECT rowid AS pid, name, price, img FROM products WHERE name LIKE ? COLLATE NOCASE",
            (f"%{keyword}%",),
        ).fetchall()
    return {
        "result": [
            {"pid": row["pid"], "name": row["name"], "price": row["price"], "img": row["img"]}
            for row in rows
        ]
    }


@app.post("/api/v1/list.cart")
def list_cart(body: UidIn, payload: dict = Depends(require_user)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        rows = conn.execute(
            """
            SELECT p.rowid AS pid, p.name, p.img, p.price, c.count
            FROM cart c
            JOIN products p ON p.rowid = c.pid
            WHERE c.uid = ?
            """,
            (body.uid,),
        ).fetchall()
    return {
        "uid": body.uid,
        "items": [
            {"pid": row["pid"], "name": row["name"], "img": row["img"],
             "price": row["price"], "count": row["count"]}
            for row in rows
        ],
    }


@app.post("/api/v1/minus")
def cart_minus(body: AddIn, payload: dict = Depends(require_user)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        existing = conn.execute(
            "SELECT count FROM cart WHERE uid = ? AND pid = ?",
            (body.uid, body.pid),
        ).fetchone()
        if existing:
            if existing["count"] - 1 <= 0:
                conn.execute(
                    "DELETE FROM cart WHERE uid = ? AND pid = ?",
                    (body.uid, body.pid),
                )
            else:
                conn.execute(
                    "UPDATE cart SET count = count - 1 WHERE uid = ? AND pid = ?",
                    (body.uid, body.pid),
                )
    return {"pid": body.pid, "uid": body.uid}


@app.post("/api/v1/del")
def cart_del(body: AddIn, payload: dict = Depends(require_user)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        conn.execute(
            "DELETE FROM cart WHERE uid = ? AND pid = ?",
            (body.uid, body.pid),
        )
    return {"pid": body.pid, "uid": body.uid}


@app.post("/api/v1/user.profile.show")
def profile_show(body: UidIn, payload: dict = Depends(require_user)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        row = conn.execute(
            "SELECT fname, lname, email, img FROM users WHERE rowid = ?",
            (body.uid,),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="user not found")
    return {"fname": row["fname"], "lname": row["lname"],
            "email": row["email"], "img": row["img"]}


@app.post("/api/v1/user.profile.update")
def profile_update(body: ProfileUpdateIn, payload: dict = Depends(require_user)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail={"msg": "uid mismatch"})
    if not validate_email_str(body.email):
        raise HTTPException(status_code=403, detail={"msg": "invalid email"})
    change_passwd = body.passwd is not None and body.passwd != ""
    if change_passwd and not validate_passwd(body.passwd):
        raise HTTPException(status_code=403, detail={"msg": "passwd too short"})

    with db_conn() as conn:
        # email-uniqueness check (other rows)
        conflict = conn.execute(
            "SELECT 1 FROM users WHERE email = ? AND rowid != ?",
            (body.email, body.uid),
        ).fetchone()
        if conflict:
            raise HTTPException(status_code=403, detail={"msg": "email occupied"})

        if change_passwd:
            conn.execute(
                "UPDATE users SET fname=?, lname=?, email=?, img=?, passwd=? WHERE rowid=?",
                (body.fname, body.lname, body.email, body.img or "",
                 hash_password(body.passwd), body.uid),
            )
        else:
            conn.execute(
                "UPDATE users SET fname=?, lname=?, email=?, img=? WHERE rowid=?",
                (body.fname, body.lname, body.email, body.img or "", body.uid),
            )
    return {"uid": body.uid}


# =============================================================================
# ADMIN ENDPOINTS
# =============================================================================
@app.post("/api/v1/admin/items.view")
def admin_items_view(body: UidIn, payload: dict = Depends(require_admin)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        rows = conn.execute(
            "SELECT rowid AS pid, name, img, desc, price FROM products"
        ).fetchall()
    return {
        "uid": body.uid,
        "items": [
            {"pid": row["pid"], "name": row["name"], "img": row["img"],
             "desc": row["desc"], "price": row["price"]}
            for row in rows
        ],
    }


@app.post("/api/v1/admin/item.add")
def admin_item_add(body: ItemAddIn, payload: dict = Depends(require_admin)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        cur = conn.execute(
            "INSERT INTO products (name, img, desc, price) VALUES (?, ?, ?, ?)",
            (body.name, body.img, body.desc, round(float(body.price), 2)),
        )
        pid = cur.lastrowid
    return {"uid": body.uid, "pid": pid}


@app.post("/api/v1/admin/item.edit")
def admin_item_edit(body: ItemEditIn, payload: dict = Depends(require_admin)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        conn.execute(
            "UPDATE products SET name=?, img=?, desc=?, price=? WHERE rowid=?",
            (body.name, body.img, body.desc, round(float(body.price), 2), body.pid),
        )
    return {"uid": body.uid, "pid": body.pid}


@app.post("/api/v1/admin/item.del")
def admin_item_del(body: ItemDelIn, payload: dict = Depends(require_admin)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        conn.execute("DELETE FROM products WHERE rowid=?", (body.pid,))
        conn.execute("DELETE FROM cart WHERE pid=?", (body.pid,))
    return {"uid": body.uid, "pid": body.pid}


@app.post("/api/v1/admin/users.view")
def admin_users_view(body: UidIn, payload: dict = Depends(require_admin)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        rows = conn.execute(
            "SELECT rowid AS user_uid, fname, lname, email FROM users"
        ).fetchall()
    return {
        "uid": body.uid,
        "users": [
            {"fname": row["fname"], "lname": row["lname"],
             "email": row["email"], "user_uid": row["user_uid"]}
            for row in rows
        ],
    }


@app.post("/api/v1/admin/users.add")
def admin_users_add(body: AdminUserAddIn, payload: dict = Depends(require_admin)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail={"msg": "uid mismatch"})
    if not validate_email_str(body.email):
        raise HTTPException(status_code=403, detail={"msg": "invalid email"})
    if not validate_passwd(body.passwd):
        raise HTTPException(status_code=403, detail={"msg": "passwd too short"})
    with db_conn() as conn:
        existing = conn.execute(
            "SELECT 1 FROM users WHERE email=?", (body.email,)
        ).fetchone()
        if existing:
            raise HTTPException(status_code=403, detail={"msg": "email occupied"})
        conn.execute(
            "INSERT INTO users (email, passwd, fname, lname, img) VALUES (?, ?, ?, ?, '')",
            (body.email, hash_password(body.passwd), body.fname, body.lname),
        )
        user_uid = conn.execute(
            "SELECT rowid AS u FROM users WHERE email=?", (body.email,)
        ).fetchone()["u"]
    return {"uid": body.uid, "user_uid": user_uid}


@app.post("/api/v1/admin/users.edit")
def admin_users_edit(body: AdminUserEditIn, payload: dict = Depends(require_admin)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail={"msg": "uid mismatch"})
    if not validate_email_str(body.email):
        raise HTTPException(status_code=403, detail={"msg": "invalid email"})
    change_passwd = body.passwd is not None and body.passwd != ""
    if change_passwd and not validate_passwd(body.passwd):
        raise HTTPException(status_code=403, detail={"msg": "passwd too short"})

    with db_conn() as conn:
        conflict = conn.execute(
            "SELECT 1 FROM users WHERE email=? AND rowid != ?",
            (body.email, body.user_uid),
        ).fetchone()
        if conflict:
            raise HTTPException(status_code=403, detail={"msg": "email occupied"})

        if change_passwd:
            conn.execute(
                "UPDATE users SET fname=?, lname=?, email=?, passwd=? WHERE rowid=?",
                (body.fname, body.lname, body.email, hash_password(body.passwd),
                 body.user_uid),
            )
        else:
            conn.execute(
                "UPDATE users SET fname=?, lname=?, email=? WHERE rowid=?",
                (body.fname, body.lname, body.email, body.user_uid),
            )
    return {"uid": body.uid, "user_uid": body.user_uid}


@app.post("/api/v1/admin/users.del")
def admin_users_del(body: AdminUserDelIn, payload: dict = Depends(require_admin)):
    if payload["uid"] != body.uid:
        raise HTTPException(status_code=403, detail="uid mismatch")
    with db_conn() as conn:
        conn.execute("DELETE FROM users WHERE rowid=?", (body.user_uid,))
        conn.execute("DELETE FROM cart WHERE uid=?", (body.user_uid,))
    return {"uid": body.uid, "user_uid": body.user_uid}


# -----------------------------------------------------------------------------
# Healthcheck (handy during dev)
# -----------------------------------------------------------------------------
@app.get("/api/v1/health")
def health():
    return {"ok": True}
