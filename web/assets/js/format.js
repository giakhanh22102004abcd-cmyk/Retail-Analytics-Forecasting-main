/**
 * Định dạng số, ngày và nhãn theo quy ước tiếng Việt.
 * Không phụ thuộc thư viện ngoài; gắn vào không gian tên toàn cục `RF.fmt`.
 */
(function (global) {
  'use strict';

  var RF = (global.RF = global.RF || {});
  var formatters = {};

  function formatter(decimals) {
    if (!formatters[decimals]) {
      formatters[decimals] = new Intl.NumberFormat('vi-VN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
    }
    return formatters[decimals];
  }

  function isNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  /** 1234567.8 → "1.234.568"; giá trị thiếu → "–". */
  function number(value, decimals) {
    return isNumber(value) ? formatter(decimals || 0).format(value) : '–';
  }

  var UNITS = [
    [1e9, 'tỷ'],
    [1e6, 'triệu'],
    [1e3, 'nghìn']
  ];

  /** Rút gọn theo cách đọc số tiếng Việt: 1169748831 → "1,17 tỷ". */
  function compact(value, decimals) {
    if (!isNumber(value)) return '–';
    var digits = decimals === undefined ? 2 : decimals;
    var magnitude = Math.abs(value);
    for (var i = 0; i < UNITS.length; i++) {
      if (magnitude >= UNITS[i][0]) {
        return number(value / UNITS[i][0], digits) + ' ' + UNITS[i][1];
      }
    }
    return number(value, 0);
  }

  function percent(value, decimals, signed) {
    if (!isNumber(value)) return '–';
    var digits = decimals === undefined ? 1 : decimals;
    return (signed && value > 0 ? '+' : '') + number(value, digits) + '%';
  }

  /**
   * Bộ định dạng nhãn trục: một đơn vị duy nhất cho cả trục, chọn theo giá trị lớn nhất
   * (0 · 500 tr · 1 tỷ · 1,5 tỷ), số nguyên được viết gọn không có phần thập phân thừa.
   */
  function axisFormatter(maxAbs) {
    var scale = 1;
    var unit = '';
    if (maxAbs >= 1e9) {
      scale = 1e9;
      unit = ' tỷ';
    } else if (maxAbs >= 1e6) {
      scale = 1e6;
      unit = ' tr';
    } else if (maxAbs >= 1e4) {
      scale = 1e3;
      unit = 'K';
    }
    return function (value) {
      if (value === 0) return '0';
      var scaled = value / scale;
      var decimals = Math.abs(scaled) < 10 && Math.round(scaled * 10) % 10 !== 0 ? 1 : 0;
      if (Math.abs(scaled) < 1 && Math.round(scaled * 100) % 10 !== 0) decimals = 2;
      return number(scaled, decimals) + unit;
    };
  }

  var WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

  /** "2023-08" → "Tháng 8/2023". */
  function monthLabel(yearMonth) {
    return 'Tháng ' + Number(yearMonth.slice(5, 7)) + '/' + yearMonth.slice(0, 4);
  }

  /** "2023-08-15" → "Thứ ba, 15/08/2023". */
  function dateLabel(iso) {
    var parts = iso.split('-');
    var day = new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2]));
    return WEEKDAYS[day.getUTCDay()] + ', ' + parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  /** "2023-08-15" → "15/08/2023". */
  function shortDate(iso) {
    var parts = iso.split('-');
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  RF.fmt = {
    number: number,
    compact: compact,
    percent: percent,
    axisFormatter: axisFormatter,
    monthLabel: monthLabel,
    dateLabel: dateLabel,
    shortDate: shortDate,
    isNumber: isNumber
  };
})(window);
