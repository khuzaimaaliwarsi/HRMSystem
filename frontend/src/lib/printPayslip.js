const e = value => String(value ?? '—').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => Number(n || 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function payslipPrintHtml(p, { isDraft, amountInWords }) {
  const detail = (label, value) => '<div class="field"><span>' + e(label) + '</span><b>' + e(value ?? '—') + '</b></div>';
  const earning = [['Basic Salary',p.basicSalary],['House Rent Allowance',p.houseRentAllowance],
    ['Medical Allowance',p.medicalAllowance],['Conveyance Allowance',p.conveyanceAllowance],
    ['Special Allowance',p.specialAllowance],['Sales Commission',p.commissions],['Performance Bonus',p.bonuses],['Overtime Earnings',p.overtimePay]];
  for (const a of p.allowancesBreakdown || []) {
    const name = a.name || a.type || 'Allowance';
    if (!/house|medical|conveyance|special/i.test(name)) earning.push([name,a.amount]);
  }
  const deductions = [['Salary Tax Withheld',p.incomeTax],['Unpaid Leave / LWP',p.unpaidLeaveDeduction],
    ['Loan / Advance Installment',p.loanDeduction],['Other Deductions',p.otherDeductions]];
  const table = (title, entries, totalLabel, total) => '<section><h2>' + title + '</h2><table><thead><tr><th>Description</th><th>Amount (PKR)</th></tr></thead><tbody>' +
    entries.filter(([label,v]) => label === 'Basic Salary' || label === 'Salary Tax Withheld' || Number(v) !== 0 && Number.isFinite(Number(v)))
      .map(([label,v]) => '<tr><td>' + e(label) + '</td><td class="amount">' + money(v) + '</td></tr>').join('') +
    '<tr class="total"><td>' + totalLabel + '</td><td class="amount">PKR ' + money(total) + '</td></tr></tbody></table></section>';
  const stats = [['Calendar Days',p.calendarDays ?? p.workingDays],['Payable Days',p.payableDays],
    ['Days Present',p.daysPresent ?? 0],['Unpaid Leaves',p.unpaidLeaves ?? 0],['Overtime',(p.overtimeHours ?? 0)+' hrs']];
  return '<!doctype html><html><head><meta charset="utf-8"><title>Payslip</title><style>' +
    '@page{size:A4 portrait;margin:15mm}*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}' +
    'html,body{margin:0;padding:0;background:#fff;color:#203246;font:11pt/1.4 Arial,Helvetica,sans-serif}' +
    'header{display:flex;justify-content:space-between;align-items:center;gap:5mm;background:#10253d;color:white;padding:5mm;border-radius:6pt 6pt 0 0}' +
    'h1{font-size:20pt;margin:0;line-height:1.2}header p{font-size:9pt;color:#dbe5f1;margin:1mm 0 0}.right{text-align:right;font-size:10pt}' +
    '.brand{display:flex;align-items:center;gap:3mm}.badge{font-size:8pt;border:1px solid #b1c1d1;padding:1mm 2mm;border-radius:3pt}' +
    '.details,.stats{width:100%;display:table;table-layout:fixed;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:5pt;margin:5mm 0;padding:2.5mm}' +
    '.row{display:table-row}.field,.stat{display:table-cell;vertical-align:top;overflow-wrap:anywhere;padding:2mm 3mm}' +
    '.field{width:50%}.field span,.field b,.stat span,.stat b{display:block}.field span,.stat span{color:#526579;font-size:9pt}.field b{font-size:11pt;margin-top:.5mm}' +
    '.stats{padding:1mm;margin:5mm 0}.stat{width:20%;text-align:center;border-right:1px solid #cbd5e1}.stat:last-child{border:0}.stat b{font-size:13pt;color:#10253d}' +
    '.columns{display:table;width:100%;table-layout:fixed;margin:6mm 0}.columns>div{display:table-cell;width:50%;vertical-align:top}.columns>div:first-child{padding-right:3mm}.columns>div:last-child{padding-left:3mm}' +
    'h2{font-size:13pt;color:#10253d;margin:0 0 2mm}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:2.5mm 1mm;border-bottom:1px solid #d5dee8;overflow-wrap:anywhere}' +
    'th{font-size:8.5pt;color:#526579;text-transform:uppercase}th:last-child,.amount{text-align:right}.amount{white-space:nowrap;font-weight:600}.total td{border-top:1.5pt solid #9aabba;font-weight:bold;color:#10253d}' +
    '.net{display:flex;align-items:center;justify-content:space-between;gap:4mm;background:#10253d;color:white;padding:5mm;border-radius:8pt;margin:6mm 0;break-inside:avoid}.net strong{font-size:18pt;color:#72e2c4;white-space:nowrap}.net p{margin:1mm 0 0;color:#dbe5f1;font-size:9.5pt}' +
    '.sign{display:table;width:100%;table-layout:fixed;margin:6mm 0;break-inside:avoid}.sign>div{display:table-cell;width:50%;padding-right:4mm}.sign b{display:block;border-bottom:1px solid #cbd5e1;padding-bottom:2mm}.sign p{font-size:9pt;color:#526579}' +
    'footer{border-top:1px solid #cbd5e1;padding-top:3mm;text-align:center;font-size:9pt;color:#526579}header,.details,.stats,section{break-inside:avoid}' +
    '</style></head><body><header><div><div class="brand"><h1>iSysware HRMS</h1><b class="badge">' +
    (isDraft ? 'DRAFT PAYSLIP' : 'OFFICIAL PAYSLIP') + '</b></div><p>Software Systems &amp; Enterprise HR Platform</p></div>' +
    '<div class="right">SALARY SLIP<br><b>' + e(p.period) + '</b></div></header>' +
    '<div class="details"><div class="row">' + detail('Employee Name',p.employeeName) + detail('Bank Name',p.bankName) +
    '</div><div class="row">' + detail('Employee ID',p.employeeId) + detail('Account Title',p.accountTitle) +
    '</div><div class="row">' + detail('Designation',p.designation) + detail('IBAN / Account',p.iban || p.accountNumber) +
    '</div><div class="row">' + detail('Department',p.department) + detail('Payment Status',p.paymentStatus) + '</div></div>' +
    '<div class="stats"><div class="row">' + stats.map(([k,v]) => '<div class="stat"><span>' + e(k) + '</span><b>' + e(v) + '</b></div>').join('') + '</div></div>' +
    '<div class="columns"><div>' + table('Earnings',earning,'Gross Earnings',p.grossSalary ?? p.grossPay) + '</div><div>' +
    table('Deductions',deductions,'Total Deductions',p.totalDeductions) + '</div></div>' +
    '<div class="net"><div><b>Net Salary Payable</b><p>' + e(amountInWords) + '</p></div><strong>PKR ' + money(p.netPay ?? p.netPayable) + '</strong></div>' +
    '<div class="sign"><div><b>Prepared By: ' + e(p.preparedBy || 'Not available') + '</b><p>Verified with attendance &amp; leave records.</p></div>' +
    '<div><b>Approved By: ' + e(isDraft ? 'Pending review' : p.approvedBy || 'Not available') + '</b></div></div>' +
    '<footer>System-generated electronic payslip · iSysware HRMS</footer></body></html>';
}

export function printPayslip(payslip, options) {
  const frame = document.createElement('iframe');
  frame.title = 'Payslip print';
  frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:210mm;height:297mm;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open(); doc.write(payslipPrintHtml(payslip, options)); doc.close();
  const win = frame.contentWindow;
  win.addEventListener('afterprint', () => frame.remove(), { once: true });
  requestAnimationFrame(() => requestAnimationFrame(() => { win.focus(); win.print(); }));
}
