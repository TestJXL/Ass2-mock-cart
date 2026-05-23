export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (s) => EMAIL_RE.test(s);
export const isPasswd = (s) => typeof s === "string" && s.length > 5;
