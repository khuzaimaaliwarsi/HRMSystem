import React, { useCallback, useEffect, useState } from 'react'
import AppIcon from '@/components/common/AppIcon'
import StatusBadge from '@/components/common/StatusBadge'
import apiClient from '../../services/apiClient'

const unwrapList = (value) => {
  if (Array.isArray(value)) return value
  for (const key of ['employees', 'structures', 'items', 'results', 'data']) {
    if (Array.isArray(value?.[key])) return value[key]
  }
  return []
}
const money = (value) => Number(value || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })
import { fmtDate } from '../../lib/dateUtils'
export { fmtDate }

export function SalaryStructureTable({
  structures: _parentStructures = [],
  onProposeRevision,
  onInitiateRevision,
  canPropose = true
}) {
  const handlePropose = onProposeRevision || onInitiateRevision
  const [searchTerm, setSearchTerm] = useState('')
  const [structures, setStructures] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const salaryResult = await apiClient.get('/payroll/structures')
      setStructures(unwrapList(salaryResult))
    } catch (err) {
      setLoadError(err?.message || 'Unable to load salary structures from the database.')
      setStructures([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const normalized = structures.map((s) => {
    const e = s.employee || {}
    const basicSalary = Number(s.baseSalary ?? s.basicSalary ?? 0)
    const totalAllowances = Number(s.totalAllowances ?? (
      Number(s.houseRentAllowance || 0) +
      Number(s.medicalAllowance || 0) +
      Number(s.conveyanceAllowance || 0) +
      Number(s.specialAllowance || 0)
    ))
    const grossSalary = Number(s.grossSalary ?? (basicSalary + totalAllowances))

    return {
      ...s,
      employeeName: [e.firstName, e.lastName].filter(Boolean).join(' ') || s.employeeName || 'Unknown employee',
      employeeCode: e.employeeCode || s.employeeCode || s.employeeId,
      departmentName: e.department?.name || s.department || '—',
      designationName: e.designation?.title || s.designation || '—',
      compensationBasis: s.compensationBasis || 'Monthly',
      basicSalary,
      totalAllowances,
      grossSalary,
      statusLabel: s.isCurrent === false ? 'Historical' : 'Active'
    }
  })

  const filtered = normalized.filter((s) => {
    const q = searchTerm.trim().toLowerCase()
    return !q || [s.employeeName, s.employeeCode, s.departmentName, s.designationName]
      .some((part) => String(part || '').toLowerCase().includes(q))
  })

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden text-left">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-200">
            <AppIcon name="banking" className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Salary Structures &amp; Compensation Records</h3>
            <p className="text-xs text-slate-500">Database-backed salary structures and effective dates</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input type="text" placeholder="Search employee / role..." value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-56 text-xs border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500" />
          <button type="button" onClick={load} disabled={loading}
            className="px-3 py-2 text-xs font-semibold border rounded-lg hover:bg-slate-100 disabled:opacity-50">Refresh</button>
        </div>
      </div>

      {loadError && <div className="m-4 p-3 text-sm bg-red-50 text-red-700 border border-red-200 rounded-lg">{loadError}</div>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500 tracking-wider border-b border-slate-200">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3 text-right">Basic Salary</th>
              <th className="px-4 py-3 text-right">Total Allowances</th>
              <th className="px-4 py-3 text-right">Gross Salary</th>
              <th className="px-4 py-3">Effective Date</th>
              <th className="px-4 py-3">Status</th>
              {canPropose && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!loading && !loadError && filtered.length === 0 && <tr><td colSpan={7} className="text-center text-slate-500 p-8">No salary structures found in PostgreSQL.</td></tr>}
            {loading && <tr><td colSpan={7} className="text-center text-slate-500 p-8">Loading salary structures...</td></tr>}
            {!loading && !loadError && filtered.map(s => (
              <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="px-4 py-3"><div className="font-bold text-slate-900">{s.employeeName}</div>
                  <div className="text-[10px] text-slate-400">{s.employeeCode} • {s.departmentName}</div></td>
                <td className="px-4 py-3 text-right font-bold text-slate-900">PKR {money(s.basicSalary)}</td>
                <td className="px-4 py-3 text-right font-medium text-slate-700">PKR {money(s.totalAllowances)}</td>
                <td className="px-4 py-3 text-right font-extrabold text-emerald-700">PKR {money(s.grossSalary)}</td>
                <td className="px-4 py-3">{fmtDate(s.effectiveFrom)}</td>
                <td className="px-4 py-3"><StatusBadge status={s.statusLabel} /></td>
                {canPropose && <td className="px-4 py-3 text-right">
                  {handlePropose && s.isCurrent === true && <button type="button"
                    onClick={() => handlePropose(s)}
                    className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold border border-indigo-200">
                    Propose Revision
                  </button>}
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  )
}
export default SalaryStructureTable
