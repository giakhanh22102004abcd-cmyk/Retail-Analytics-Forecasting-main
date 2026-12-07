/**
 * Lõi tính toán của công cụ "Xếp hạng khách", không đụng tới giao diện (chạy được cả trong Node để kiểm thử).
 *
 * Cùng cách làm với src/retail_forecasting/analytics/customer_value.py, đã kiểm chứng 7 năm trên dữ liệu
 * của dự án (trang "Khách ưu tiên"):
 *   - Bỏ đơn huỷ; nhiều đơn của một khách trong cùng một ngày gộp thành một lần mua.
 *   - Điểm = hạng phần trăm của độ gần đây + số lần mua + tổng chi. Fader, Hardie & Lee (2005, Journal of
 *     Marketing Research 42(4)) cho thấy ba con số này đủ để ước tính giá trị tương lai của một khách.
 *     Chia khách thành 10 nhóm bằng nhau, nhóm 1 điểm cao nhất.
 *   - Kiểm chứng trên chính tệp: xếp hạng bằng dữ liệu trước mốc 12 tháng cuối, đo bằng doanh thu thực tế
 *     của 12 tháng đó, so với chọn ngẫu nhiên và chọn theo lần mua gần nhất.
 *   - Con số dự kiến của mỗi nhóm cho 12 tháng tới = kết quả thực tế của nhóm đó trong 12 tháng cuối. Khi tệp
 *     đủ 3 năm, chính quy tắc này được thử lại một năm trước đó (dự kiến đặt cạnh thực tế).
 *
 * Ngày là số ngày kể từ 01/01/1970 như trong forecast-core.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./forecast-core.js'));
  else (root.RF = root.RF || {}).customers = factory(root.RF.core);
})(typeof window !== 'undefined' ? window : globalThis, function (core) {
  'use strict';

  var DECILES = 10;
  var MIN_CUSTOMERS = 50;
  var MAX_SAMPLE_LINES = 5;
  /** Nhóm (từ 1 = tốt nhất) và việc nên làm, giống ACTIONS của customer_value.py. */
  var ACTIONS = [[1, 'keep'], [3, 'nurture'], [6, 'reactivate'], [10, 'low_cost']];
  var CANCELLED = /cancel|huy|refund|hoan tien|return|tra hang|tra lai|fail|that bai|void/;

  /* ------------------------------------------------------------------ */
  /* Chọn cột                                                            */
  /* ------------------------------------------------------------------ */

  var PATTERNS = {
    date: [/order date|purchase date|ngay (mua|dat|ban|don)/, /^(ds|day|time|ngay|date)$|date|ngay|thoi gian/],
    status: [/status|trang thai|tinh trang/],
    valueStrict: [/payment value|gia tri don|thanh tien|tong tien|order (value|total|amount)|thuc thu|khach tra/],
    value: [/revenue|doanh thu|sales|amount|value|total|gia tri|so tien|tien|thanh toan/],
    customer: [/^(customer|khach|khach hang|client|buyer|member|ma kh|makh)$/,
      /customer|khach|client|buyer|member|ma kh|makh|email|phone|dien thoai|sdt|so dt/]
  };

  function columnName(name) {
    return core.fold(name).replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function shareParsed(values, reader) {
    if (!values.length) return 0;
    return values.filter(function (value) { return reader.parse(value) !== null; }).length / values.length;
  }

  /** Đoán cột mã khách, ngày mua, giá trị đơn và trạng thái (không bắt buộc). -1 = không có. */
  function guessColumns(table) {
    var names = table.header.map(columnName);
    var pick = function (patterns, taken) {
      for (var p = 0; p < patterns.length; p++) {
        for (var i = 0; i < names.length; i++) {
          if (taken.indexOf(i) < 0 && patterns[p].test(names[i])) return i;
        }
      }
      return -1;
    };
    var date = pick(PATTERNS.date, []);
    var status = pick(PATTERNS.status, [date]);
    var value = pick(PATTERNS.valueStrict, [date, status]);
    var customer = pick(PATTERNS.customer, [date, status, value]);
    if (value < 0) value = pick(PATTERNS.value, [date, status, customer]);

    if (date < 0) {
      for (var d = 0; d < names.length && date < 0; d++) {
        if (d === customer || d === value || d === status) continue;
        var dates = core.sampleColumn(table.rows, d, 50);
        if (shareParsed(dates, core.dateReader(dates)) >= 0.8) date = d;
      }
    }
    if (value < 0) {
      for (var v = 0; v < names.length && value < 0; v++) {
        if (v === date || v === customer || v === status || /(^| )(id|ma|code|so)( |$)/.test(names[v])) continue;
        var numbers = core.sampleColumn(table.rows, v, 50);
        if (shareParsed(numbers, core.numberReader(numbers)) >= 0.8) value = v;
      }
    }
    return { customer: customer, date: date, value: value, status: status };
  }

  /* ------------------------------------------------------------------ */
  /* Từ bảng thô đến lần mua theo ngày của từng khách                    */
  /* ------------------------------------------------------------------ */

  function sortIds(ids) {
    var numeric = ids.every(function (id) { return /^\d+$/.test(id); });
    return numeric ? ids.sort(function (a, b) { return Number(a) - Number(b); }) : ids.sort();
  }

  /**
   * Gom bảng đơn hàng theo cách chọn cột `mapping` ({customer, date, value, status}; -1 = không dùng).
   *
   * Trả về { ok, errors[], warnings[], notes[], customers[{id, days[], values[]}], first, last, rows, used,
   * cancelled, purchases, verifiable }. `purchases` là số lần mua (khách × ngày); `verifiable` cho biết tệp
   * có đủ 2 năm để kiểm chứng hay không.
   */
  function readOrders(table, mapping) {
    var result = {
      ok: false, errors: [], warnings: [], notes: [], customers: [], first: null, last: null,
      rows: table.rows.length, used: 0, cancelled: 0, purchases: 0, verifiable: false
    };
    if (!table.rows.length) {
      result.errors.push('Tệp không có dòng dữ liệu nào bên dưới dòng tiêu đề.');
      return result;
    }
    if (mapping.customer < 0) result.errors.push('Chưa chọn cột mã khách.');
    if (mapping.date < 0) result.errors.push('Chưa chọn cột ngày mua.');
    if (mapping.value < 0) result.errors.push('Chưa chọn cột giá trị đơn.');
    var chosen = [mapping.customer, mapping.date, mapping.value].filter(function (index) { return index >= 0; });
    if (chosen.some(function (index, i) { return chosen.indexOf(index) !== i; })) {
      result.errors.push('Cột mã khách, ngày mua và giá trị đơn phải là ba cột khác nhau.');
    }
    if (result.errors.length) return result;

    var useStatus = mapping.status >= 0 && chosen.indexOf(mapping.status) < 0;
    var readDate = core.dateReader(core.sampleColumn(table.rows, mapping.date));
    var readValue = core.numberReader(core.sampleColumn(table.rows, mapping.value));
    var cell = function (row, index) { return row[index] === undefined ? '' : row[index]; };

    var byCustomer = Object.create(null);
    var bad = { date: [], value: [], customer: [] };
    var badCount = { date: 0, value: 0, customer: 0 };
    var firstBad = { date: null, value: null };
    var note = function (kind, line, raw) {
      badCount[kind] += 1;
      if (bad[kind].length < MAX_SAMPLE_LINES) bad[kind].push(line);
      if (raw !== undefined && firstBad[kind] === null) firstBad[kind] = raw;
    };

    table.rows.forEach(function (row, index) {
      var line = index + 2; // dòng 1 là tiêu đề
      var id = String(cell(row, mapping.customer)).trim();
      if (!id) { note('customer', line); return; }
      if (useStatus && CANCELLED.test(core.fold(cell(row, mapping.status)))) { result.cancelled += 1; return; }
      var day = readDate.parse(cell(row, mapping.date));
      if (day === null) { note('date', line, cell(row, mapping.date)); return; }
      var value = readValue.parse(cell(row, mapping.value));
      if (value === null) { note('value', line, cell(row, mapping.value)); return; }
      var days = byCustomer[id] || (byCustomer[id] = Object.create(null));
      days[day] = (days[day] || 0) + value;
      result.used += 1;
    });

    var ids = sortIds(Object.keys(byCustomer));
    var lines = function (list, count) { return 'dòng ' + list.join(', ') + (count > list.length ? '…' : ''); };
    var vi = function (n) { return n.toLocaleString('vi-VN'); };

    if (!ids.length) {
      result.errors.push(badCount.date
        ? 'Không đọc được ngày nào ở cột "' + table.header[mapping.date] + '"' +
          (firstBad.date !== null ? ' (ví dụ "' + String(firstBad.date).slice(0, 30) + '")' : '') +
          '. Ngày cần có dạng 2022-12-31 hoặc 31/12/2022.'
        : 'Không còn đơn nào sau khi bỏ dòng trống, dòng lỗi và đơn huỷ.');
      return result;
    }

    var negative = 0;
    result.customers = ids.map(function (id) {
      var days = Object.keys(byCustomer[id]).map(Number).sort(function (a, b) { return a - b; });
      var values = days.map(function (day) { return byCustomer[id][day]; });
      result.purchases += days.length;
      negative += values.filter(function (value) { return value < 0; }).length;
      if (result.first === null || days[0] < result.first) result.first = days[0];
      if (result.last === null || days[days.length - 1] > result.last) result.last = days[days.length - 1];
      return { id: id, days: days, values: values };
    });

    if (badCount.customer) result.warnings.push(badCount.customer + ' dòng không có mã khách nên bị bỏ qua (' + lines(bad.customer, badCount.customer) + ').');
    if (badCount.date) result.warnings.push(badCount.date + ' dòng có ngày không đọc được nên bị bỏ qua (' + lines(bad.date, badCount.date) + ').');
    if (badCount.value) {
      result.warnings.push(badCount.value + ' dòng có số tiền không đọc được nên bị bỏ qua (' + lines(bad.value, badCount.value) + ')' +
        (firstBad.value !== null ? ', ví dụ "' + String(firstBad.value).slice(0, 30) + '"' : '') + '.');
    }
    if (negative) result.warnings.push(negative + ' lần mua có tổng tiền âm (trả hàng nhiều hơn mua). Kiểm tra lại nếu không đúng.');
    if (result.cancelled) result.notes.push('Đã bỏ ' + vi(result.cancelled) + ' đơn huỷ hoặc trả lại theo cột "' + table.header[mapping.status] + '".');
    if (readValue.note) result.notes.push(readValue.note);
    if (result.used > result.purchases) {
      result.notes.push('Đã gộp ' + vi(result.used) + ' đơn thành ' + vi(result.purchases) + ' lần mua (một khách mua nhiều đơn trong cùng ngày).');
    }

    if (ids.length < MIN_CUSTOMERS) {
      result.errors.push('Tệp chỉ có ' + ids.length + ' khách. Cần ít nhất ' + MIN_CUSTOMERS + ' khách để chia 10 nhóm.');
      return result;
    }
    var end = result.last + 1;
    result.verifiable = result.first <= core.shiftYears(end, 2);
    if (!result.verifiable) {
      result.warnings.push('Tệp chưa đủ 2 năm (từ ' + core.viDate(result.first) + ' đến ' + core.viDate(result.last) +
        '): vẫn xếp hạng được, nhưng chưa kiểm chứng và chưa có số dự kiến cho 12 tháng tới.');
    }
    result.ok = true;
    return result;
  }

  /* ------------------------------------------------------------------ */
  /* Điểm, nhóm và kiểm chứng                                            */
  /* ------------------------------------------------------------------ */

  /** Khách đã mua trước `end`: lần đầu, lần cuối, số lần mua, tổng chi, số ngày từ lần cuối đến `end`. */
  function summarise(data, end) {
    var rows = [];
    data.customers.forEach(function (customer) {
      var purchases = 0;
      var spend = 0;
      for (var i = 0; i < customer.days.length && customer.days[i] < end; i++) {
        purchases += 1;
        spend += customer.values[i];
      }
      if (!purchases) return;
      var last = customer.days[purchases - 1];
      rows.push({
        id: customer.id, customer: customer, first: customer.days[0], last: last,
        purchases: purchases, spend: spend, recency: end - last
      });
    });
    return rows;
  }

  /** Hạng phần trăm, giá trị bằng nhau lấy hạng trung bình (như pandas rank(pct=True)). */
  function pctRank(values) {
    var n = values.length;
    var order = values.map(function (value, index) { return index; })
      .sort(function (a, b) { return values[a] - values[b] || a - b; });
    var ranks = new Array(n);
    for (var i = 0; i < n;) {
      var j = i;
      while (j + 1 < n && values[order[j + 1]] === values[order[i]]) j += 1;
      var average = (i + j + 2) / 2;
      for (var k = i; k <= j; k++) ranks[order[k]] = average / n;
      i = j + 1;
    }
    return ranks;
  }

  /** Thứ hạng từ cao xuống thấp, bằng điểm thì ai đứng trước trong danh sách xếp trước (pandas method='first'). */
  function descendingRanks(values) {
    var order = values.map(function (value, index) { return index; })
      .sort(function (a, b) { return values[b] - values[a] || a - b; });
    var ranks = new Array(values.length);
    order.forEach(function (index, position) { ranks[index] = position + 1; });
    return ranks;
  }

  /** Điểm (0–3) và nhóm 1–10 cho từng dòng của `summarise`. */
  function scoreRows(rows) {
    var recency = pctRank(rows.map(function (row) { return -row.recency; }));
    var frequency = pctRank(rows.map(function (row) { return row.purchases; }));
    var monetary = pctRank(rows.map(function (row) { return row.spend; }));
    rows.forEach(function (row, i) { row.score = recency[i] + frequency[i] + monetary[i]; });
    var ranks = descendingRanks(rows.map(function (row) { return row.score; }));
    var n = rows.length;
    rows.forEach(function (row, i) {
      row.rank = ranks[i];
      row.decile = Math.min(DECILES, Math.max(1, Math.ceil(ranks[i] / n * DECILES)));
    });
    return rows;
  }

  /** Xếp hạng bằng dữ liệu trước `split` và gắn kết quả thực tế trong [split, end). */
  function scoredWithOutcome(data, split, end) {
    var rows = scoreRows(summarise(data, split));
    var known = Object.create(null);
    rows.forEach(function (row) {
      known[row.id] = true;
      var days = row.customer.days;
      var count = 0;
      var value = 0;
      for (var i = row.purchases; i < days.length && days[i] < end; i++) {
        count += 1;
        value += row.customer.values[i];
      }
      row.nextPurchases = count;
      row.nextValue = value;
    });
    var newValue = 0;
    data.customers.forEach(function (customer) {
      if (known[customer.id]) return;
      for (var i = 0; i < customer.days.length; i++) {
        if (customer.days[i] >= split && customer.days[i] < end) newValue += customer.values[i];
      }
    });
    var total = rows.reduce(function (acc, row) { return acc + row.nextValue; }, 0);
    return { rows: rows, newValue: newValue, total: total, split: split, end: end };
  }

  /** Kết quả theo nhóm: số khách, số khách mua lại, doanh thu, tỷ lệ mua lại, doanh thu mỗi khách, tỷ trọng. */
  function decileOutcomes(rows) {
    var table = [];
    for (var d = 1; d <= DECILES; d++) table.push({ decile: d, customers: 0, buyers: 0, revenue: 0 });
    rows.forEach(function (row) {
      var entry = table[row.decile - 1];
      entry.customers += 1;
      if (row.nextPurchases > 0) entry.buyers += 1;
      entry.revenue += row.nextValue;
    });
    var total = table.reduce(function (acc, entry) { return acc + entry.revenue; }, 0);
    table.forEach(function (entry) {
      entry.buyerRate = entry.customers ? entry.buyers / entry.customers : 0;
      entry.revenuePerCustomer = entry.customers ? entry.revenue / entry.customers : 0;
      entry.revenueShare = total ? entry.revenue / total : 0;
    });
    return table;
  }

  /** Phần doanh thu thực tế nằm trong `share` khách có điểm cao nhất. */
  function capture(scores, actual, share) {
    var ranks = descendingRanks(scores);
    var limit = share * scores.length;
    var top = 0;
    var total = 0;
    actual.forEach(function (value, i) {
      total += value;
      if (ranks[i] <= limit) top += value;
    });
    return total ? top / total : 0;
  }

  var SHARES = [0.1, 0.2, 0.3];

  function verification(scored) {
    var actual = scored.rows.map(function (row) { return row.nextValue; });
    var scores = scored.rows.map(function (row) { return row.score; });
    var recency = scored.rows.map(function (row) { return -row.recency; });
    return {
      split: scored.split,
      end: scored.end,
      customers: scored.rows.length,
      revenue: scored.total,
      newValue: scored.newValue,
      existingShare: scored.total + scored.newValue ? scored.total / (scored.total + scored.newValue) : 0,
      shares: SHARES,
      ranking: SHARES.map(function (share) { return capture(scores, actual, share); }),
      recency: SHARES.map(function (share) { return capture(recency, actual, share); }),
      outcomes: decileOutcomes(scored.rows)
    };
  }

  function actionOf(decile) {
    for (var i = 0; i < ACTIONS.length; i++) if (decile <= ACTIONS[i][0]) return ACTIONS[i][1];
    return 'low_cost';
  }

  function median(values) {
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var n = sorted.length;
    if (!n) return null;
    return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  }

  /**
   * Toàn bộ kết quả cho trang công cụ.
   *
   *   - `verify`: kiểm chứng trên 12 tháng cuối (null nếu tệp chưa đủ 2 năm).
   *   - `ruleCheck`: thử quy tắc "dự kiến = kết quả nhóm năm trước" trên 12 tháng cuối (cần 3 năm).
   *   - `list`: mọi khách, xếp từ điểm cao xuống thấp, kèm nhóm, khả năng mua lại và việc nên làm.
   *   - `plan`: tổng hợp theo nhóm cho 12 tháng tới.
   */
  function analyse(data) {
    var end = data.last + 1;
    var split = core.shiftYears(end, 1);
    var verify = null;
    var ruleCheck = null;
    if (data.verifiable) {
      var scored = scoredWithOutcome(data, split, end);
      if (scored.rows.length >= MIN_CUSTOMERS && scored.total > 0) verify = verification(scored);
      var earlier = core.shiftYears(end, 2);
      if (verify && data.first <= core.shiftYears(end, 3)) {
        var before = scoredWithOutcome(data, earlier, split);
        if (before.rows.length >= MIN_CUSTOMERS && before.total > 0) {
          var rates = decileOutcomes(before.rows);
          ruleCheck = {
            split: earlier,
            rows: verify.outcomes.map(function (entry, i) {
              return {
                decile: entry.decile,
                customers: entry.customers,
                buyers: entry.buyers,
                revenue: entry.revenue,
                predictedBuyers: rates[i].buyerRate * entry.customers,
                predictedRevenue: rates[i].revenuePerCustomer * entry.customers
              };
            })
          };
          var sumOf = function (key) { return ruleCheck.rows.reduce(function (acc, row) { return acc + row[key]; }, 0); };
          ruleCheck.revenueError = sumOf('predictedRevenue') / sumOf('revenue') - 1;
          ruleCheck.buyerError = sumOf('buyers') ? sumOf('predictedBuyers') / sumOf('buyers') - 1 : null;
        }
      }
    }

    var rows = scoreRows(summarise(data, end));
    var rateOf = verify ? verify.outcomes : null;
    rows.forEach(function (row) {
      row.action = actionOf(row.decile);
      row.buyProbability = rateOf ? rateOf[row.decile - 1].buyerRate : null;
      row.expectedRevenue = rateOf ? rateOf[row.decile - 1].revenuePerCustomer : null;
    });
    var list = rows.slice().sort(function (a, b) { return a.rank - b.rank; });

    var plan = [];
    for (var d = 1; d <= DECILES; d++) {
      var members = list.filter(function (row) { return row.decile === d; });
      if (!members.length) continue;
      plan.push({
        decile: d,
        customers: members.length,
        buyProbability: rateOf ? rateOf[d - 1].buyerRate : null,
        expectedBuyers: rateOf ? rateOf[d - 1].buyerRate * members.length : null,
        expectedRevenue: rateOf ? rateOf[d - 1].revenuePerCustomer * members.length : null,
        spendSoFar: members.reduce(function (acc, row) { return acc + row.spend; }, 0),
        medianRecency: median(members.map(function (row) { return row.recency; })),
        action: actionOf(d)
      });
    }
    var expected = plan.reduce(function (acc, row) { return acc + (row.expectedRevenue || 0); }, 0);
    plan.forEach(function (row) { row.revenueShare = rateOf && expected ? row.expectedRevenue / expected : null; });

    return { end: end, split: split, verify: verify, ruleCheck: ruleCheck, list: list, plan: plan, expected: rateOf ? expected : null };
  }

  /* ------------------------------------------------------------------ */
  /* Dữ liệu mẫu (tự sinh, cố định theo hạt giống)                       */
  /* ------------------------------------------------------------------ */

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Tệp đơn hàng mẫu 2020–2022 của 2.000 khách giả lập: mỗi khách có nhịp mua, mức chi và khả năng ngừng mua
   * riêng (sinh ngẫu nhiên, cố định theo hạt giống), khoảng 4% đơn bị huỷ. Không phải dữ liệu thật.
   */
  var CUSTOMERS = 4000;

  function sampleCsv(seed) {
    var rand = mulberry32(seed === undefined ? 20230101 : seed);
    var normal = function () {
      var u = 1 - rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
    };
    // Cửa hàng mở từ 2016, tệp chỉ xuất đơn 2020–2022 như một bản trích xuất thông thường.
    var opened = core.dayNumber(2016, 1, 1);
    var start = core.dayNumber(2020, 1, 1);
    var stop = core.dayNumber(2022, 12, 31);
    var orders = [];
    var serial = 0;
    for (var i = 1; i <= CUSTOMERS; i++) {
      var id = 'KH' + String(i).padStart(5, '0');
      var day = opened + Math.floor(rand() * (stop - opened));
      var rate = Math.exp(-4.3 + 0.9 * normal());
      var quit = 0.08 + 0.45 * rand() * rand();
      var scale = 420000 * Math.exp(0.5 * normal());
      while (day <= stop) {
        serial += 1;
        if (day >= start) orders.push([
          'DH' + String(serial).padStart(6, '0'), id, day,
          rand() < 0.04 ? 'Đã huỷ' : 'Hoàn tất',
          Math.max(1, Math.round(scale * Math.exp(0.35 * normal()) / 1000)) * 1000
        ]);
        if (rand() < quit) break;
        day += Math.max(1, Math.ceil(-Math.log(1 - rand()) / rate));
      }
    }
    orders.sort(function (a, b) { return a[2] - b[2] || (a[0] < b[0] ? -1 : 1); });
    return ['Mã đơn,Mã khách,Ngày mua,Trạng thái,Thành tiền'].concat(orders.map(function (row) {
      return [row[0], row[1], core.isoDate(row[2]), row[3], row[4]].join(',');
    })).join('\r\n');
  }

  return {
    DECILES: DECILES,
    MIN_CUSTOMERS: MIN_CUSTOMERS,
    guessColumns: guessColumns,
    readOrders: readOrders,
    summarise: summarise,
    pctRank: pctRank,
    scoreRows: scoreRows,
    scoredWithOutcome: scoredWithOutcome,
    decileOutcomes: decileOutcomes,
    capture: capture,
    analyse: analyse,
    sampleCsv: sampleCsv
  };
});
