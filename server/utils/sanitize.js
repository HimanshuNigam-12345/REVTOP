/**
 * Strip sensitive credentials before sending user records in API responses.
 */
export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    joinDate: user.joinDate
  };
}
