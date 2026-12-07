/**
 * Lõi tính toán cho hai trang công cụ, không đụng tới giao diện (chạy được cả trong Node để kiểm thử).
 *
 *   - Đọc tệp CSV: tự nhận dấu phân cách, ô có ngoặc kép, cột ngày / doanh thu / giá vốn, kiểu số
 *     Việt Nam (1.234.567,5) lẫn quốc tế (1,234,567.5), ngày 2022-12-31 hoặc 31/12/2022.
 *   - Kiểm tra dữ liệu: dòng lỗi, ngày trống, dòng cùng ngày được cộng dồn, độ dài lịch sử tối thiểu.
 *   - Dự báo rút gọn = trung bình đều của hai cách: (1) mô hình lịch — hồi quy Ridge trên 34 đặc trưng
 *     lịch (mùa vụ năm dạng Fourier, thứ trong tuần, đầu/cuối tháng, ngày lễ cố định, các giai đoạn quanh
 *     Tết Âm lịch), cùng ý tưởng với src/retail_forecasting/features/calendar.py nhưng nhỏ hơn nhiều;
 *     (2) số cùng ngày năm trước, giữ được các đợt bán mạnh lặp lại đúng ngày mỗi năm. Kết hợp hai dự báo
 *     khác nhau thường chính xác hơn từng cái (Bates & Granger, 1969); trên sales.csv của dự án, cách kết
 *     hợp tốt hơn baseline ở cả năm năm kiểm tra 2018–2022.
 *   - Kiểm định theo thời gian: học trên dữ liệu trước năm cuối, chấm trên năm cuối, so với baseline
 *     "cùng ngày năm trước" giống hệt baseline của dự án (src/retail_forecasting/models/baseline.py).
 *   - Sai số theo tháng của dự báo ensemble (dữ liệu out-of-fold) để dựng kịch bản kế hoạch.
 *
 * Ngày được biểu diễn bằng số ngày kể từ 01/01/1970 (giờ UTC) để cộng trừ không lệch múi giờ.
 */
