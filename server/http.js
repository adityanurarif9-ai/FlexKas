export function httpError(status, message, extra = {}) {
  return Object.assign(new Error(message), { status }, extra);
}

export function publicProfile(user) {
  return {
    user_id: user.user_id,
    member_key: user.member_key,
    display_name: user.display_name,
    display_role: user.display_role,
    access_role: user.access_role,
    login_email: user.login_email,
  };
}

export function requireProfile(req) {
  if (!req.profile) throw httpError(401, "Masuk dahulu untuk melanjutkan.");
  return req.profile;
}

export function requireAdmin(req) {
  const profile = requireProfile(req);
  if (profile.member_key !== "fakhri" || profile.access_role !== "admin") {
    throw httpError(403, "Hanya Fakhri sebagai admin yang dapat melakukan ini.");
  }
  return profile;
}