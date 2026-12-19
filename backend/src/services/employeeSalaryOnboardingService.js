/** Route-facing transaction service for first-time employee compensation. */
import { prisma } from '../config/database.js'
import employeeService from './employeeService.js'
import { executeEmployeeSalaryOnboarding } from './employeeSalaryOnboardingCore.js'

export function onboardEmployeeWithInitialSalary(payload, actor) {
  return executeEmployeeSalaryOnboarding({
    payload,
    actor,
    db: prisma,
    createEmployee: (data, actorId, options) => employeeService.createEmployee(data, actorId, options)
  })
}