(function (root, factory) {
  var core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else (root.RF = root.RF || {}).core = core;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var DAY_MS = 86400000;

  /* ------------------------------------------------------------------ */
  /* Ngày                                                                */
  /* ------------------------------------------------------------------ */

  function dayNumber(year, month, day) {
    return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
  }

  function dateParts(n) {
    var date = new Date(n * DAY_MS);
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: date.getUTCDay() };
  }

  function isoDate(n) {
    return new Date(n * DAY_MS).toISOString().slice(0, 10);
  }

  /** Ngày kiểu Việt Nam cho câu chữ hiện lên trang: 31/12/2022. */
  function viDate(n) {
    var iso = isoDate(n);
    return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  }

  function yearMonth(n) {
    return isoDate(n).slice(0, 7);
  }

  function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  /** Cùng ngày dương lịch, lùi `years` năm; 29/2 rơi vào năm không nhuận thì lấy 28/2. */
  function shiftYears(n, years) {
    var p = dateParts(n);
    var year = p.year - years;
    return dayNumber(year, p.month, Math.min(p.day, daysInMonth(year, p.month)));
  }

  /** Ngày cuối của tháng chứa ngày `n`, sau khi cộng thêm `months` tháng. */
  function monthEnd(n, months) {
    var p = dateParts(n);
    var index = p.year * 12 + (p.month - 1) + (months || 0);
    var year = Math.floor(index / 12);
    var month = (index % 12) + 1;
    return dayNumber(year, month, daysInMonth(year, month));
  }

  /* ------------------------------------------------------------------ */
  /* Đọc CSV                                                             */
  /* ------------------------------------------------------------------ */

  function fold(text) {
    return String(text)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  /** Dấu phân cách xuất hiện nhiều nhất ở dòng tiêu đề (ngoài ngoặc kép). */
  function detectDelimiter(line) {
    var counts = { ',': 0, ';': 0, '\t': 0, '|': 0 };
    var quoted = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') quoted = !quoted;
      else if (!quoted && counts[ch] !== undefined) counts[ch] += 1;
    }
    var best = ',';
    Object.keys(counts).forEach(function (key) {
      if (counts[key] > counts[best]) best = key;
    });
    return best;
  }

  /**
   * Tách văn bản CSV thành dòng tiêu đề và các dòng dữ liệu (mảng chuỗi). Hỗ trợ ô trong ngoặc kép
   * (kể cả dấu phân cách, xuống dòng và "" bên trong), xuống dòng kiểu Windows và ký tự BOM đầu tệp.
   */
  function parseCsv(text) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    var newline = text.search(/\r?\n/);
    var delimiter = detectDelimiter(newline < 0 ? text : text.slice(0, newline));
    var delimCode = delimiter.charCodeAt(0);
    var rows = [];
    var row = [];
    var n = text.length;
    var i = 0;

    while (i < n) {
      var value;
      if (text.charCodeAt(i) === 34) {
        value = '';
        i += 1;
        for (;;) {
          var quote = text.indexOf('"', i);
          if (quote < 0) {
            value += text.slice(i);
            i = n;
            break;
          }
          value += text.slice(i, quote);
          if (text.charCodeAt(quote + 1) === 34) {
            value += '"';
            i = quote + 2;
          } else {
            i = quote + 1;
            break;
          }
        }
        // Ký tự lạc sau dấu ngoặc đóng (tệp hỏng nhẹ): giữ lại thay vì bỏ cả dòng.
        var tail = i;
        while (tail < n) {
          var c0 = text.charCodeAt(tail);
          if (c0 === delimCode || c0 === 10 || c0 === 13) break;
          tail += 1;
        }
        value += text.slice(i, tail);
        i = tail;
      } else {
        var end = i;
        while (end < n) {
          var c1 = text.charCodeAt(end);
          if (c1 === delimCode || c1 === 10 || c1 === 13) break;
          end += 1;
        }
        value = text.slice(i, end);
        i = end;
      }
      row.push(value);

      if (i >= n) break;
      var code = text.charCodeAt(i);
      if (code === delimCode) {
        i += 1;
        if (i >= n) row.push('');
        continue;
      }
      // Hết dòng: bỏ qua dòng trống hoàn toàn.
      if (!(row.length === 1 && row[0].trim() === '')) rows.push(row);
      row = [];
      if (code === 13 && text.charCodeAt(i + 1) === 10) i += 1;
      i += 1;
    }
    if (row.length && !(row.length === 1 && row[0].trim() === '')) rows.push(row);

    var header = (rows.shift() || []).map(function (name) { return name.trim(); });
    return { delimiter: delimiter, header: header, rows: rows };
  }

  /* ------------------------------------------------------------------ */
  /* Nhận dạng số và ngày theo từng cột                                  */
  /* ------------------------------------------------------------------ */

  function cleanNumber(raw) {
    return String(raw)
      .replace(/[\s ]/g, '')
      .replace(/(vnđ|vnd|đồng|dong|đ|₫|\$|usd)$/i, '')
      .replace(/^(vnđ|vnd|₫|\$|usd)/i, '');
  }

  /**
   * Đoán dấu thập phân của cả cột từ các giá trị mẫu, rồi trả về hàm đọc số. Giá trị nhập nhằng như
   * "1.500" (mọi dấu chấm, phẩy đều đứng trước đúng ba chữ số) được hiểu là dấu ngăn hàng nghìn,
   * vì doanh thu bằng tiền đồng hầu như luôn là số nguyên lớn.
   */
  function numberReader(samples) {
    var cleaned = samples.map(cleanNumber).filter(function (value) { return value !== ''; });
    var decimal = null;
    var ambiguous = false;
    for (var i = 0; i < cleaned.length && !decimal; i++) {
      var value = cleaned[i];
      if (value.indexOf('.') >= 0 && value.indexOf(',') >= 0) {
        decimal = value.lastIndexOf('.') > value.lastIndexOf(',') ? '.' : ',';
      }
    }
    var has = function (pattern) { return cleaned.some(function (value) { return pattern.test(value); }); };
    if (!decimal) {
      if (has(/\..*\./)) decimal = ',';
      else if (has(/,.*,/)) decimal = '.';
      else if (has(/\.(\d{1,2}|\d{4,})$/)) decimal = '.';
      else if (has(/,(\d{1,2}|\d{4,})$/)) decimal = ',';
      else if (has(/[.,]/)) {
        decimal = '.';
        ambiguous = true;
      } else decimal = '.';
    }
    var thousands = decimal === '.' ? /,/g : /\./g;

    function parse(raw) {
      var text = cleanNumber(raw);
      if (text === '' || text === '-') return null;
      var negative = false;
      if (/^\(.*\)$/.test(text)) {
        negative = true;
        text = text.slice(1, -1);
      }
      if (ambiguous) text = text.replace(/[.,]/g, '');
      else {
        text = text.replace(thousands, '');
        if (decimal === ',') text = text.replace(',', '.');
      }
      if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(text)) return null;
      var number = Number(text);
      if (!isFinite(number)) return null;
      return negative ? -number : number;
    }

    return {
      parse: parse,
      note: ambiguous
        ? 'Số như "1.500" được hiểu là một nghìn năm trăm (dấu chấm hoặc phẩy ngăn hàng nghìn).'
        : null
    };
  }

  var ISO = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[\sT])/;
  var DMY = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:$|[\sT,])/;
  var SERIAL = /^\d{5}(\.\d+)?$/;

  function validDate(year, month, day) {
    return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month) && year >= 1900 && year <= 2200;
  }

  /**
   * Đoán thứ tự ngày/tháng của cả cột (31/12/2022 hay 12/31/2022) từ các giá trị mẫu, rồi trả về hàm đọc
   * ngày thành số ngày. Không phân biệt được thì theo thói quen Việt Nam: ngày trước, tháng sau.
   */
  function dateReader(samples) {
    var order = 'dmy';
    var trimmed = samples.map(function (value) { return String(value).trim(); });
    if (trimmed.some(function (value) {
      var match = value.match(DMY);
      return match && Number(match[2]) > 12 && Number(match[1]) <= 12;
    }) && !trimmed.some(function (value) {
      var match = value.match(DMY);
      return match && Number(match[1]) > 12;
    })) order = 'mdy';

    function parse(raw) {
      var text = String(raw).trim();
      var match = text.match(ISO);
      var year, month, day;
      if (match) {
        year = Number(match[1]);
        month = Number(match[2]);
        day = Number(match[3]);
      } else if ((match = text.match(DMY))) {
        year = Number(match[3]);
        if (year < 100) year += 2000;
        month = Number(order === 'dmy' ? match[2] : match[1]);
        day = Number(order === 'dmy' ? match[1] : match[2]);
      } else if (SERIAL.test(text)) {
        // Số sê-ri ngày của Excel (1 = 01/01/1900, có lỗi năm nhuận 1900 nên mốc là 30/12/1899).
        var serial = Math.floor(Number(text));
        return serial > 20000 && serial < 80000 ? serial - 25569 : null;
      } else {
        return null;
      }
      return validDate(year, month, day) ? dayNumber(year, month, day) : null;
    }

    return { parse: parse, order: order };
  }

  /* ------------------------------------------------------------------ */
  /* Chọn cột                                                            */
  /* ------------------------------------------------------------------ */

  var COLUMN_PATTERNS = {
    date: /^(ds|day|time|ngay|thoi gian)$|date|ngay|thoi gian|thang nam/,
    revenue: /revenue|doanh ?thu|doanh_thu|sales|amount|thanh ?tien|tong ?tien|gia tri|^y$|turnover/,
    cogs: /cogs|gia ?von|gia_von|cost/
  };

  function sampleColumn(rows, index, limit) {
    var values = [];
    for (var r = 0; r < rows.length && values.length < (limit || 200); r++) {
      var value = rows[r][index];
      if (value !== undefined && String(value).trim() !== '') values.push(value);
    }
    return values;
  }

  function shareParsed(values, reader) {
    if (!values.length) return 0;
    var ok = values.filter(function (value) { return reader.parse(value) !== null; }).length;
    return ok / values.length;
  }

  /** Đoán cột ngày, doanh thu, giá vốn: trước hết theo tên cột, sau đó theo nội dung. -1 = không có. */
  function guessColumns(table) {
    var names = table.header.map(fold);
    var pick = function (pattern, taken) {
      for (var i = 0; i < names.length; i++) {
        if (taken.indexOf(i) < 0 && pattern.test(names[i])) return i;
      }
      return -1;
    };
    var date = pick(COLUMN_PATTERNS.date, []);
    var cogs = pick(COLUMN_PATTERNS.cogs, [date]);
    var revenue = pick(COLUMN_PATTERNS.revenue, [date, cogs]);

    if (date < 0) {
      for (var d = 0; d < names.length && date < 0; d++) {
        var dates = sampleColumn(table.rows, d, 50);
        if (shareParsed(dates, dateReader(dates)) >= 0.8) date = d;
      }
    }
    if (revenue < 0) {
      for (var v = 0; v < names.length && revenue < 0; v++) {
        if (v === date || v === cogs) continue;
        var numbers = sampleColumn(table.rows, v, 50);
        if (shareParsed(numbers, numberReader(numbers)) >= 0.8) revenue = v;
      }
    }
    return { date: date, revenue: revenue, cogs: cogs };
  }

  /* ------------------------------------------------------------------ */
  /* Từ bảng thô đến chuỗi doanh thu theo ngày, kèm báo cáo kiểm tra     */
  /* ------------------------------------------------------------------ */

  var MIN_DAYS = 730;
  var MAX_SAMPLE_LINES = 5;

  /**
   * Gom bảng thành chuỗi theo ngày theo cách chọn cột `mapping` ({date, revenue, cogs}; -1 = không dùng).
   * Dòng cùng ngày được cộng dồn, nên tệp xuất theo đơn hàng cũng dùng được.
   *
   * Trả về { ok, errors[], warnings[], notes[], days[], revenue[], cogs[]|null, first, last, rows, used }.
   * `errors` chặn việc dự báo; `warnings` cần người dùng biết nhưng vẫn chạy được; `notes` là thông tin.
   */
  function readSeries(table, mapping) {
    var result = {
      ok: false, errors: [], warnings: [], notes: [],
      days: [], revenue: [], cogs: null, first: null, last: null,
      rows: table.rows.length, used: 0
    };
    if (!table.rows.length) {
      result.errors.push('Tệp không có dòng dữ liệu nào bên dưới dòng tiêu đề.');
      return result;
    }
    if (mapping.date < 0) result.errors.push('Chưa chọn cột ngày.');
    if (mapping.revenue < 0) result.errors.push('Chưa chọn cột doanh thu.');
    if (mapping.date >= 0 && mapping.date === mapping.revenue) result.errors.push('Cột ngày và cột doanh thu phải khác nhau.');
    if (result.errors.length) return result;

    var useCogs = mapping.cogs >= 0 && mapping.cogs !== mapping.date && mapping.cogs !== mapping.revenue;
    var readDate = dateReader(sampleColumn(table.rows, mapping.date));
    var revenueSamples = sampleColumn(table.rows, mapping.revenue);
    var readRevenue = numberReader(revenueSamples);
    var readCogs = useCogs ? numberReader(sampleColumn(table.rows, mapping.cogs)) : null;

    var totals = {};
    var badDate = [];
    var badValue = [];
    var badDateCount = 0;
    var badValueCount = 0;
    var firstBadDate = null;
    var firstBadValue = null;

    table.rows.forEach(function (row, index) {
      var line = index + 2; // dòng 1 là tiêu đề
      var day = readDate.parse(row[mapping.date] === undefined ? '' : row[mapping.date]);
      if (day === null) {
        badDateCount += 1;
        if (badDate.length < MAX_SAMPLE_LINES) badDate.push(line);
        if (firstBadDate === null) firstBadDate = row[mapping.date];
        return;
      }
      var revenue = readRevenue.parse(row[mapping.revenue] === undefined ? '' : row[mapping.revenue]);
      var cogs = useCogs ? readCogs.parse(row[mapping.cogs] === undefined ? '' : row[mapping.cogs]) : 0;
      if (revenue === null || cogs === null) {
        badValueCount += 1;
        if (badValue.length < MAX_SAMPLE_LINES) badValue.push(line);
        if (firstBadValue === null) firstBadValue = revenue === null ? row[mapping.revenue] : row[mapping.cogs];
        return;
      }
      var entry = totals[day] || (totals[day] = { revenue: 0, cogs: 0, count: 0 });
      entry.revenue += revenue;
      entry.cogs += cogs;
      entry.count += 1;
      result.used += 1;
    });

    var days = Object.keys(totals).map(Number).sort(function (a, b) { return a - b; });
    var lines = function (list, count) {
      return 'dòng ' + list.join(', ') + (count > list.length ? '…' : '');
    };

    if (!days.length) {
      result.errors.push(
        'Không đọc được ngày nào ở cột "' + table.header[mapping.date] + '"' +
        (firstBadDate !== null ? ' (ví dụ giá trị "' + String(firstBadDate).slice(0, 30) + '")' : '') +
        '. Ngày cần có dạng 2022-12-31 hoặc 31/12/2022.'
      );
      return result;
    }

    if (badDateCount) {
      result.warnings.push(badDateCount + ' dòng có ngày không đọc được nên bị bỏ qua (' + lines(badDate, badDateCount) + ').');
    }
    if (badValueCount) {
      result.warnings.push(
        badValueCount + ' dòng có số tiền không đọc được nên bị bỏ qua (' + lines(badValue, badValueCount) + ')' +
        (firstBadValue !== null ? ', ví dụ "' + String(firstBadValue).slice(0, 30) + '"' : '') + '.'
      );
    }
    if (readRevenue.note) result.notes.push(readRevenue.note);

    var merged = result.used - days.length;
    if (merged > 0) {
      result.notes.push('Đã cộng dồn ' + result.used.toLocaleString('vi-VN') + ' dòng thành ' +
        days.length.toLocaleString('vi-VN') + ' ngày (nhiều dòng cùng một ngày, ví dụ tệp xuất theo đơn hàng).');
    }

    result.days = days;
    result.revenue = days.map(function (day) { return totals[day].revenue; });
    result.cogs = useCogs ? days.map(function (day) { return totals[day].cogs; }) : null;
    result.first = days[0];
    result.last = days[days.length - 1];

    var span = result.last - result.first + 1;
    var missing = span - days.length;
    if (missing > 0) {
      var example = null;
      for (var k = 1; k < days.length && example === null; k++) {
        if (days[k] - days[k - 1] > 1) example = days[k - 1] + 1;
      }
      result.warnings.push(
        missing.toLocaleString('vi-VN') + ' ngày trong khoảng không có dòng nào (ví dụ ' + viDate(example) + '). ' +
        'Mô hình bỏ qua các ngày này; nếu đó là ngày nghỉ bán, hãy thêm dòng doanh thu 0.'
      );
    }
    var negative = result.revenue.filter(function (value) { return value < 0; }).length;
    if (negative) {
      result.warnings.push(negative + ' ngày có tổng doanh thu âm (trả hàng nhiều hơn bán). Kiểm tra lại nếu không đúng.');
    }

    if (span < MIN_DAYS) {
      result.errors.push(
        'Tệp mới có ' + span.toLocaleString('vi-VN') + ' ngày (' + viDate(result.first) + ' – ' + viDate(result.last) +
        '). Cần ít nhất ' + MIN_DAYS + ' ngày (2 năm): một năm để học nhịp bán theo mùa, một năm để thử dự báo lại.'
      );
    } else {
      var testStart = result.last - 364;
      var testDays = days.filter(function (day) { return day >= testStart; }).length;
      if (testDays < 180) {
        result.errors.push('Năm gần nhất chỉ có ' + testDays + ' ngày có số liệu, chưa đủ để thử dự báo lại (cần ít nhất 180 ngày).');
      }
    }
    var p = dateParts(result.first);
    var q = dateParts(result.last);
    if (p.year < TET_FIRST_YEAR || q.year > TET_LAST_YEAR - 1) {
      result.notes.push('Lịch Tết trong công cụ có từ ' + TET_FIRST_YEAR + ' đến ' + TET_LAST_YEAR + '; ngoài khoảng này mô hình không biết ngày Tết.');
    }

    result.ok = result.errors.length === 0;
    return result;
  }

  /* ------------------------------------------------------------------ */
  /* Đặc trưng lịch                                                      */
  /* ------------------------------------------------------------------ */

  // Mồng 1 Tết Âm lịch. 2012–2024 trùng với TET_DATES trong src/retail_forecasting/config.py.
  var TET = {
    2010: '2010-02-14', 2011: '2011-02-03', 2012: '2012-01-23', 2013: '2013-02-10', 2014: '2014-01-31',
    2015: '2015-02-19', 2016: '2016-02-08', 2017: '2017-01-28', 2018: '2018-02-16', 2019: '2019-02-05',
    2020: '2020-01-25', 2021: '2021-02-12', 2022: '2022-02-01', 2023: '2023-01-22', 2024: '2024-02-10',
    2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13',
    2030: '2030-02-03', 2031: '2031-01-23', 2032: '2032-02-11', 2033: '2033-01-31', 2034: '2034-02-19',
    2035: '2035-02-08'
  };
  var TET_FIRST_YEAR = 2010;
  var TET_LAST_YEAR = 2035;
  var TET_DAYS = Object.keys(TET).map(function (year) {
    var parts = TET[year].split('-').map(Number);
    return dayNumber(parts[0], parts[1], parts[2]);
  });
  // Các giai đoạn quanh Tết (số ngày so với mồng 1): sắm Tết sớm, sát Tết, nghỉ Tết, sau Tết.
  var TET_WINDOWS = [[-21, -8], [-7, -1], [0, 4], [5, 10]];
  // Ngày lễ và ngày mua sắm cố định, trùng với FIXED_HOLIDAYS của dự án.
  var HOLIDAYS = [[1, 1], [3, 8], [4, 30], [5, 1], [9, 2], [10, 20], [11, 11], [12, 12], [12, 24], [12, 25]];
  var FOURIER = 6;

  var FEATURE_NAMES = (function () {
    var names = [];
    for (var k = 1; k <= FOURIER; k++) names.push('Mùa vụ năm sin ' + k, 'Mùa vụ năm cos ' + k);
    ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'].forEach(function (day) { names.push(day); });
    names.push('Ba ngày đầu tháng', 'Ba ngày cuối tháng');
    HOLIDAYS.forEach(function (h) { names.push('Ngày ' + h[1] + '/' + h[0]); });
    names.push('Tết: 21–8 ngày trước', 'Tết: 7–1 ngày trước', 'Tết: mồng 1–5', 'Tết: 5–10 ngày sau');
    return names;
  })();

  function nearestTet(day) {
    var best = Infinity;
    for (var i = 0; i < TET_DAYS.length; i++) {
      var diff = day - TET_DAYS[i];
      if (Math.abs(diff) < Math.abs(best)) best = diff;
    }
    return best;
  }

  /** Vector 34 đặc trưng lịch của một ngày (thứ tự như FEATURE_NAMES). */
  function features(day) {
    var p = dateParts(day);
    var row = [];
    var start = dayNumber(p.year, 1, 1);
    var dayOfYear = day - start + 1;
    for (var k = 1; k <= FOURIER; k++) {
      var angle = (2 * Math.PI * k * dayOfYear) / 365.25;
      row.push(Math.sin(angle), Math.cos(angle));
    }
    // Thứ hai … thứ bảy (chủ nhật là mức gốc). getUTCDay: 0 = chủ nhật.
    for (var w = 1; w <= 6; w++) row.push(p.weekday === w ? 1 : 0);
    var length = daysInMonth(p.year, p.month);
    row.push(p.day <= 3 ? 1 : 0, p.day > length - 3 ? 1 : 0);
    HOLIDAYS.forEach(function (h) { row.push(p.month === h[0] && p.day === h[1] ? 1 : 0); });
    var tet = nearestTet(day);
    TET_WINDOWS.forEach(function (window) { row.push(tet >= window[0] && tet <= window[1] ? 1 : 0); });
    return row;
  }

  /* ------------------------------------------------------------------ */
  /* Hồi quy Ridge (chuẩn hoá đặc trưng, giải hệ phương trình chuẩn)     */
  /* ------------------------------------------------------------------ */

  /** Giải A x = b với A đối xứng xác định dương bằng phân rã Cholesky. */
  function solveSpd(A, b) {
    var n = b.length;
    var L = [];
    for (var i = 0; i < n; i++) {
      L.push(new Array(n).fill(0));
      for (var j = 0; j <= i; j++) {
        var s = A[i][j];
        for (var k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        if (i === j) L[i][i] = Math.sqrt(Math.max(s, 1e-12));
        else L[i][j] = s / L[j][j];
      }
    }
    var y = new Array(n);
    for (var r = 0; r < n; r++) {
      var t = b[r];
      for (var c = 0; c < r; c++) t -= L[r][c] * y[c];
      y[r] = t / L[r][r];
    }
    var x = new Array(n);
    for (var r2 = n - 1; r2 >= 0; r2--) {
      var u = y[r2];
      for (var c2 = r2 + 1; c2 < n; c2++) u -= L[c2][r2] * x[c2];
      x[r2] = u / L[r2][r2];
    }
    return x;
  }

  function fitRidge(X, y, lambda) {
    var n = X.length;
    var p = X[0].length;
    var mean = new Array(p).fill(0);
    var scale = new Array(p).fill(0);
    var yMean = 0;
    var i, j, k;
    for (i = 0; i < n; i++) {
      yMean += y[i];
      for (j = 0; j < p; j++) mean[j] += X[i][j];
    }
    yMean /= n;
    for (j = 0; j < p; j++) mean[j] /= n;
    for (i = 0; i < n; i++) {
      for (j = 0; j < p; j++) scale[j] += (X[i][j] - mean[j]) * (X[i][j] - mean[j]);
    }
    for (j = 0; j < p; j++) {
      scale[j] = Math.sqrt(scale[j] / n);
      if (scale[j] < 1e-12) scale[j] = 1;
    }
    var A = [];
    var b = new Array(p).fill(0);
    for (j = 0; j < p; j++) A.push(new Array(p).fill(0));
    for (i = 0; i < n; i++) {
      var z = new Array(p);
      for (j = 0; j < p; j++) z[j] = (X[i][j] - mean[j]) / scale[j];
      var target = y[i] - yMean;
      for (j = 0; j < p; j++) {
        b[j] += z[j] * target;
        for (k = 0; k <= j; k++) A[j][k] += z[j] * z[k];
      }
    }
    for (j = 0; j < p; j++) {
      for (k = 0; k < j; k++) A[k][j] = A[j][k];
      A[j][j] += lambda;
    }
    var beta = solveSpd(A, b);
    return function predict(row) {
      var value = yMean;
      for (var c = 0; c < p; c++) value += ((row[c] - mean[c]) / scale[c]) * beta[c];
      return value;
    };
  }

  /* ------------------------------------------------------------------ */
  /* Mô hình lịch rút gọn                                                */
  /* ------------------------------------------------------------------ */

  var LAMBDA = 1;
  // Tỷ trọng của số "cùng ngày năm trước" trong dự báo kết hợp; phần còn lại là mô hình lịch.
  var NAIVE_WEIGHT = 0.5;

  /**
   * Mô hình lịch: hồi quy Ridge trên 34 đặc trưng lịch cộng một biến mức cho mỗi khối 365 ngày, đếm
   * lùi từ ngày cuối. Mô hình học *hình dạng* mùa vụ từ mọi năm, còn *mức* doanh thu khi dự báo lấy
   * theo khối 365 ngày gần nhất — vững hơn một đường xu hướng kéo dài, vì doanh thu bán lẻ hay đổi mặt
   * bằng giữa các năm. Chuỗi luôn dương thì học trên log (mùa vụ dạng nhân) rồi hiệu chỉnh mức bằng
   * hệ số smearing của Duan tính trên 365 ngày cuối; có ngày bằng 0 hoặc âm thì học trực tiếp trên giá trị.
   */
  function fitCalendarModel(days, values) {
    var last = days[days.length - 1];
    var blocks = Math.floor((last - days[0]) / 365) + 1;
    var design = function (day, forecast) {
      var row = features(day);
      var block = forecast ? 0 : Math.floor((last - day) / 365);
      for (var b = 1; b < blocks; b++) row.push(block === b ? 1 : 0);
      return row;
    };
    var X = days.map(function (day) { return design(day, false); });
    var positive = values.every(function (value) { return value > 0; });
    var target = positive ? values.map(Math.log) : values.slice();
    var predictRaw = fitRidge(X, target, LAMBDA);
    var smear = 1;
    if (positive) {
      var total = 0;
      var count = 0;
      for (var i = 0; i < X.length; i++) {
        if (last - days[i] >= 365) continue;
        total += Math.exp(target[i] - predictRaw(X[i]));
        count += 1;
      }
      smear = total / count;
    }
    return {
      multiplicative: positive,
      predict: function (day) {
        var raw = predictRaw(design(day, true));
        return positive ? Math.exp(raw) * smear : raw;
      }
    };
  }

  /** Dự báo kết hợp đều mô hình lịch và số cùng ngày năm trước (thiếu số năm trước thì dùng mô hình lịch). */
  function blend(calendar, naive) {
    return naive === null ? calendar : NAIVE_WEIGHT * naive + (1 - NAIVE_WEIGHT) * calendar;
  }

  /** Phân vị kiểu nội suy tuyến tính (giống mặc định của numpy). */
  function quantile(values, p) {
    var sorted = values.filter(function (value) { return isFinite(value); }).sort(function (a, b) { return a - b; });
    if (!sorted.length) return NaN;
    var h = (sorted.length - 1) * p;
    var lo = Math.floor(h);
    var hi = Math.min(lo + 1, sorted.length - 1);
    return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
  }

  /**
   * Baseline "cùng ngày năm trước": giá trị của cùng ngày dương lịch ở năm gần nhất có trong lịch sử
   * (lùi thêm năm nếu cần), như src/retail_forecasting/models/baseline.py. Thiếu số liệu → null.
   */
  function seasonalNaive(lookup, lastKnown, day) {
    var years = 1;
    var ref = shiftYears(day, years);
    while (ref > lastKnown) {
      years += 1;
      ref = shiftYears(day, years);
    }
    var value = lookup[ref];
    return value === undefined ? null : value;
  }

  /** Cộng dồn chuỗi ngày thành tháng: [{ month, value, days }]; bỏ qua giá trị không phải số. */
  function monthlyTotals(days, values) {
    var order = [];
    var totals = {};
    days.forEach(function (day, index) {
      var value = values[index];
      if (value === null || !isFinite(value)) return;
      var key = yearMonth(day);
      if (!totals[key]) {
        totals[key] = { month: key, value: 0, days: 0 };
        order.push(key);
      }
      totals[key].value += value;
      totals[key].days += 1;
    });
    return order.map(function (key) { return totals[key]; });
  }

  function lookupOf(days, values) {
    var lookup = {};
    days.forEach(function (day, index) { lookup[day] = values[index]; });
    return lookup;
  }

  function sumOf(values) {
    return values.reduce(function (total, value) { return total + value; }, 0);
  }

  /**
   * Kiểm định trên năm cuối: học trên mọi ngày trước 365 ngày cuối rồi dự báo 365 ngày cuối như thể
   * chưa thấy chúng. Chấm ba cách trên cùng tập ngày (ngày có cả thực tế lẫn số năm trước): baseline cùng
   * ngày năm trước, mô hình lịch riêng, và dự báo kết hợp (cách dùng để dự báo thật). Trả thêm mức sai
   * số mà 8/10 ngày (tháng) kiểm tra không vượt quá, để dựng khoảng dự báo 80% đối xứng quanh dự báo.
   */
  function backtest(series, values) {
    var testStart = series.last - 364;
    var trainDays = [];
    var trainValues = [];
    series.days.forEach(function (day, index) {
      if (day >= testStart) return;
      trainDays.push(day);
      trainValues.push(values[index]);
    });
    var lookup = lookupOf(trainDays, trainValues);
    var model = fitCalendarModel(trainDays, trainValues);
    var lastTrain = trainDays[trainDays.length - 1];

    var testDays = [];
    var actual = [];
    var predicted = [];
    var calendar = [];
    var naive = [];
    series.days.forEach(function (day, index) {
      if (day < testStart) return;
      var fromCalendar = model.predict(day);
      var fromNaive = seasonalNaive(lookup, lastTrain, day);
      testDays.push(day);
      actual.push(values[index]);
      calendar.push(fromCalendar);
      naive.push(fromNaive);
      predicted.push(blend(fromCalendar, fromNaive));
    });

    var error = { blend: 0, calendar: 0, naive: 0 };
    var scored = 0;
    var ratios = [];
    var residuals = [];
    for (var i = 0; i < testDays.length; i++) {
      if (predicted[i] > 0) ratios.push(actual[i] / predicted[i] - 1);
      residuals.push(actual[i] - predicted[i]);
      if (naive[i] === null) continue;
      error.blend += Math.abs(actual[i] - predicted[i]);
      error.calendar += Math.abs(actual[i] - calendar[i]);
      error.naive += Math.abs(actual[i] - naive[i]);
      scored += 1;
    }
    var mae = scored ? error.blend / scored : NaN;
    var maeCalendar = scored ? error.calendar / scored : NaN;
    var maeNaive = scored ? error.naive / scored : NaN;
    var skillOf = function (value) { return isFinite(value) && maeNaive > 0 ? (1 - value / maeNaive) * 100 : NaN; };

    // Theo tháng: tháng đủ ngày mới dùng để đo sai số (tháng bị cắt dở ở đầu kỳ kiểm tra thì bỏ).
    var actualMonths = monthlyTotals(testDays, actual);
    var predictedMonths = monthlyTotals(testDays, predicted);
    var naiveMonths = monthlyTotals(testDays, naive);
    var months = actualMonths.map(function (row, index) {
      var parts = row.month.split('-').map(Number);
      var naiveRow = naiveMonths.filter(function (candidate) { return candidate.month === row.month; })[0];
      return {
        month: row.month,
        actual: row.value,
        predicted: predictedMonths[index].value,
        naive: naiveRow && naiveRow.days === row.days ? naiveRow.value : null,
        days: row.days,
        full: row.days === daysInMonth(parts[0], parts[1])
      };
    });
    var fullMonths = months.filter(function (row) { return row.full && row.predicted > 0; });
    var monthRatios = fullMonths.map(function (row) { return row.actual / row.predicted - 1; });
    var monthNaive = fullMonths.filter(function (row) { return row.naive !== null; });

    var multiplicative = model.multiplicative && ratios.length === testDays.length;
    var magnitude = function (values) { return values.map(Math.abs); };
    return {
      start: testDays[0],
      end: testDays[testDays.length - 1],
      days: scored,
      trainStart: trainDays[0],
      trainEnd: lastTrain,
      mae: mae,
      maeCalendar: maeCalendar,
      maeNaive: maeNaive,
      skill: skillOf(mae),
      skillCalendar: skillOf(maeCalendar),
      meanActual: sumOf(actual) / actual.length,
      totalBias: sumOf(predicted) / sumOf(actual) - 1,
      monthMape: monthRatios.length
        ? sumOf(monthRatios.map(function (value) { return Math.abs(value / (1 + value)); })) / monthRatios.length
        : NaN,
      monthMapeNaive: monthNaive.length
        ? sumOf(monthNaive.map(function (row) { return Math.abs(row.naive / row.actual - 1); })) / monthNaive.length
        : NaN,
      months: months,
      multiplicative: multiplicative,
      // Độ rộng khoảng 80%: 8/10 ngày (tháng) kiểm tra có sai số không vượt quá mức này. Khoảng đối xứng
      // quanh số dự báo; theo tỷ lệ khi chuỗi luôn dương, theo số tiền khi không.
      dailySpread: quantile(magnitude(multiplicative ? ratios : residuals), 0.8),
      monthlySpread: monthRatios.length >= 6 ? quantile(magnitude(monthRatios), 0.8) : null,
      monthCount: monthRatios.length
    };
  }

  /** Cận dưới / cận trên của khoảng 80% quanh `value` với độ rộng `spread` từ backtest. */
  function bounds(value, spread, multiplicative) {
    if (spread === null || !isFinite(spread)) return [null, null];
    if (multiplicative) return [Math.max(0, value * (1 - spread)), value * (1 + spread)];
    return [value - spread, value + spread];
  }

  /**
   * Dự báo một chỉ tiêu: kiểm định trên năm cuối, học lại trên toàn bộ dữ liệu, dự báo từ ngày sau ngày
   * cuối tới hết `months` tháng trọn vẹn (cộng phần còn lại của tháng đang dở, nếu có).
   * Khoảng 80% theo ngày và theo tháng có độ rộng bằng mức sai số mà 8/10 ngày (tháng) của năm kiểm tra
   * không vượt quá.
   */
  function forecastSeries(series, values, months) {
    var check = backtest(series, values);
    var model = fitCalendarModel(series.days, values);
    var lookup = lookupOf(series.days, values);
    var start = series.last + 1;
    var startParts = dateParts(start);
    var end = monthEnd(start, startParts.day === 1 ? months - 1 : months);
    var days = [];
    var point = [];
    var lower = [];
    var upper = [];
    for (var day = start; day <= end; day++) {
      var value = blend(model.predict(day), seasonalNaive(lookup, series.last, day));
      var range = bounds(value, check.dailySpread, check.multiplicative);
      days.push(day);
      point.push(value);
      lower.push(range[0]);
      upper.push(range[1]);
    }
    var monthly = monthlyTotals(days, point).map(function (row) {
      var parts = row.month.split('-').map(Number);
      var range = bounds(row.value, check.monthlySpread, true);
      return {
        month: row.month,
        value: row.value,
        lower: range[0],
        upper: range[1],
        days: row.days,
        full: row.days === daysInMonth(parts[0], parts[1])
      };
    });
    return { check: check, days: days, value: point, lower: lower, upper: upper, monthly: monthly, start: start, end: end };
  }

  /* ------------------------------------------------------------------ */
  /* Sai số theo tháng của ensemble, dùng cho kịch bản kế hoạch          */
  /* ------------------------------------------------------------------ */

  /**
   * Từ dự báo out-of-fold theo ngày của dashboard (`forecast.oof`), cộng dồn theo tháng ở các fold
   * `folds` rồi tính tỷ lệ thực tế / dự báo − 1 cho từng tháng. Trả về { months, p10, p50, p90, mape }.
   */
  function monthlyErrors(oof, folds, target) {
    var errors = [];
    folds.forEach(function (fold) {
      var data = oof[fold];
      if (!data) return;
      var actual = {};
      var predicted = {};
      data.date.forEach(function (date, index) {
        var key = date.slice(0, 7);
        actual[key] = (actual[key] || 0) + data[target].actual[index];
        predicted[key] = (predicted[key] || 0) + data[target].ensemble_calibrated[index];
      });
      Object.keys(actual).sort().forEach(function (key) {
        errors.push({ fold: fold, month: key, ratio: actual[key] / predicted[key] - 1 });
      });
    });
    var ratios = errors.map(function (row) { return row.ratio; });
    return {
      months: errors,
      p10: quantile(ratios, 0.1),
      p50: quantile(ratios, 0.5),
      p90: quantile(ratios, 0.9),
      mape: ratios.reduce(function (total, value) { return total + Math.abs(value); }, 0) / ratios.length,
      below: function (factor) {
        return ratios.filter(function (value) { return 1 + value < factor; }).length;
      }
    };
  }

  /**
   * Dùng hàng tồn đầu kỳ trước khi nhập thêm. `needs` là tiền hàng cần có của từng tháng theo thứ tự thời
   * gian (giá vốn × (1 + dự phòng)), `stock` là giá trị hàng đang có trong kho tính theo giá vốn. Hàng tồn
   * được dùng hết cho các tháng đầu rồi mới tới tháng sau. Trả về { fromStock, purchase, left }: phần lấy
   * từ hàng tồn và phần phải nhập thêm của từng tháng, cùng giá trị hàng tồn còn lại.
   */
  function useStock(needs, stock) {
    var left = Math.max(0, Number(stock) || 0);
    var fromStock = [];
    var purchase = [];
    needs.forEach(function (need) {
      var used = Math.min(left, Math.max(0, need));
      left -= used;
      fromStock.push(used);
      purchase.push(need - used);
    });
    return { fromStock: fromStock, purchase: purchase, left: left };
  }

  return {
    MIN_DAYS: MIN_DAYS,
    NAIVE_WEIGHT: NAIVE_WEIGHT,
    FEATURE_NAMES: FEATURE_NAMES,
    blend: blend,
    dayNumber: dayNumber,
    dateParts: dateParts,
    isoDate: isoDate,
    viDate: viDate,
    yearMonth: yearMonth,
    shiftYears: shiftYears,
    monthEnd: monthEnd,
    fold: fold,
    parseCsv: parseCsv,
    sampleColumn: sampleColumn,
    numberReader: numberReader,
    dateReader: dateReader,
    guessColumns: guessColumns,
    readSeries: readSeries,
    features: features,
    fitRidge: fitRidge,
    fitCalendarModel: fitCalendarModel,
    quantile: quantile,
    seasonalNaive: seasonalNaive,
    monthlyTotals: monthlyTotals,
    backtest: backtest,
    forecastSeries: forecastSeries,
    monthlyErrors: monthlyErrors,
    useStock: useStock
  };
});
