function partnerEarningsHtml(d) {
  const e = d.earnings;
  const sym = sym292(d);
  const g = pt301Gross(d);
  const mktNames = ["All markets", ...(d.partner.markets || [])];
  const idx = Math.max(0, Math.min(state.ptWalletMkt301 || 0, mktNames.length - 1));
  const cur = mktNames[idx];
  const mg = cur === "All markets" ? null : g.byMarket.get(cur) || { paying: 0, monthly: 0, toDate: 0 };
  const mktRows = [...g.byMarket.entries()].sort((a, b) => b[1].toDate - a[1].toDate);
  const stmtPanel = (d.viewer && d.viewer.isTeamMember) ? "" : `<div class="panel mt">
    <h3 style="margin-top:0">Your monthly statement</h3>
    <p class="small muted" style="margin:0 0 10px">One file with the month: every business, its plan, and the revenue it brought in across your markets. A closed month's statement is final. An open month downloads as a live snapshot and says so.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select id="pt-pack-month" onchange="ptPackSyncLink()"><option value="${new Date().toISOString().slice(0, 7)}">${new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })} (this month, live)</option></select>
      <a class="btn" id="pt-pack-link" href="/api/partner/pack?month=${new Date().toISOString().slice(0, 7)}">Download your monthly statement</a>
    </div>
    <p class="small muted" id="pt-pack-note" style="margin:8px 0 0"></p>
  </div>`;
  return `
  ${wsHead("Wallet", { sub: "The money from subscriptions in your markets: what has built up, what has been paid out, and what is still to come.", subKey: "pt-earnings" })}
  ${pt301HeroHtml(d, "wallet")}
  ${pt292PeriodBar(d)}
  ${pt301PeriodStrip(d)}
  <section class="ga292-card">
    <div class="ga292-card-head"><h3>By market</h3><span class="ga292-note" style="margin:0">Step through your cities</span></div>
    <div class="pt301-stepper" data-pt301-stepper>
      <button type="button" class="pt301-step-btn" onclick="return pt301WalletStep(-1)" aria-label="Previous market">&lsaquo;</button>
      <span class="pt301-step-name">${esc(cur)}</span>
      <button type="button" class="pt301-step-btn pt301-step-next" onclick="return pt301WalletStep(1)" aria-label="Next market">&rsaquo;</button>
    </div>
    ${mg ? `<div class="pt301-wallet-market">${pt292MktNums([[`${sym}${pt301M(mg.toDate)}`, "Revenue to date"], [`${sym}${pt301M(mg.monthly)}`, "Revenue / mo"], [String(mg.paying), "Paying businesses"]])}</div>` : `<p class="ga292-note">Paid out and still to come are paid across all your markets together, so they live in the totals at the top. Step through to see one city at a time.</p>`}
  </section>
  ${wsTabs([
    { label: "Building up", on: state.partnerEarnSeg !== "returns", onclick: "return ptEarnSetSeg('fund')" },
    { label: "Paid out", on: state.partnerEarnSeg === "returns", onclick: "return ptEarnSetSeg('returns')" },
  ])}
  ${state.partnerEarnSeg === "returns" ? `
  ${(e.payouts && e.payouts.length) ? `<div class="panel mt"><h3 style="margin-top:0">Payouts</h3>${e.payouts.map((p) => `<div class="flex-between" style="margin:0 0 8px"><span class="small">${esc(p.label || p.period || "Payout")}</span><span class="small"><strong>${sym}${pt301M(p.amount || 0)}</strong>${p.status ? ` &middot; ${esc(p.status)}` : ""}</span></div>`).join("")}</div>` : `
  <div class="panel mt"><h3 style="margin-top:0">No payouts yet</h3>
  <p class="small muted">Nothing has been paid out yet. When a payout lands, it shows here with its date and amount.</p></div>`}` : `
  <section class="ga292-card">
    <div class="ga292-card-head"><h3>Building up, by market</h3>${infoBtn290("accruing", "About building up")}</div>
    ${mktRows.length ? mktRows.map(([m, v]) => `<div class="pt301-src-row"><strong>${esc(m)}</strong><span>${sym}${pt301M(v.toDate)} to date &middot; ${sym}${pt301M(v.monthly)} / mo &middot; ${v.paying} paying</span></div>`).join("") : `<p class="ga292-note">Revenue starts the moment a business in your markets subscribes. It builds here first, then pays out under Paid out.</p>`}
    ${d.atFill ? `<p class="ga292-note" style="margin-top:10px">At full strength, subscriptions in your markets run about ${sym}${fmtNum(d.atFill.grossYearly)} a year in gross revenue. Modeled from the average partner market, not promised.</p>` : ""}
  </section>
  ${pt292DealCard(d)}
  ${pt292ChartsHtml(d)}
  `}
  ${stmtPanel}
  `;
}
