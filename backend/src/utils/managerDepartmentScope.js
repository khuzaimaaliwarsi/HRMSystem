/**
 * Authorized department binding for DEPT_MANAGER portal-only accounts.
 * Explicit server-controlled scope keyed by immutable User.id, not role or browser state.
 * Example: HRMS_MANAGER_DEPARTMENT_SCOPES_JSON={"user_cuid":"department_cuid"}
 * Missing/invalid configuration FAILS CLOSED. Linked employee's department takes priority.
 */
export function getManagerDepartmentScope(user) {
  if (!user || user.role !== 'DEPT_MANAGER') return null
  const linkedDepartment = user.employee?.departmentId || null
  if (linkedDepartment) return linkedDepartment
  if (!user.id) return null
  let scopes
  try {
    scopes = JSON.parse(process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON || '{}')
  } catch {
    return null
  }
  if (!scopes || typeof scopes !== 'object' || Array.isArray(scopes)) return null
  const value = Object.prototype.hasOwnProperty.call(scopes, user.id) ? scopes[user.id] : null
  return typeof value === 'string' && /^[a-z0-9]{12,50}$/i.test(value) ? value : null
}
