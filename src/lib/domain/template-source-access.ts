import type { Role } from "./roles";

/** Source access is limited to founders and developers assigned that design. */
export function canAccessTemplateSource(role: Role, isAssignedToDeveloper = false): boolean {
  return role === "founder" || (role === "developer" && isAssignedToDeveloper);
}
