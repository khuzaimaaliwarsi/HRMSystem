/**
 * Display newest registered HRMS employees first.
 * The system issues sequential EMP-### codes during onboarding. Those codes
 * represent registration order, which must NOT depend on joining date.
 * For legacy/custom employee codes, fall back to creation metadata (if present)
 * or the joining date; identical or missing values keep the original order.
 */
export function compareEmployeesNewestFirst(a, b) {
  const sequence = (employee) => {
    const code = String(employee?.employeeCode || employee?.id || '').trim()
    const match = /^EMP-(\d+)$/i.exec(code)
    return match ? Number(match[1]) : null
  }

  const aNumber = sequence(a)
  const bNumber = sequence(b)
  if (aNumber !== null && bNumber !== null) return bNumber - aNumber
  if (aNumber !== null) return -1
  if (bNumber !== null) return 1

  const timestamp = (employee) => {
    const raw = employee?.createdAt || employee?.created_at || employee?.joinDate || employee?.joiningDate
    const ms = Date.parse(raw || '')
    return Number.isFinite(ms) ? ms : null
  }

  const aTime = timestamp(a)
  const bTime = timestamp(b)
  if (aTime !== null && bTime !== null) return bTime - aTime
  if (aTime !== null) return -1
  if (bTime !== null) return 1
  return 0
}
