import test from 'node:test'
import assert from 'node:assert/strict'
import { getManagerDepartmentScope } from '../src/utils/managerDepartmentScope.js'

test('unlinked manager has no scope without explicit mapping', () => {
  const previous = process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON
  try {
    delete process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON
    assert.equal(getManagerDepartmentScope({role:'DEPT_MANAGER',id:'u1234567890123456'}), null)
  } finally {if (previous === undefined) delete process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON; else process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON=previous}
})
test('explicit mapping gives only authorized manager department', () => {
  const previous=process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON
  try {
    process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON=JSON.stringify({u1234567890123456:'d1234567890123456'})
    assert.equal(getManagerDepartmentScope({role:'DEPT_MANAGER',id:'u1234567890123456'}),'d1234567890123456')
    assert.equal(getManagerDepartmentScope({role:'DEPT_MANAGER',id:'another_user12345'}),null)
    assert.equal(getManagerDepartmentScope({role:'EMPLOYEE',id:'u1234567890123456'}),null)
    assert.equal(getManagerDepartmentScope({role:'DEPT_MANAGER',id:'u1234567890123456',employee:{departmentId:'linked_department1234'}}),'linked_department1234')
  } finally {if (previous === undefined) delete process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON; else process.env.HRMS_MANAGER_DEPARTMENT_SCOPES_JSON=previous}
})
