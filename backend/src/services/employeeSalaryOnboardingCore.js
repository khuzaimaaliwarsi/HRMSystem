/**
 * HRMS Employee + Initial Salary atomic onboarding.
 * Pure orchestration with injected DB/employee creator: unit-testable without a live DB.
 */

function fail(message, code = 'VALIDATION_ERROR', status = 400) {
  const error = new Error(message)
  error.code = code
  error.status = status
  return error
}

function strictDate(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw fail(`${field} must be a YYYY-MM-DD calendar date.`)
  }
  const parsed = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw fail(`${field} is not a valid calendar date.`)
  }
  return parsed
}

function money(value, field, required = false) {
  if (value === undefined && !required) return '0.00'
  if (value === null || value === '' || value === undefined || typeof value === 'boolean') {
    throw fail(`${field} must be a valid non-negative amount.`)
  }
  const raw = String(value).trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    throw fail(`${field} must have at most two decimal places.`)
  }
  const number = Number(raw)
  if (!Number.isFinite(number) || number < 0 || number > 9999999999.99) {
    throw fail(`${field} is out of range.`)
  }
  return number.toFixed(2)
}

export function validateInitialSalaryOnboarding(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw fail('Onboarding payload must contain employee and initialSalaryStructure objects.')
  }
  const employee = payload.employee
  const initial = payload.initialSalaryStructure
  if (!employee || typeof employee !== 'object' || Array.isArray(employee) ||
      !initial || typeof initial !== 'object' || Array.isArray(initial)) {
    throw fail('Employee and initialSalaryStructure are required.')
  }
  if (!employee.joiningDate) throw fail('Employee joining date is required.')
  const joinedAt = strictDate(employee.joiningDate, 'Employee joining date')
  const effectiveFrom = strictDate(initial.effectiveFrom, 'Salary effective date')
  if (effectiveFrom.getTime() !== joinedAt.getTime()) {
    throw fail('Initial salary effective date must equal the employee joining date.')
  }
  // The current payroll engine treats salary structures as monthly amounts.
  // Reject hourly/project pay instead of silently calculating them as monthly.
  const basis = String(initial.compensationBasis || '').toUpperCase().trim()
  const employeeBasis = String(employee.payBasis || 'MONTHLY').toUpperCase().trim()
  if (!['MONTHLY', 'MONTHLY + COMMISSION'].includes(basis) || employeeBasis !== 'MONTHLY') {
    throw fail('Only Monthly and Monthly + Commission are supported by initial onboarding. Hourly/project compensation needs a separate payroll workflow.', 'UNSUPPORTED_COMPENSATION_BASIS')
  }
  if (String(initial.currency || '').toUpperCase() !== 'PKR') {
    throw fail('Salary currency must be PKR.')
  }
  if (employee.createPortalAccount === true) {
    throw fail('Portal account creation is not supported in atomic salary onboarding. Create the employee account through the authorized account workflow.')
  }
  const baseSalary = money(initial.baseSalary, 'Basic salary', true)
  if (Number(baseSalary) <= 0) throw fail('Basic salary must be greater than zero.')
  const houseRentAllowance = money(initial.houseRentAllowance, 'House Rent Allowance')
  const medicalAllowance = money(initial.medicalAllowance, 'Medical Allowance')
  const conveyanceAllowance = money(initial.conveyanceAllowance, 'Conveyance Allowance')
  const specialAllowance = money(initial.specialAllowance, 'Special Allowance')
  const gross = [baseSalary, houseRentAllowance, medicalAllowance, conveyanceAllowance, specialAllowance]
    .reduce((sum, val) => sum + Math.round(Number(val) * 100), 0) / 100
  if (gross > 9999999999.99) throw fail('Gross salary exceeds the supported amount.')
  if (initial.remarks !== undefined && initial.remarks !== null && typeof initial.remarks !== 'string') {
    throw fail('Salary remarks must be text.')
  }
  return {
    employee,
    salary: {
      currency: 'PKR', baseSalary, houseRentAllowance, medicalAllowance,
      conveyanceAllowance, specialAllowance, grossSalary: gross.toFixed(2),
      effectiveFrom,
      remarks: (initial.remarks || '').trim().slice(0, 2000) || null
    }
  }
}

export async function executeEmployeeSalaryOnboarding({ payload, actor, db, createEmployee }) {
  if (!actor?.id || !['SUPER_ADMIN', 'HR_ADMIN'].includes(actor.role)) {
    throw fail('Only authorized HR or Super Admin users can onboard salaries.', 'FORBIDDEN', 403)
  }
  const { employee: details, salary } = validateInitialSalaryOnboarding(payload)
  try {
    // Employee, initial salary and both audit records commit or roll back together.
    return await db.$transaction(async (tx) => {
      const employee = await createEmployee(details, actor.id, {
        db: tx, strictWrites: true, actorRole: actor.role
      })
      const salaryStructure = await tx.salaryStructure.create({
        data: {
          employeeId: employee.id,
          ...salary,
          isCurrent: true,
          approvedById: actor.id
        }
      })
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          actorRole: actor.role,
          sourceModule: 'PAYROLL',
          actionType: 'CREATE',
          entityName: 'SalaryStructure',
          entityId: salaryStructure.id,
          recordSnapshotAfter: {
            employeeId: employee.id,
            employeeCode: employee.employeeCode,
            currency: 'PKR',
            effectiveFrom: details.joiningDate,
            baseSalary: salary.baseSalary,
            grossSalary: salary.grossSalary,
            isCurrent: true
          },
          reasonOrNotes: 'Initial salary assigned atomically during employee onboarding'
        }
      })
      return { employee, salaryStructure }
    }, { timeout: 20000 })
  } catch (err) {
    // Concurrent retries cannot create duplicates: DB unique constraints win.
    if (err.code === 'P2002') {
      throw fail('Employee code, email, or CNIC already exists. Refresh the directory before retrying.', 'DUPLICATE_EMPLOYEE', 409)
    }
    throw err
  }
}
