/* FreeBizCalcs — pure calculation functions (browser + Node, zero dependencies). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calcs = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var num = function (x, d) { var y = Number(x); return isFinite(y) ? y : (d || 0); };
  var div = function (a, b) { if (b === 0) return null; var r = a / b; return isFinite(r) ? r : null; };

  /* ---------- statistics helpers ---------- */
  function upperTail(x) { // Q(x) for x > 0 via continued fraction
    var f = x, k;
    for (k = 80; k >= 1; k--) f = x + k / f;
    return Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) / f;
  }
  function normCdf(x) {
    if (x === 0) return 0.5;
    var ax = Math.abs(x);
    if (ax > 3) { var q = upperTail(ax); return x > 0 ? 1 - q : q; }
    var term = x, sum = x, k;
    for (k = 1; k < 200; k++) {
      term *= x * x / (2 * k + 1); sum += term;
      if (Math.abs(term) < 1e-17 * Math.abs(sum)) break;
    }
    return 0.5 + sum * Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  }
  function normInv(p) { // Acklam + one Halley refinement
    if (!(p > 0 && p < 1)) return NaN;
    var a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    var b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    var c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    var d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    var pl = 0.02425, x, q, r;
    if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else { q = p - 0.5; r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    var e = normCdf(x) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2);
    return x - u / (1 + x * u / 2);
  }

  /* ---------- 1. Shopify / WooCommerce margin ---------- */
  function shopify(v) {
    var price = num(v.price), cogs = num(v.cogs), shipCharged = num(v.shipCharged), shipCost = num(v.shipCost);
    var f = num(v.feePct) / 100, fixed = num(v.feeFixed), p = num(v.platformPct) / 100;
    var ad = num(v.adPerOrder), r = num(v.refundPct) / 100, orders = num(v.orders), tm = num(v.targetMargin) / 100;
    var revenue = price + shipCharged;
    var processing = revenue * f + fixed, platform = price * p, refundLoss = price * r;
    var profit = revenue - cogs - shipCost - processing - platform - ad - refundLoss;
    var K = fixed + cogs + shipCost + ad, dEff = 1 - f - p - r;
    var be = dEff > 0 ? (K - shipCharged * (1 - f)) / dEff : null;
    var priceForTarget = dEff - tm > 0 ? (K - shipCharged * (1 - f) + tm * shipCharged) / (dEff - tm) : null;
    return {
      cogs: cogs, shipCost: shipCost, ad: ad, orders: orders,
      revenue: revenue, processing: processing, platform: platform, refundLoss: refundLoss, totalFees: processing + platform,
      profit: profit, margin: div(profit, revenue), markup: div(profit, cogs + shipCost),
      monthlyRevenue: revenue * orders, monthlyProfit: profit * orders,
      breakevenPrice: be === null ? null : Math.max(be, 0),
      priceForTarget: priceForTarget !== null && priceForTarget > 0 ? priceForTarget : null
    };
  }

  /* ---------- 2. SaaS LTV / CAC ---------- */
  function saas(v) {
    var customers = num(v.customers), arpa = num(v.arpa), churn = num(v.churnPct) / 100, gm = num(v.gmPct) / 100;
    var cac = num(v.cac), add = num(v.newPerMonth), tr = num(v.targetRatio, 3);
    var mrr = customers * arpa, gmPerMonth = arpa * gm;
    var ltv = churn > 0 ? gmPerMonth / churn : null;
    var proj = [], c = customers, m;
    for (m = 0; m <= 24; m++) { proj.push({ month: m, customers: c, mrr: c * arpa }); c = c * (1 - churn) + add; }
    return {
      mrr: mrr, arr: mrr * 12, ltv: ltv, ratio: ltv === null ? null : div(ltv, cac),
      paybackMonths: div(cac, gmPerMonth), lifetimeMonths: churn > 0 ? 1 / churn : null,
      maxCac: ltv === null || tr <= 0 ? null : ltv / tr,
      steadyState: churn > 0 ? add / churn : null, projection: proj,
      annualChurn: 1 - Math.pow(1 - churn, 12)
    };
  }

  /* ---------- 3. Payment fees ---------- */
  var PROVIDERS = ['stripe', 'paypal', 'gumroad', 'lemon'];
  function netAfterFee(price, pct, fixed) { return price - (price * pct / 100 + fixed); }
  function priceForNet(target, pct, fixed) { return div(target + fixed, 1 - pct / 100); }
  function payment(v) {
    var price = num(v.price), vol = num(v.volume), target = num(v.targetNet), rows = [];
    PROVIDERS.forEach(function (k) {
      var pct = num(v[k + 'Pct']), fx = num(v[k + 'Fix']);
      var fee = price * pct / 100 + fx;
      rows.push({
        key: k, pct: pct, fixed: fx, fee: fee, net: price - fee, effectivePct: div(fee, price),
        monthlyFees: fee * vol, requiredPrice: pct < 100 ? priceForNet(target, pct, fx) : null
      });
    });
    var best = rows.reduce(function (a, b) { return b.net > a.net ? b : a; }, rows[0]);
    var worst = rows.reduce(function (a, b) { return b.net < a.net ? b : a; }, rows[0]);
    return { rows: rows, best: best.key, worst: worst.key, savingsMonthly: (best.net - worst.net) * vol };
  }

  /* ---------- 4. ROAS / breakeven ---------- */
  function roas(v) {
    var spend = num(v.spend), clicks = num(v.clicks), cr = num(v.convPct) / 100, aov = num(v.aov), gm = num(v.gmPct) / 100;
    var orders = clicks * cr, revenue = orders * aov, cpc = div(spend, clicks);
    var grossProfit = revenue * gm;
    return {
      orders: orders, revenue: revenue, roas: div(revenue, spend), cpa: div(spend, orders), cpc: cpc,
      breakevenRoas: div(1, gm), breakevenCpa: aov * gm,
      breakevenConvPct: (cpc !== null && aov * gm > 0) ? cpc / (aov * gm) * 100 : null,
      grossProfit: grossProfit, netProfit: grossProfit - spend, poas: div(grossProfit, spend),
      maxCpc: aov * gm * cr
    };
  }

  /* ---------- 5. Email ROI ---------- */
  function email(v) {
    var list = num(v.list), open = num(v.openPct) / 100, ctor = num(v.ctorPct) / 100, conv = num(v.convPct) / 100;
    var aov = num(v.aov), sends = num(v.sends), cost = num(v.monthlyCost), gm = num(v.gmPct) / 100, growth = num(v.growthPct) / 100;
    var opens = list * open, clicks = opens * ctor, orders = clicks * conv, revPerSend = orders * aov;
    var revMonth = revPerSend * sends, profitMonth = revMonth * gm - cost;
    var perSub = div(revMonth, list), proj = [], l = list, m;
    for (m = 0; m <= 12; m++) { proj.push({ month: m, list: l, revenue: l * open * ctor * conv * aov * sends }); l = l * (1 + growth); }
    return {
      opens: opens, clicks: clicks, orders: orders, revPerSend: revPerSend, revenueMonthly: revMonth,
      profitMonthly: profitMonth, roi: div(profitMonth, cost), revPerSubscriber: perSub,
      breakevenList: perSub === null || gm <= 0 ? null : div(cost, perSub * gm), projection: proj,
      annualProfit: profitMonth * 12
    };
  }

  /* ---------- 6. Agency / freelance rate ---------- */
  function agency(v) {
    var take = num(v.takeHome), over = num(v.overhead), tax = num(v.taxPct) / 100, off = num(v.weeksOff);
    var hpw = num(v.hoursPerWeek), util = num(v.utilPct) / 100, buf = num(v.bufferPct) / 100;
    var ph = num(v.projectHours), cont = num(v.contingencyPct) / 100;
    var workWeeks = Math.max(52 - off, 0), billable = workWeeks * hpw * util;
    var gross = tax < 1 ? take / (1 - tax) : null;
    var total = gross === null ? null : (gross + over) * (1 + buf);
    var rate = total === null ? null : div(total, billable);
    return {
      workWeeks: workWeeks, billableHours: billable, grossIncomeNeeded: gross, revenueTarget: total, hourlyRate: rate,
      dayRate: rate === null ? null : rate * 8, monthlyRevenue: total === null ? null : total / 12,
      projectQuote: rate === null ? null : ph * rate * (1 + cont),
      projectBase: rate === null ? null : ph * rate,
      effectiveHourlyAllHours: total === null ? null : div(total, workWeeks * hpw)
    };
  }
  function agencyTakeHomeAtRate(v, rate) { // inverse of agency(): take-home produced by a given hourly rate
    var r = agency(v), tax = num(v.taxPct) / 100;
    var revenue = rate * r.billableHours;
    return (revenue / (1 + num(v.bufferPct) / 100) - num(v.overhead)) * (1 - tax);
  }

  /* ---------- 7. LLM API cost ---------- */
  var LLM_MODELS = ['gptMini', 'gptFlag', 'claudeHaiku', 'claudeSonnet', 'geminiFlash', 'geminiPro'];
  function llm(v) {
    var calls = num(v.callsPerDay), inT = num(v.inTokens), outT = num(v.outTokens), days = num(v.days, 30);
    var cached = num(v.cachedPct) / 100, mult = num(v.cacheMult, 1), rows = [];
    LLM_MODELS.forEach(function (k) {
      var pin = num(v[k + 'In']), pout = num(v[k + 'Out']);
      var perCall = (inT * (1 - cached) * pin + inT * cached * pin * mult + outT * pout) / 1e6;
      rows.push({ key: k, inPrice: pin, outPrice: pout, perCall: perCall, per1k: perCall * 1000, daily: perCall * calls, monthly: perCall * calls * days, yearly: perCall * calls * 365 });
    });
    var sorted = rows.slice().sort(function (a, b) { return a.monthly - b.monthly; });
    return { rows: rows, cheapest: sorted[0].key, priciest: sorted[sorted.length - 1].key, monthlyTokens: (inT + outT) * calls * days };
  }

  /* ---------- 8. A/B test ---------- */
  function abSampleSize(baselinePct, mdeRelPct, confPct, powerPct) {
    var p1 = baselinePct / 100, p2 = p1 * (1 + mdeRelPct / 100), alpha = 1 - confPct / 100, pw = powerPct / 100;
    if (!(p1 > 0 && p2 > 0 && p2 < 1 && p1 < 1) || p1 === p2 || !(alpha > 0 && alpha < 1) || !(pw > 0 && pw < 1)) return null;
    var za = normInv(1 - alpha / 2), zb = normInv(pw), pb = (p1 + p2) / 2;
    var n = Math.pow(za * Math.sqrt(2 * pb * (1 - pb)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)), 2) / Math.pow(p2 - p1, 2);
    return Math.ceil(n);
  }
  function abPower(baselinePct, mdeRelPct, confPct, n) { // power achieved with n per variant
    var p1 = baselinePct / 100, p2 = p1 * (1 + mdeRelPct / 100), alpha = 1 - confPct / 100;
    var za = normInv(1 - alpha / 2), pb = (p1 + p2) / 2;
    return normCdf((Math.abs(p2 - p1) * Math.sqrt(n) - za * Math.sqrt(2 * pb * (1 - pb))) / Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)));
  }
  function abtest(v) {
    var nA = num(v.visA), cA = num(v.convA), nB = num(v.visB), cB = num(v.convB), conf = num(v.confPct, 95);
    var errors = [];
    if (nA <= 0 || nB <= 0) errors.push('Visitors must be greater than 0 in both variants.');
    if (cA < 0 || cB < 0) errors.push('Conversions cannot be negative.');
    if (cA > nA || cB > nB) errors.push('Conversions cannot exceed visitors.');
    if (!(conf > 0 && conf < 100)) errors.push('Confidence must be between 0 and 100.');
    var out = { errors: errors, sample: abSampleSize(num(v.baselinePct), num(v.mdePct), conf, num(v.powerPct, 80)) };
    if (out.sample !== null) {
      var daily = num(v.dailyVisitors);
      out.sampleTotal = out.sample * 2; out.days = daily > 0 ? Math.ceil(out.sample * 2 / daily) : null;
    } else { out.sampleTotal = null; out.days = null; }
    if (errors.length) return out;
    var pA = cA / nA, pB = cB / nB, pp = (cA + cB) / (nA + nB), se = Math.sqrt(pp * (1 - pp) * (1 / nA + 1 / nB));
    var d = pB - pA, alpha = 1 - conf / 100, zc = normInv(1 - alpha / 2);
    var seU = Math.sqrt(pA * (1 - pA) / nA + pB * (1 - pB) / nB);
    out.rateA = pA; out.rateB = pB; out.diff = d; out.relLift = div(d, pA);
    out.z = se === 0 ? null : d / se; out.p = out.z === null ? null : 2 * normCdf(-Math.abs(out.z));
    out.ciLow = d - zc * seU; out.ciHigh = d + zc * seU;
    out.ciA = [pA - zc * Math.sqrt(pA * (1 - pA) / nA), pA + zc * Math.sqrt(pA * (1 - pA) / nA)];
    out.ciB = [pB - zc * Math.sqrt(pB * (1 - pB) / nB), pB + zc * Math.sqrt(pB * (1 - pB) / nB)];
    out.significant = out.p !== null && out.p < alpha;
    out.winner = !out.significant ? 'none' : (d > 0 ? 'B' : 'A');
    return out;
  }

  /* ---------- 9. Sponsor CPM ---------- */
  function sponsor(v) {
    var aud = num(v.audience), cpm = num(v.cpm), slots = num(v.slots), posts = num(v.posts);
    var st = num(v.sellPct) / 100, del = num(v.deliveryPct, 100) / 100, target = num(v.targetMonthly);
    var priceSlot = aud * del / 1000 * cpm, perPost = priceSlot * slots * st, month = perPost * posts;
    var bench = [['low', num(v.cpmLow)], ['mid', num(v.cpmMid)], ['high', num(v.cpmHigh)]].map(function (b) {
      var ps = aud * del / 1000 * b[1];
      return { key: b[0], cpm: b[1], priceSlot: ps, monthly: ps * slots * st * posts };
    });
    var denom = aud * del / 1000 * slots * st * posts;
    return { priceSlot: priceSlot, perPost: perPost, monthly: month, annual: month * 12, requiredCpm: div(target, denom), bench: bench, sellableSlotsMonth: slots * posts };
  }

  /* ---------- 10. Pricing tiers ---------- */
  var MIXES = [['Good-heavy', [70, 25, 5]], ['Balanced', [50, 35, 15]], ['Even split', [34, 33, 33]], ['Better-heavy', [25, 50, 25]], ['Best-heavy', [20, 30, 50]]];
  function pricingMrr(subs, prices, shares, annualPct, discPct) {
    var tot = shares[0] + shares[1] + shares[2];
    if (tot <= 0) return { norm: [0, 0, 0], tier: [0, 0, 0], mrr: 0, arpu: 0 };
    var eff = 1 - (annualPct / 100) * (discPct / 100), norm = shares.map(function (s) { return s / tot; });
    var tier = norm.map(function (s, i) { return subs * s * prices[i] * eff; });
    var mrr = tier[0] + tier[1] + tier[2];
    return { norm: norm, tier: tier, mrr: mrr, arpu: div(mrr, subs) || 0 };
  }
  function pricing(v) {
    var subs = num(v.subs), prices = [num(v.priceGood), num(v.priceBetter), num(v.priceBest)];
    var shares = [num(v.shareGood), num(v.shareBetter), num(v.shareBest)];
    var annual = num(v.annualPct), disc = num(v.discPct);
    var cur = pricingMrr(subs, prices, shares, annual, disc);
    var scen = MIXES.map(function (m) {
      var r = pricingMrr(subs, prices, m[1], annual, disc);
      return { name: m[0], shares: m[1], mrr: r.mrr, arpu: r.arpu, deltaPct: div(r.mrr - cur.mrr, cur.mrr) };
    });
    return {
      shareSum: shares[0] + shares[1] + shares[2], norm: cur.norm, tierMrr: cur.tier, mrr: cur.mrr, arr: cur.mrr * 12, arpu: cur.arpu,
      annualDiscountCost: pricingMrr(subs, prices, shares, 0, 0).mrr - cur.mrr, scenarios: scen,
      bestShareOfMrr: cur.mrr > 0 ? cur.tier[2] / cur.mrr : null
    };
  }

  return {
    shopify: shopify, saas: saas, payment: payment, roas: roas, email: email, agency: agency, llm: llm,
    abtest: abtest, sponsor: sponsor, pricing: pricing,
    helpers: { normCdf: normCdf, normInv: normInv, abSampleSize: abSampleSize, abPower: abPower, netAfterFee: netAfterFee, priceForNet: priceForNet, agencyTakeHomeAtRate: agencyTakeHomeAtRate, pricingMrr: pricingMrr, PROVIDERS: PROVIDERS, LLM_MODELS: LLM_MODELS, MIXES: MIXES }
  };
});
