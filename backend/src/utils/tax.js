// Pakistan salaried individuals. First Schedule, Part I, Division I, clause (2).
// Monthly projection helper. Actual Section 149 withholding may require YTD adjustments.
const makeSlabs = rows => rows.map(([minIncome, maxIncome, fixedTax, ratePercent], i) => ({
  slabNumber: i + 1, minIncome, maxIncome, fixedTax, ratePercent,
  description: `${maxIncome === Infinity ? 'Above ' + minIncome : minIncome + ' to ' + maxIncome}: PKR ${fixedTax} + ${ratePercent}% of excess over ${minIncome}`
}))

export const STATUTORY_TAX_SCHEDULES = [
  {
    taxYear: '2025-2026',
    effectiveFrom: new Date('2025-07-01T00:00:00.000Z'),
    effectiveTo: new Date('2026-06-30T23:59:59.999Z'),
    regulatoryAuthority: 'Federal Board of Revenue (FBR) Pakistan',
    statuteReference: 'Income Tax Ordinance 2001, Section 149 - First Schedule, Part I, Division I',
    slabs: makeSlabs([
      [0,600000,0,0], [600000,1200000,0,1], [1200000,2200000,6000,11],
      [2200000,3200000,116000,23], [3200000,4100000,346000,30], [4100000,Infinity,616000,35]
    ])
  },
  {
    taxYear: '2026-2027',
    effectiveFrom: new Date('2026-07-01T00:00:00.000Z'),
    effectiveTo: new Date('2027-06-30T23:59:59.999Z'),
    regulatoryAuthority: 'Federal Board of Revenue (FBR) Pakistan',
    statuteReference: 'Income Tax Ordinance 2001, Section 149 - First Schedule, Part I, Division I',
    slabs: makeSlabs([
      [0,600000,0,0], [600000,1200000,0,1], [1200000,2200000,6000,11],
      [2200000,3200000,116000,20], [3200000,4100000,316000,25],
      [4100000,5600000,541000,29], [5600000,7000000,976000,32],
      [7000000,Infinity,1424000,35]
    ])
  }
]

export function getTaxScheduleForDate(date = new Date()) {
  const targetDate = new Date(date)
  if (!Number.isFinite(targetDate.getTime())) throw new Error('Invalid tax date.')
  const schedule = STATUTORY_TAX_SCHEDULES.find(s => targetDate >= s.effectiveFrom && targetDate <= s.effectiveTo)
  if (!schedule) {
    const error = new Error(`No statutory tax schedule for ${targetDate.toISOString().slice(0, 10)}.`)
    error.code = 'MISSING_TAX_CONFIGURATION'
    error.status = 500
    throw error
  }
  return schedule
}

export function calculateSalaryTax(monthlyTaxableIncome, additionalAnnualTaxable = 0, taxDate = new Date()) {
  const schedule = getTaxScheduleForDate(taxDate)
  const monthlyIncome = Math.max(0, Number(monthlyTaxableIncome) || 0)
  const annualProjected = Math.round(monthlyIncome * 12 + (Number(additionalAnnualTaxable) || 0))
  if (!Number.isFinite(annualProjected) || annualProjected < 0) throw new Error('Invalid taxable income.')
  const slab = schedule.slabs.find(s => annualProjected <= s.maxIncome)
  const taxableExcess = Math.max(0, annualProjected - slab.minIncome)
  const annualTax = Math.round(slab.fixedTax + taxableExcess * slab.ratePercent / 100)
  return {
    taxYear: schedule.taxYear, effectiveFrom: schedule.effectiveFrom, effectiveTo: schedule.effectiveTo,
    annualTaxableProjected: annualProjected, applicableSlabNumber: slab.slabNumber,
    slabDescription: slab.description, fixedTax: slab.fixedTax, ratePercent: slab.ratePercent,
    taxableExcess, annualTaxLiability: annualTax, monthlyTaxWithholding: Math.round(annualTax / 12),
    effectiveTaxRatePercent: annualProjected ? Math.round(annualTax / annualProjected * 10000) / 100 : 0
  }
}
