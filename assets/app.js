/* FreeBizCalcs — page glue: read inputs, call Calcs, paint cards / chart / table. No dependencies. */
(function () {
  'use strict';
  var id = document.body.getAttribute('data-calc');
  if (!id || !window.Calcs || !window.Calcs[id]) return;

  /* ---------- formatting ---------- */
  var cur0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var cur2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var cur4 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 4, maximumFractionDigits: 4 });
  var n0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  var n2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  var ok = function (x) { return x !== null && x !== undefined && isFinite(x); };
  var money = function (x) { return !ok(x) ? '—' : (Math.abs(x) >= 1000 ? cur0 : cur2).format(x); };
  var money4 = function (x) { return !ok(x) ? '—' : (Math.abs(x) < 0.1 ? cur4 : cur2).format(x); };
  var int = function (x) { return !ok(x) ? '—' : n0.format(x); };
  var dec = function (x) { return !ok(x) ? '—' : n2.format(x); };
  var pct = function (x, d) { return !ok(x) ? '—' : (x * 100).toFixed(d === undefined ? 1 : d) + '%'; };
  var times = function (x) { return !ok(x) ? '—' : n2.format(x) + '×'; };
  var months = function (x) { return !ok(x) ? '—' : n2.format(x) + ' mo'; };
  var tone = function (good, bad) { return good ? 'good' : (bad ? 'bad' : 'warn'); };

  var NAMES = {
    stripe: 'Stripe', paypal: 'PayPal', gumroad: 'Gumroad', lemon: 'Lemon Squeezy',
    gptMini: 'Small OpenAI-class', gptFlag: 'Flagship OpenAI-class', claudeHaiku: 'Small Claude-class',
    claudeSonnet: 'Mid Claude-class', geminiFlash: 'Small Gemini-class', geminiPro: 'Large Gemini-class'
  };

  /* ---------- painters ---------- */
  function card(k, v, s, t) { return '<div class="card ' + (t || 'main') + '"><div class="k">' + k + '</div><div class="v">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>'; }
  function bars(items) {
    var max = 0; items.forEach(function (i) { max = Math.max(max, Math.abs(i.value)); });
    return '<div class="bars" role="list">' + items.map(function (i) {
      var w = max > 0 ? Math.max(Math.abs(i.value) / max * 100, 0) : 0;
      return '<div class="bar-row" role="listitem"><span>' + i.label + '</span><span class="bar-track"><span class="bar-fill ' + (i.value < 0 ? 'neg' : (i.cls || '')) + '" style="width:' + w.toFixed(1) + '%"></span></span><span class="bar-val">' + i.text + '</span></div>';
    }).join('') + '</div>';
  }
  function line(series, fmtY, xLabel, aria) {
    var W = 640, H = 280, L = 62, R = 12, T = 12, B = 30, maxY = 0, minY = 0, maxX = 0;
    series.forEach(function (s) { s.pts.forEach(function (p) { maxY = Math.max(maxY, p[1]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); }); });
    if (maxY === minY) maxY = minY + 1;
    var sx = function (x) { return L + (maxX ? x / maxX : 0) * (W - L - R); };
    var sy = function (y) { return T + (1 - (y - minY) / (maxY - minY)) * (H - T - B); };
    var out = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + aria + '">', i;
    for (i = 0; i <= 4; i++) {
      var yv = minY + (maxY - minY) * i / 4, yy = sy(yv);
      out += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '"/><text x="' + (L - 6) + '" y="' + (yy + 4).toFixed(1) + '" text-anchor="end">' + fmtY(yv) + '</text>';
    }
    for (i = 0; i <= 4; i++) { var xv = Math.round(maxX * i / 4); out += '<text x="' + sx(xv).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + xLabel + ' ' + xv + '</text>'; }
    series.forEach(function (s, k) { out += '<polyline class="s' + k + '" points="' + s.pts.map(function (p) { return sx(p[0]).toFixed(1) + ',' + sy(p[1]).toFixed(1); }).join(' ') + '"/>'; });
    out += '</svg>';
    if (series.length > 1) out += '<div class="legend">' + series.map(function (s, k) { return '<span>' + (k ? '- - ' : '— ') + s.name + '</span>'; }).join('') + '</div>';
    return out;
  }
  function table(head, rows, hl) {
    return '<div class="tablewrap"><table><thead><tr>' + head.map(function (h) { return '<th scope="col">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r, i) { return '<tr' + (hl === i ? ' class="hl"' : '') + '>' + r.map(function (c, j) { return j === 0 ? '<th scope="row" style="text-align:left;font-weight:500;color:inherit;font-size:inherit">' + c + '</th>' : '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }

  /* ---------- views ---------- */
  var VIEWS = {
    shopify: function (r) {
      var rev = r.revenue;
      var p = function (x) { return rev ? pct(x / rev) : '—'; };
      var cards = [
        card('Net profit per order', money(r.profit), 'Monthly: ' + money(r.monthlyProfit), r.profit > 0 ? 'good' : 'bad'),
        card('Net margin', pct(r.margin), 'of revenue incl. shipping charged', r.margin === null ? 'warn' : tone(r.margin >= 0.2, r.margin < 0.05)),
        card('Break-even price', money(r.breakevenPrice), 'Profit is zero at this price'),
        card('Price for target margin', money(r.priceForTarget), r.priceForTarget === null ? 'Not reachable with these fees' : 'Reaches your target margin'),
        card('Total fees per order', money(r.totalFees), p(r.totalFees) + ' of revenue', 'warn'),
        card('Markup on cost', pct(r.markup, 0), 'profit ÷ (COGS + shipping)')
      ];
      var items = [['Product cost', r.cogs], ['Shipping cost', r.shipCost], ['Payment processing', r.processing], ['Platform fee', r.platform], ['Ads', r.ad], ['Refund loss', r.refundLoss], ['Net profit', r.profit]];
      return { cards: cards, notes: r.profit < 0 ? ['This product loses money per order with the current inputs.'] : [], chart: bars(items.map(function (i, k) { return { label: i[0], value: i[1], text: money(i[1]) + ' · ' + p(i[1]), cls: k === 6 ? 'pos' : '' }; })),
        table: table(['Item', 'Per order', '% of revenue', 'Per month'], items.map(function (i) { return [i[0], money(i[1]), p(i[1]), money(i[1] * r.orders)]; }).concat([['Revenue (price + shipping)', money(rev), '100%', money(r.monthlyRevenue)]]), 6) };
    },
    saas: function (r, v) {
      var cards = [
        card('MRR', money(r.mrr), 'ARR ' + money(r.arr)),
        card('LTV', money(r.ltv), r.ltv === null ? 'Needs churn above 0%' : 'Lifetime ' + dec(r.lifetimeMonths) + ' months'),
        card('LTV : CAC', times(r.ratio), 'Target ' + dec(v.targetRatio) + '×', r.ratio === null ? 'warn' : tone(r.ratio >= v.targetRatio, r.ratio < 1)),
        card('CAC payback', months(r.paybackMonths), 'Months of gross profit to recover CAC', r.paybackMonths === null ? 'warn' : tone(r.paybackMonths <= 12, r.paybackMonths > 24)),
        card('Max CAC for target', money(r.maxCac), 'LTV ÷ target ratio'),
        card('Annualised churn', pct(r.annualChurn), 'from monthly churn', 'warn')
      ];
      var p = r.projection;
      return { cards: cards, notes: [], chart: line([{ name: 'MRR', pts: p.map(function (x) { return [x.month, x.mrr]; }) }], function (y) { return money(y); }, 'M', 'MRR projection over 24 months'),
        table: table(['Metric', 'Value'], [['Customer lifetime', months(r.lifetimeMonths)], ['Steady-state customers (new ÷ churn)', int(r.steadyState)], ['MRR in 12 months', money(p[12].mrr)], ['MRR in 24 months', money(p[24].mrr)], ['Customers in 24 months', int(p[24].customers)]]) };
    },
    payment: function (r, v) {
      var best = r.rows.filter(function (x) { return x.key === r.best; })[0], worst = r.rows.filter(function (x) { return x.key === r.worst; })[0];
      var cards = [
        card('Keep most with', NAMES[best.key], money(best.net) + ' net per sale', 'good'),
        card('Keep least with', NAMES[worst.key], money(worst.net) + ' net per sale', 'bad'),
        card('Monthly difference', money(r.savingsMonthly), 'best vs worst at ' + int(v.volume) + ' sales'),
        card('Lowest effective fee', pct(best.effectivePct, 2), 'on a ' + money(v.price) + ' sale')
      ];
      return { cards: cards, notes: ['Prefilled rates are editable examples — confirm them on each provider\'s pricing page.'],
        chart: bars(r.rows.map(function (x) { return { label: NAMES[x.key], value: x.net, text: money(x.net), cls: x.key === r.best ? 'pos' : '' }; })),
        table: table(['Provider', 'Rate', 'Fee / sale', 'Net / sale', 'Effective %', 'Fees / month', 'Price for target net'], r.rows.map(function (x) { return [NAMES[x.key], dec(x.pct) + '% + ' + money(x.fixed), money(x.fee), money(x.net), pct(x.effectivePct, 2), money(x.monthlyFees), money(x.requiredPrice)]; })) };
    },
    roas: function (r, v) {
      var cards = [
        card('ROAS', times(r.roas), 'Break-even ' + times(r.breakevenRoas), r.roas === null || r.breakevenRoas === null ? 'warn' : tone(r.roas >= r.breakevenRoas, r.roas < r.breakevenRoas)),
        card('Net profit after ads', money(r.netProfit), 'gross profit − ad spend', r.netProfit > 0 ? 'good' : 'bad'),
        card('CPA', money(r.cpa), 'Break-even CPA ' + money(r.breakevenCpa), r.cpa === null ? 'warn' : tone(r.cpa <= r.breakevenCpa, r.cpa > r.breakevenCpa)),
        card('Break-even conv. rate', ok(r.breakevenConvPct) ? r.breakevenConvPct.toFixed(2) + '%' : '—', 'You have ' + dec(v.convPct) + '%'),
        card('Revenue', money(r.revenue), int(r.orders) + ' orders'),
        card('Max CPC you can pay', money(r.maxCpc), 'at your conversion rate')
      ];
      return { cards: cards, notes: [], chart: bars([{ label: 'Your ROAS', value: r.roas || 0, text: times(r.roas), cls: r.roas >= r.breakevenRoas ? 'pos' : 'neg' }, { label: 'Break-even ROAS', value: r.breakevenRoas || 0, text: times(r.breakevenRoas), cls: 'alt' }]),
        table: table(['Metric', 'Value'], [['Orders', dec(r.orders)], ['Revenue', money(r.revenue)], ['Gross profit', money(r.grossProfit)], ['CPC', money(r.cpc)], ['CPA', money(r.cpa)], ['Profit on ad spend', times(r.poas)]]) };
    },
    email: function (r) {
      var cards = [
        card('Revenue per send', money(r.revPerSend), int(r.orders) + ' orders per campaign'),
        card('Monthly revenue', money(r.revenueMonthly), money(r.revPerSubscriber) + ' per subscriber'),
        card('Monthly profit', money(r.profitMonthly), 'after margin and costs', r.profitMonthly > 0 ? 'good' : 'bad'),
        card('ROI', r.roi === null ? '—' : pct(r.roi, 0), 'profit ÷ monthly cost', r.roi === null ? 'warn' : tone(r.roi >= 1, r.roi < 0)),
        card('Break-even list size', int(r.breakevenList), 'subscribers to cover cost'),
        card('Annual profit', money(r.annualProfit), 'at today\'s list size', 'warn')
      ];
      return { cards: cards, notes: [], chart: line([{ name: 'Monthly revenue', pts: r.projection.map(function (x) { return [x.month, x.revenue]; }) }], function (y) { return money(y); }, 'M', 'Projected monthly email revenue'),
        table: table(['Funnel step', 'Per campaign'], [['Emails opened', int(r.opens)], ['Clicks', int(r.clicks)], ['Orders', dec(r.orders)], ['Revenue', money(r.revPerSend)]]) };
    },
    agency: function (r, v) {
      var gross = r.grossIncomeNeeded || 0, base = gross + v.overhead, buf = r.revenueTarget === null ? 0 : r.revenueTarget - base;
      var cards = [
        card('Hourly rate', money(r.hourlyRate), 'to hit your income goal', 'main'),
        card('Day rate', money(r.dayRate), '8 billable hours'),
        card('Project quote', money(r.projectQuote), int(v.projectHours) + ' hrs + ' + dec(v.contingencyPct) + '% contingency'),
        card('Billable hours / year', int(r.billableHours), int(r.workWeeks) + ' work weeks'),
        card('Revenue target / year', money(r.revenueTarget), money(r.monthlyRevenue) + ' per month'),
        card('Rate if all hours billed', money(r.effectiveHourlyAllHours), 'unrealistic — shown for contrast', 'warn')
      ];
      var items = [['Take-home income', v.takeHome], ['Tax & social reserve', gross - v.takeHome], ['Overhead', v.overhead], ['Profit buffer', buf]];
      return { cards: cards, notes: v.taxPct >= 100 ? ['Tax reserve must be below 100%.'] : [], chart: bars(items.map(function (i) { return { label: i[0], value: i[1], text: money(i[1]) }; })),
        table: table(['Item', 'Amount'], items.map(function (i) { return [i[0], money(i[1])]; }).concat([['Revenue target', money(r.revenueTarget)], ['Project price before contingency', money(r.projectBase)]]), 4) };
    },
    llm: function (r, v) {
      var byKey = {}; r.rows.forEach(function (x) { byKey[x.key] = x; });
      var lo = byKey[r.cheapest], hi = byKey[r.priciest];
      var cards = [
        card('Cheapest option', money(lo.monthly), NAMES[lo.key] + ' / month', 'good'),
        card('Most expensive option', money(hi.monthly), NAMES[hi.key] + ' / month', 'bad'),
        card('Spread', lo.monthly > 0 ? times(hi.monthly / lo.monthly) : '—', 'priciest ÷ cheapest'),
        card('Tokens per month', int(r.monthlyTokens / 1e6) + 'M', 'input + output')
      ];
      return { cards: cards, notes: ['Prices are editable examples, not live quotes. Check each provider\'s pricing page.'],
        chart: bars(r.rows.slice().sort(function (a, b) { return a.monthly - b.monthly; }).map(function (x) { return { label: NAMES[x.key], value: x.monthly, text: money(x.monthly), cls: x.key === r.cheapest ? 'pos' : '' }; })),
        table: table(['Model tier', 'In / Out per 1M', 'Per call', 'Per 1,000 calls', 'Per month', 'Per year'], r.rows.map(function (x) { return [NAMES[x.key], money(x.inPrice) + ' / ' + money(x.outPrice), money4(x.perCall), money(x.per1k), money(x.monthly), money(x.yearly)]; })) };
    },
    abtest: function (r) {
      if (r.errors.length) return { cards: [], notes: r.errors.map(function (e) { return { err: e }; }), chart: '', table: '' };
      var verdict = r.significant ? 'Variant ' + r.winner + ' wins' : 'Not significant';
      var cards = [
        card('Result', verdict, r.significant ? 'Unlikely to be random noise' : 'Keep collecting data', r.significant ? (r.winner === 'B' ? 'good' : 'bad') : 'warn'),
        card('p-value', r.p === null ? '—' : (r.p < 0.0001 ? '< 0.0001' : r.p.toFixed(4)), 'two-sided z-test'),
        card('Relative lift', r.relLift === null ? '—' : pct(r.relLift, 1), pct(r.rateA, 2) + ' → ' + pct(r.rateB, 2)),
        card('Difference CI', pct(r.ciLow, 2) + ' to ' + pct(r.ciHigh, 2), 'absolute, B − A'),
        card('Sample per variant', int(r.sample), r.sample === null ? 'Check planning inputs' : 'for the planned effect'),
        card('Days to run', int(r.days), r.sampleTotal ? int(r.sampleTotal) + ' visitors total' : '')
      ];
      var pc = function (x) { return (x * 100).toFixed(2) + '%'; };
      return { cards: cards, notes: [], chart: bars([{ label: 'A (control)', value: r.rateA, text: pc(r.rateA) + ' [' + pc(r.ciA[0]) + '–' + pc(r.ciA[1]) + ']', cls: 'alt' }, { label: 'B (variant)', value: r.rateB, text: pc(r.rateB) + ' [' + pc(r.ciB[0]) + '–' + pc(r.ciB[1]) + ']' }]),
        table: table(['Statistic', 'Value'], [['z-score', r.z === null ? '—' : r.z.toFixed(3)], ['p-value', r.p === null ? '—' : r.p.toExponential(3)], ['Absolute difference', pct(r.diff, 3)], ['Rate A', pc(r.rateA)], ['Rate B', pc(r.rateB)], ['Sample per variant (plan)', int(r.sample)]]) };
    },
    sponsor: function (r, v) {
      var cards = [
        card('Price per sponsor slot', money(r.priceSlot), 'at ' + money(v.cpm) + ' CPM'),
        card('Revenue per post', money(r.perPost), dec(v.slots) + ' slot(s) × ' + dec(v.sellPct) + '% sold'),
        card('Monthly income', money(r.monthly), 'goal ' + money(v.targetMonthly), r.monthly >= v.targetMonthly ? 'good' : 'warn'),
        card('Yearly income', money(r.annual)),
        card('CPM needed for goal', money(r.requiredCpm), 'at your current inventory')
      ];
      var names = { low: 'Low CPM', mid: 'Mid CPM', high: 'High CPM' };
      return { cards: cards, notes: [], chart: bars(r.bench.map(function (b) { return { label: names[b.key] + ' (' + money(b.cpm) + ')', value: b.monthly, text: money(b.monthly) }; })),
        table: table(['Scenario', 'CPM', 'Price per slot', 'Monthly income'], r.bench.map(function (b) { return [names[b.key], money(b.cpm), money(b.priceSlot), money(b.monthly)]; })) };
    },
    pricing: function (r, v) {
      var cards = [
        card('MRR', money(r.mrr), 'ARR ' + money(r.arr)),
        card('ARPU', money(r.arpu), 'per customer / month'),
        card('Best tier share of MRR', pct(r.bestShareOfMrr, 0), pct(r.norm[2], 0) + ' of customers'),
        card('Cost of annual discount', money(r.annualDiscountCost), 'per month vs no discount', 'warn')
      ];
      var notes = Math.abs(r.shareSum - 100) > 0.001 ? ['Shares sum to ' + dec(r.shareSum) + '% so they were normalised to 100%.'] : [];
      var names = ['Good', 'Better', 'Best'];
      var rows = names.map(function (n, i) { return [n + ' (' + money([v.priceGood, v.priceBetter, v.priceBest][i]) + ')', pct(r.norm[i], 1), money(r.tierMrr[i]), '—']; });
      rows.push(['<strong>Your mix – total</strong>', '100%', money(r.mrr), '—']);
      r.scenarios.forEach(function (s) { rows.push([s.name + ' (' + s.shares.join('/') + ')', '—', money(s.mrr), s.deltaPct === null ? '—' : (s.deltaPct >= 0 ? '+' : '') + pct(s.deltaPct, 1)]); });
      return { cards: cards, notes: notes, chart: bars([{ label: 'Your mix', value: r.mrr, text: money(r.mrr), cls: 'pos' }].concat(r.scenarios.map(function (s) { return { label: s.name + ' ' + s.shares.join('/'), value: s.mrr, text: money(s.mrr), cls: 'alt' }; }))),
        table: table(['Plan / scenario', 'Customer share', 'MRR', 'vs your mix'], rows, 3) };
    }
  };

  /* ---------- wiring ---------- */
  var form = document.getElementById('calc');
  function read() {
    var v = {}; Array.prototype.forEach.call(form.querySelectorAll('input[data-field]'), function (el) {
      var x = parseFloat(el.value); v[el.getAttribute('data-field')] = isFinite(x) ? x : 0;
    }); return v;
  }
  function set(elId, html) { var el = document.getElementById(elId); if (el) el.innerHTML = html; }
  function render() {
    var v = read(), r = window.Calcs[id](v), vw = VIEWS[id](r, v);
    set('cards', vw.cards.join(''));
    set('notes', vw.notes.map(function (n) { return typeof n === 'string' ? '<p>' + n + '</p>' : '<p class="err">' + n.err + '</p>'; }).join(''));
    set('chart', vw.chart); set('table', vw.table);
  }
  form.addEventListener('input', render);
  var rb = document.getElementById('reset');
  if (rb) rb.addEventListener('click', function () {
    Array.prototype.forEach.call(form.querySelectorAll('input[data-field]'), function (el) { el.value = el.getAttribute('data-default'); });
    render();
  });
  render();
})();
