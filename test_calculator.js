// Checks the calculator's JavaScript engine against the Python model (build/results.json).
// Run: node calculator/test_calculator.js   (exit code 1 on any mismatch)
"use strict";
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod = { exports: {} };
new Function("module", src)(mod);
const EMI = mod.exports;
const R = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "build", "results.json"), "utf8"));

let fails = 0, n = 0;
function eq(name, got, want, tol = 1) {
  n++;
  if (Math.abs(got - want) > tol) { fails++; console.log(`FAIL ${name}: got ${got.toFixed(2)} want ${want}`); }
}

// 1) EMI grid (₹50L/₹75L/₹1Cr x 15/20/25/30 years at the illustrative rate)
for (const g of R.loans.grid) eq(`emi ${g.loan} ${g.years}y`, EMI.emi(g.loan, R.assumptions.rate, g.years * 12), g.emi);
for (const s of R.loans.sensitivity) eq(`emi ${s.loan} @${s.rate}`, EMI.emi(s.loan, s.rate, 240), s.emi);

// 2) Rahul's 5-step result for each approach
const F = R.family, A = R.assumptions;
for (const [name, a] of Object.entries(R.afford)) {
  const x = { income: F.rahul_income, spouse: F.priya_income, existing: F.car_emi, household: F.household,
    dependents: F.dependents_planned, investments: F.investments, emergency: F.emergency_fund, rate: A.rate,
    tenure: A.tenure_years, upcoming: A.childcare, running: R.month1.running, bufferBase: A.buffer[name],
    perDependent: A.per_dependent, stress: { conservative: 0.02, balanced: 0.01, aggressive: 0 }[name],
    consider: F.loan };
  const r = EMI.compute(x);
  eq(`${name} capacity`, r.cap, a.emi_capacity);
  eq(`${name} affordable loan`, r.affordable, a.affordable_loan);
  eq(`${name} comfortable low`, r.comfortable[0], a.comfortable_emi[0]);
  eq(`${name} comfortable high`, r.comfortable[1], a.comfortable_emi[1]);
  eq(`${name} total interest`, r.interest, a.total_interest);
  eq(`${name} surplus`, r.surplus, a.surplus_after_emi);
  if (name === "balanced") {
    for (const w of a.what_if) {
      const rr = EMI.compute({ ...x, consider: w.loan });
      n++;
      if (rr.consider.label !== w.label) { fails++; console.log(`FAIL label ${w.loan}: ${rr.consider.label} vs ${w.label}`); }
      eq(`left ${w.loan}`, rr.consider.left0, w.left_after_emi);
    }
  }
}
console.log(`${n - fails}/${n} calculator checks passed`);
process.exit(fails ? 1 : 0);
