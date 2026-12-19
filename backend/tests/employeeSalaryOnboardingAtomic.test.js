import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  validateInitialSalaryOnboarding,
  executeEmployeeSalaryOnboarding
} from '../src/services/employeeSalaryOnboardingCore.js'

const validPayload = () => ({
  employee: {
    employeeCode: 'EMP-TEST-777', firstName: 'QA', lastName: 'Employee',
    email: 'qa-salary@example.test', departmentId: 'DEPT-1', designationId: 'DES-1',
    joiningDate: '2026-12-19', payBasis: 'MONTHLY'
  },
  initialSalaryStructure: {
    baseSalary: 50000, houseRentAllowance: 5000, medicalAllowance: 0,
    conveyanceAllowance: 1500, specialAllowance: 0, currency: 'PKR',
    compensationBasis: 'Monthly', effectiveFrom: '2026-12-19'
  }
})
const actor = {id:'admin-user', role:'HR_ADMIN'}

function mockTransaction({ salaryThrows = false, employeeThrows = false, auditThrows = false } = {}) {
  const committed = []
  const transactions = []
  const db = {
    async $transaction(fn) {
      const staged = []
      transactions.push(staged)
      const tx = {
        employee: {
          async create({data}) {
            if (employeeThrows) throw new Error('employee failed')
            const row = {id:'new-db-employee', ...data}
            staged.push(['employee',row]); return row
          }
        },
        salaryStructure: {
          async create({data}) {
            if (salaryThrows) throw new Error('salary failed')
            const row = {id:'new-db-salary', ...data}
            staged.push(['salary',row]); return row
          }
        },
        auditLog: {
          async create({data}) {
            if (auditThrows) throw new Error('audit failed')
            staged.push(['audit',data]); return data
          }
        }
      }
      try {
        const result = await fn(tx)
        committed.push(...staged)
        return result
      } catch (err) {
        // Simulates Prisma's transaction rollback: staged writes never commit.
        throw err
      }
    }
  }
  const createEmployee = async (data, actorUserId, options) => {
    assert.strictEqual(options.db !== db, true) // Transaction client, not root client
    assert.strictEqual(options.strictWrites, true)
    assert.strictEqual(options.actorRole, actor.role)
    assert.strictEqual(actorUserId, actor.id)
    const result = await options.db.employee.create({data})
    await options.db.auditLog.create({data:{entityName:'Employee',actorUserId}})
    return result
  }
  return {db, createEmployee, committed, transactions}
}

describe('Initial salary onboarding validation', () => {
  it('valid monthly PKR salary resolves exact cents, joining/effective date and gross', () => {
    const result=validateInitialSalaryOnboarding(validPayload())
    assert.equal(result.salary.baseSalary,'50000.00')
    assert.equal(result.salary.grossSalary,'56500.00')
    assert.equal(result.salary.effectiveFrom.toISOString(),'2026-12-19T00:00:00.000Z')
  })
  it('rejects 0 or negative basic and amounts with >2 decimals', () => {
    for (const amount of [0,-1,'11.001','',null]) {
      const p=validPayload();p.initialSalaryStructure.baseSalary=amount
      assert.throws(()=>validateInitialSalaryOnboarding(p),{code:'VALIDATION_ERROR'})
    }
  })
  it('accepts Monthly + Commission without adding commission to basic gross', () => {
    const p=validPayload();p.initialSalaryStructure.compensationBasis='Monthly + Commission'
    assert.equal(validateInitialSalaryOnboarding(p).salary.grossSalary,'56500.00')
  })
  it('rejects invalid calendar date and date mismatch', () => {
    const p=validPayload(); p.employee.joiningDate='2026-02-30'
    assert.throws(()=>validateInitialSalaryOnboarding(p),{code:'VALIDATION_ERROR'})
    p.employee.joiningDate='2026-12-20'
    assert.throws(()=>validateInitialSalaryOnboarding(p),{code:'VALIDATION_ERROR'})
  })
  it('rejects unsupported hourly/project amounts rather than misclassify monthly', () => {
    const p=validPayload();p.initialSalaryStructure.compensationBasis='Hourly'
    assert.throws(()=>validateInitialSalaryOnboarding(p),{code:'UNSUPPORTED_COMPENSATION_BASIS'})
    p.initialSalaryStructure.compensationBasis='Monthly';p.employee.payBasis='HOURLY'
    assert.throws(()=>validateInitialSalaryOnboarding(p),{code:'UNSUPPORTED_COMPENSATION_BASIS'})
  })
  it('rejects unsupported currency and portal-account side effects', () => {
    const p=validPayload();p.initialSalaryStructure.currency='USD'
    assert.throws(()=>validateInitialSalaryOnboarding(p),{code:'VALIDATION_ERROR'})
    p.initialSalaryStructure.currency='PKR';p.employee.createPortalAccount=true
    assert.throws(()=>validateInitialSalaryOnboarding(p),{code:'VALIDATION_ERROR'})
  })
})

describe('Initial salary onboarding atomic orchestration', () => {
  it('commits employee + current salary + 2 audits as one operation', async () => {
    const m=mockTransaction()
    const result=await executeEmployeeSalaryOnboarding({payload:validPayload(),actor,db:m.db,createEmployee:m.createEmployee})
    assert.equal(result.employee.id,'new-db-employee')
    assert.equal(result.salaryStructure.employeeId,result.employee.id)
    assert.equal(result.salaryStructure.isCurrent,true)
    assert.equal(result.salaryStructure.approvedById,actor.id)
    assert.deepEqual(m.committed.map(x=>x[0]),['employee','audit','salary','audit'])
  })
  it('rolls back employee and audit if salary create fails', async () => {
    const m=mockTransaction({salaryThrows:true})
    await assert.rejects(executeEmployeeSalaryOnboarding({payload:validPayload(),actor,db:m.db,createEmployee:m.createEmployee}), /salary failed/)
    assert.equal(m.committed.length,0)
  })
  it('rolls back employee and salary if audit create fails', async () => {
    const m=mockTransaction({auditThrows:true})
    await assert.rejects(executeEmployeeSalaryOnboarding({payload:validPayload(),actor,db:m.db,createEmployee:m.createEmployee}), /audit failed/)
    assert.equal(m.committed.length,0)
  })
  it('rejects manager/employee before making DB calls', async () => {
    for (const role of ['EMPLOYEE','DEPT_MANAGER','TEAM_LEAD']) {
      let called=false
      const m=mockTransaction()
      const db={$transaction(){called=true;throw new Error('should not call')}}
      await assert.rejects(executeEmployeeSalaryOnboarding({payload:validPayload(),actor:{id:'u',role},db,createEmployee:m.createEmployee}),{status:403})
      assert.equal(called,false)
    }
  })
  it('turns database unique collision into 409 (no duplicate insertion)', async () => {
    const m=mockTransaction()
    const duplicate=Object.assign(new Error('Unique constraint failed'),{code:'P2002'})
    await assert.rejects(executeEmployeeSalaryOnboarding({payload:validPayload(),actor,db:m.db,createEmployee:()=>{throw duplicate}}),{status:409,code:'DUPLICATE_EMPLOYEE'})
    assert.equal(m.committed.length,0)
  })
})
