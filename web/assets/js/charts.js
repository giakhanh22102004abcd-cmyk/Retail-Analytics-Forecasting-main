/**
 * Thư viện biểu đồ SVG tự dựng cho dashboard (không dùng thư viện ngoài).
 *
 * Mỗi biểu đồ được mô tả bằng một đối tượng `spec` thuần dữ liệu; `RF.charts.card(spec)` dựng
 * thẻ biểu đồ hoàn chỉnh gồm tiêu đề, chú giải, biểu đồ, tooltip và bảng số liệu tương đương.
 *
 * Quy ước thiết kế áp dụng xuyên suốt:
 *   - một trục tung duy nhất cho mỗi biểu đồ (không bao giờ hai trục);
 *   - nét mảnh: đường 2px, cột tối đa 24px, đầu dữ liệu bo 4px, khe 2px giữa các khối chạm nhau;
 *   - lưới và trục là nét liền mảnh, lùi về phía sau;
 *   - chữ luôn dùng màu mực, không dùng màu của chuỗi dữ liệu;
 *   - mọi giá trị trong tooltip đều có trong bảng số liệu; dùng được bằng bàn phím (phím mũi tên).
 *
 * Các loại `spec.type`: "line", "bar", "heatmap", "segmented".
 * Biểu đồ đường nhận thêm `spec.bands = [{ name, color, lower, upper }]` để tô một vùng bất định
 * (ví dụ khoảng dự báo) phía sau các đường.
 */
(function (global) {
  'use strict';

  var RF = (global.RF = global.RF || {});
  var fmt = RF.fmt;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var FALLBACK_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  /**
   * Chuỗi phông để đo chữ trên canvas, lấy đúng họ phông trang đang dùng (Be Vietnam Pro, hoặc phông hệ
   * thống khi chưa tải được). Nhãn trục được đo trước khi vẽ để không bị cắt hay chồng lên nhau.
   */
  var family = null;
  function font(size, weight) {
    if (!family) family = (document.body && getComputedStyle(document.body).fontFamily) || FALLBACK_FAMILY;
    return (weight ? weight + ' ' : '') + (size || '12px') + ' ' + family;
  }

  /* ------------------------------------------------------------------ */
  /* Tiện ích DOM                                                        */
  /* ------------------------------------------------------------------ */

  function svg(tag, attrs, parent) {
    var node = document.createElementNS(SVG_NS, tag);
    for (var key in attrs) {
      if (attrs[key] !== undefined && attrs[key] !== null) node.setAttribute(key, attrs[key]);
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  /** Tạo phần tử HTML. Nội dung chữ luôn đi qua `textContent` (dữ liệu không được coi là HTML). */
  function html(tag, props, children) {
    var node = document.createElement(tag);
    props = props || {};
    for (var key in props) {
      if (key === 'text') node.textContent = props[key];
      else if (key === 'className') node.className = props[key];
      else if (key === 'style') node.setAttribute('style', props[key]);
      else node.setAttribute(key, props[key]);
    }
    (children || []).forEach(function (child) {
      if (!child) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function paint(token) {
    return 'var(--' + token + ')';
  }

  var measureContext = null;
  function textWidth(text, fontString) {
    if (!measureContext) measureContext = document.createElement('canvas').getContext('2d');
    measureContext.font = fontString || font();
    return measureContext.measureText(String(text)).width;
  }

  function maxTextWidth(labels) {
    var widest = 0;
    labels.forEach(function (label) {
      widest = Math.max(widest, textWidth(label));
    });
    return Math.ceil(widest);
  }

  /** Cắt nhãn quá dài bằng dấu ba chấm để vừa `maxWidth` (nhãn đầy đủ vẫn có trong tooltip và bảng). */
  function fitText(text, maxWidth) {
    text = String(text);
    if (textWidth(text) <= maxWidth) return text;
    while (text.length > 1 && textWidth(text + '…') > maxWidth) text = text.slice(0, -1);
    return text + '…';
  }

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function currentTheme() {
    return getComputedStyle(document.documentElement).getPropertyValue('--theme').trim() === 'dark'
      ? 'dark'
      : 'light';
  }

  /* ------------------------------------------------------------------ */
  /* Thang đo                                                            */
  /* ------------------------------------------------------------------ */

  function niceStep(span, count) {
    var raw = span / Math.max(1, count);
    var power = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var ratio = raw / power;
    var factor = ratio >= 7.5 ? 10 : ratio >= 3.5 ? 5 : ratio >= 1.5 ? 2 : 1;
    return factor * power;
  }

  /** Bước "tròn" kế tiếp trong dãy 1 · 2 · 5 · 10 · 20 · … */
  function coarserStep(step) {
    var power = Math.pow(10, Math.floor(Math.log(step) / Math.LN10 + 1e-9));
    var ratio = step / power;
    return (ratio < 1.5 ? 2 : ratio < 3.5 ? 5 : 10) * power;
  }

  /** Các mốc trục "tròn" bao trùm đoạn [low, high]; không quá `count` + 2 mốc để lưới luôn thưa. */
  function niceTicks(low, high, count) {
    if (low === high) high = low + 1;
    var target = count || 5;
    var step = niceStep(high - low, target);
    while (Math.ceil(high / step - 1e-9) - Math.floor(low / step + 1e-9) > target + 1) {
      step = coarserStep(step);
    }
    var first = Math.floor(low / step + 1e-9);
    var last = Math.ceil(high / step - 1e-9);
    var ticks = [];
    for (var k = first; k <= last; k++) ticks.push(k * step);
    return ticks;
  }

  function extent(series) {
    var low = Infinity;
    var high = -Infinity;
    series.forEach(function (item) {
      item.values.forEach(function (value) {
        if (fmt.isNumber(value)) {
          if (value < low) low = value;
          if (value > high) high = value;
        }
      });
    });
    return [low, high];
  }

  /** Chọn các mốc trục hoành theo loại nhãn rồi thưa bớt để không chồng chữ. */
  function xTicks(labels, kind, plotWidth) {
    var candidates = [];
    var count = labels.length;
    if (kind === 'month') {
      var manyYears = count > 36;
      labels.forEach(function (label, index) {
        var month = Number(label.slice(5, 7));
        if (manyYears ? month === 1 : (month - 1) % 3 === 0) {
          candidates.push({
            index: index,
            text: manyYears ? label.slice(0, 4) : 'T' + month + '/' + label.slice(2, 4)
          });
        }
      });
    } else if (kind === 'day') {
      var longSpan = count > 1100;
      labels.forEach(function (label, index) {
        var isMonthStart = label.slice(8, 10) === '01';
        var month = Number(label.slice(5, 7));
        if (longSpan ? isMonthStart && month === 1 : isMonthStart) {
          candidates.push({
            index: index,
            text: longSpan ? label.slice(0, 4) : 'T' + month + (month === 1 ? '/' + label.slice(2, 4) : '')
          });
        }
      });
    } else {
      labels.forEach(function (label, index) {
        candidates.push({ index: index, text: String(label) });
      });
    }
    if (candidates.length < 2) return candidates;
    var widest = maxTextWidth(candidates.map(function (tick) { return tick.text; }));
    var spacing = plotWidth / candidates.length;
    var every = Math.max(1, Math.ceil((widest + 14) / spacing));
    return candidates.filter(function (_, index) {
      return index % every === 0;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Tooltip dùng chung                                                  */
  /* ------------------------------------------------------------------ */

  var tooltipNode = null;

  function showTooltip(title, rows, anchor) {
    if (!tooltipNode) {
      tooltipNode = html('div', { className: 'rf-tooltip', role: 'status', hidden: '' });
      document.body.appendChild(tooltipNode);
    }
    tooltipNode.replaceChildren();
    if (title) tooltipNode.appendChild(html('div', { className: 'rf-tooltip-title', text: title }));
    rows.forEach(function (row) {
      // Giá trị đi trước và đậm; tên chuỗi đi sau — người đọc đã biết chuỗi, họ cần con số.
      tooltipNode.appendChild(
        html('div', { className: 'rf-tooltip-row' }, [
          html('span', {
            className: 'rf-tooltip-key',
            style: row.color ? 'background:' + paint(row.color) : ''
          }),
          html('span', { className: 'rf-tooltip-value', text: row.value }),
          html('span', { className: 'rf-tooltip-label', text: row.label })
        ])
      );
    });
    tooltipNode.hidden = false;
    var box = tooltipNode.getBoundingClientRect();
    var left = anchor.x + 14;
    if (left + box.width > window.innerWidth - 8) left = anchor.x - box.width - 14;
    var top = clamp(anchor.y - box.height / 2, 8, window.innerHeight - box.height - 8);
    tooltipNode.style.left = Math.max(8, left) + 'px';
    tooltipNode.style.top = top + 'px';
  }

  function hideTooltip() {
    if (tooltipNode) tooltipNode.hidden = true;
  }

  /**
   * Con trỏ dữ liệu dùng chung cho chuột, cảm ứng và bàn phím.
   * `locate(event)` trả về chỉ số điểm dữ liệu gần con trỏ nhất; `show(index, anchor)` vẽ trạng
   * thái nổi bật (anchor = null khi điều khiển bằng bàn phím); `stride` là bước nhảy của phím
   * lên/xuống trong lưới hai chiều.
   */
  function attachCursor(root, target, count, locate, show, hide, stride) {
    var current = -1;

    function move(index, anchor) {
      if (index < 0 || index >= count) return;
      current = index;
      show(index, anchor);
    }

    function leave() {
      current = -1;
      hide();
      hideTooltip();
    }

    ['pointermove', 'pointerdown'].forEach(function (type) {
      target.addEventListener(type, function (event) {
        move(locate(event), { x: event.clientX, y: event.clientY });
      });
    });
    target.addEventListener('pointerleave', function () {
      if (!root.matches(':focus-visible')) leave();
    });

    root.setAttribute('tabindex', '0');
    root.addEventListener('focus', function () {
      if (root.matches(':focus-visible') && current < 0) move(count - 1, null);
    });
    root.addEventListener('blur', leave);
    root.addEventListener('keydown', function (event) {
      var steps = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: stride || 1, ArrowUp: -(stride || 1) };
      var next;
      if (event.key in steps) next = current + steps[event.key];
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = count - 1;
      else if (event.key === 'Escape') return leave();
      else return;
      event.preventDefault();
      move(clamp(next, 0, count - 1), null);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Khung trục tung dùng chung cho biểu đồ đường và cột đứng            */
  /* ------------------------------------------------------------------ */

  /**
   * Khung SVG vẽ đúng `width` × `height` điểm ảnh. viewBox cho phép trình duyệt thu nhỏ cả hình khi khung
   * hẹp hơn lúc vẽ (ví dụ khi in, trang giấy hẹp hơn màn hình mà biểu đồ không vẽ lại), thay vì cắt mất mép.
   */
  function createRoot(host, width, height, label) {
    return svg(
      'svg',
      {
        class: 'chart-svg', width: width, height: height, viewBox: '0 0 ' + width + ' ' + height,
        role: 'img', 'aria-label': label
      },
      host
    );
  }

  function ariaLabel(spec) {
    return spec.title + (spec.subtitle ? '. ' + spec.subtitle : '') + '. Dùng phím mũi tên để đọc từng giá trị.';
  }

  /** Vẽ lưới ngang + nhãn trục tung; trả về hệ toạ độ của vùng vẽ. */
  function verticalFrame(root, spec, width, height, low, high, bottomBand) {
    var ticks = niceTicks(low, high, 5);
    low = ticks[0];
    high = ticks[ticks.length - 1];
    var tickFormat = spec.tickFormat || fmt.axisFormatter(Math.max(Math.abs(low), Math.abs(high)));
    var tickLabels = ticks.map(tickFormat);
    var frame = {
      left: maxTextWidth(tickLabels) + 10,
      right: width - 12,
      top: 10,
      bottom: height - (bottomBand || 26)
    };
    frame.width = frame.right - frame.left;
    frame.height = frame.bottom - frame.top;
    frame.y = function (value) {
      return frame.bottom - ((value - low) / (high - low)) * frame.height;
    };
    ticks.forEach(function (tick, index) {
      var y = Math.round(frame.y(tick)) + 0.5;
      svg('line', {
        class: tick === 0 ? 'baseline' : 'grid',
        x1: frame.left, x2: frame.right, y1: y, y2: y
      }, root);
      svg('text', { x: frame.left - 8, y: y + 4, 'text-anchor': 'end' }, root).textContent = tickLabels[index];
    });
    return frame;
  }

  /* ------------------------------------------------------------------ */
  /* Biểu đồ đường                                                       */
  /* ------------------------------------------------------------------ */

  function linePath(values, x, y) {
    var path = '';
    var penDown = false;
    for (var index = 0; index < values.length; index++) {
      if (!fmt.isNumber(values[index])) {
        penDown = false;
        continue;
      }
      path += (penDown ? 'L' : 'M') + x(index).toFixed(1) + ',' + y(values[index]).toFixed(1);
      penDown = true;
    }
    return path;
  }

  /** Vùng tô giữa hai đường `lower` và `upper`; mỗi đoạn dữ liệu liền nhau là một đa giác kín. */
  function bandPath(lower, upper, x, y) {
    var path = '';
    var start = -1;
    for (var index = 0; index <= lower.length; index++) {
      var valid = index < lower.length && fmt.isNumber(lower[index]) && fmt.isNumber(upper[index]);
      if (valid && start < 0) start = index;
      if (valid || start < 0) continue;
      var k;
      for (k = start; k < index; k++) {
        path += (k === start ? 'M' : 'L') + x(k).toFixed(1) + ',' + y(upper[k]).toFixed(1);
      }
      for (k = index - 1; k >= start; k--) {
        path += 'L' + x(k).toFixed(1) + ',' + y(lower[k]).toFixed(1);
      }
      path += 'Z';
      start = -1;
    }
    return path;
  }

  function renderLine(host, spec, width) {
    var height = spec.height || 280;
    var count = spec.x.length;
    var bands = spec.bands || [];
    // Trục tung phải chứa cả hai mép của vùng, không chỉ các đường.
    var range = extent(spec.series.concat(
      bands.map(function (band) { return { values: band.lower }; }),
      bands.map(function (band) { return { values: band.upper }; })
    ));
    var low = spec.zero === false ? range[0] : Math.min(0, range[0]);
    var high = spec.zero === false ? range[1] : Math.max(0, range[1]);
    var root = createRoot(host, width, height, ariaLabel(spec));
    var frame = verticalFrame(root, spec, width, height, low, high);
    var x = function (index) {
      return frame.left + (count === 1 ? frame.width / 2 : (index / (count - 1)) * frame.width);
    };

    xTicks(spec.x, spec.xKind, frame.width).forEach(function (tick) {
      svg('text', { x: x(tick.index), y: frame.bottom + 18, 'text-anchor': 'middle' }, root).textContent = tick.text;
    });

    if (spec.marker) {
      var markerX = Math.round(x(spec.marker.index)) + 0.5;
      svg('line', { class: 'baseline', x1: markerX, x2: markerX, y1: frame.top, y2: frame.bottom }, root);
      // Nhãn nằm bên phải đường mốc; trên màn hình hẹp không đủ chỗ thì lật sang bên trái, nhưng
      // không lấn sang cột nhãn trục tung. Bên nào cũng chật (chỉ gặp khi khung rất hẹp) thì đặt ở bên
      // rộng hơn và cắt bớt chữ bằng dấu ba chấm, để nhãn không đè lên đường mốc hay tràn khỏi khung
      // (đo bằng phông 12px, rộng hơn chút so với chữ chú thích 11,5px).
      var markerLabel = spec.marker.label;
      var markerLabelWidth = textWidth(markerLabel);
      var markerLabelX = markerX + 6;
      var markerAnchor = 'start';
      var rightRoom = width - markerLabelX;
      var leftRoom = markerX - 6 - frame.left;
      if (markerLabelWidth > rightRoom) {
        if (markerLabelWidth <= leftRoom || leftRoom > rightRoom) {
          markerLabelX = markerX - 6;
          markerAnchor = 'end';
          markerLabel = fitText(markerLabel, leftRoom);
        } else {
          markerLabel = fitText(markerLabel, rightRoom);
        }
      }
      svg('text', {
        class: 'annotation', x: markerLabelX, y: frame.top + 10, 'text-anchor': markerAnchor
      }, root).textContent = markerLabel;
    }

    bands.forEach(function (band) {
      svg('path', {
        class: 'series-band' + (band.outer ? ' outer' : ''),
        d: bandPath(band.lower, band.upper, x, frame.y),
        style: 'fill:' + paint(band.color)
      }, root);
    });

    var showMarkers = count <= 24;
    spec.series.forEach(function (series) {
      svg('path', {
        class: 'series-line',
        d: linePath(series.values, x, frame.y),
        style: 'stroke:' + paint(series.color)
      }, root);
      if (!showMarkers) return;
      series.values.forEach(function (value, index) {
        if (!fmt.isNumber(value)) return;
        svg('circle', {
          class: 'marker', cx: x(index), cy: frame.y(value), r: 4,
          style: 'fill:' + paint(series.color)
        }, root);
      });
    });

    // Lớp tương tác: đường dọc bám theo vị trí dữ liệu gần nhất + chấm trên từng chuỗi.
    var crosshair = svg('line', { class: 'crosshair', y1: frame.top, y2: frame.bottom, visibility: 'hidden' }, root);
    var dots = spec.series.map(function (series) {
      return svg('circle', {
        class: 'marker', r: 5, visibility: 'hidden', style: 'fill:' + paint(series.color)
      }, root);
    });
    var target = svg('rect', {
      x: frame.left, y: frame.top, width: frame.width, height: frame.height, fill: 'transparent'
    }, root);
    var titleFor = spec.tooltipTitle || String;

    attachCursor(
      root, target, count,
      function (event) {
        var offset = event.clientX - root.getBoundingClientRect().left - frame.left;
        return clamp(Math.round((offset / frame.width) * (count - 1)), 0, count - 1);
      },
      function (index, anchor) {
        var cx = x(index);
        crosshair.setAttribute('x1', cx);
        crosshair.setAttribute('x2', cx);
        crosshair.setAttribute('visibility', 'visible');
        var rows = [];
        spec.series.forEach(function (series, order) {
          var value = series.values[index];
          if (!fmt.isNumber(value)) {
            dots[order].setAttribute('visibility', 'hidden');
            return;
          }
          dots[order].setAttribute('cx', cx);
          dots[order].setAttribute('cy', frame.y(value));
          dots[order].setAttribute('visibility', 'visible');
          rows.push({ color: series.color, value: spec.valueFormat(value), label: series.name });
        });
        bands.forEach(function (band) {
          if (!fmt.isNumber(band.lower[index]) || !fmt.isNumber(band.upper[index])) return;
          rows.push({
            color: band.color,
            value: spec.valueFormat(band.lower[index]) + ' – ' + spec.valueFormat(band.upper[index]),
            label: band.name
          });
        });
        var box = root.getBoundingClientRect();
        showTooltip(titleFor(spec.x[index]), rows, anchor || { x: box.left + cx, y: box.top + frame.top + 24 });
      },
      function () {
        crosshair.setAttribute('visibility', 'hidden');
        dots.forEach(function (dot) { dot.setAttribute('visibility', 'hidden'); });
      }
    );
  }

  /* ------------------------------------------------------------------ */
  /* Biểu đồ cột (đứng / ngang · nhóm / chồng / chồng 100%)              */
  /* ------------------------------------------------------------------ */

  /** Hình chữ nhật có đầu dữ liệu bo tròn, chân (phía đường gốc) vuông. */
  function barPath(x, y, width, height, end) {
    var r = Math.max(0, Math.min(4, width / 2, height / 2, end === 'left' || end === 'right' ? width : height));
    var x2 = x + width;
    var y2 = y + height;
    if (end === 'top') {
      return 'M' + x + ',' + y2 + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
        'H' + (x2 - r) + 'Q' + x2 + ',' + y + ' ' + x2 + ',' + (y + r) + 'V' + y2 + 'Z';
    }
    if (end === 'bottom') {
      return 'M' + x + ',' + y + 'V' + (y2 - r) + 'Q' + x + ',' + y2 + ' ' + (x + r) + ',' + y2 +
        'H' + (x2 - r) + 'Q' + x2 + ',' + y2 + ' ' + x2 + ',' + (y2 - r) + 'V' + y + 'Z';
    }
    if (end === 'right') {
      return 'M' + x + ',' + y + 'H' + (x2 - r) + 'Q' + x2 + ',' + y + ' ' + x2 + ',' + (y + r) +
        'V' + (y2 - r) + 'Q' + x2 + ',' + y2 + ' ' + (x2 - r) + ',' + y2 + 'H' + x + 'Z';
    }
    if (end === 'left') {
      return 'M' + x2 + ',' + y + 'H' + (x + r) + 'Q' + x + ',' + y + ' ' + x + ',' + (y + r) +
        'V' + (y2 - r) + 'Q' + x + ',' + y2 + ' ' + (x + r) + ',' + y2 + 'H' + x2 + 'Z';
    }
    return 'M' + x + ',' + y + 'H' + x2 + 'V' + y2 + 'H' + x + 'Z';
  }

  /** Chuẩn hoá dữ liệu cột: với chế độ 100%, mỗi hạng mục được quy về tổng 100. */
  function barValues(spec) {
    if (spec.mode !== 'percent') return spec.series.map(function (series) { return series.values; });
    var totals = spec.categories.map(function (_, index) {
      return spec.series.reduce(function (sum, series) { return sum + (series.values[index] || 0); }, 0);
    });
    return spec.series.map(function (series) {
      return series.values.map(function (value, index) {
        return totals[index] ? ((value || 0) / totals[index]) * 100 : 0;
      });
    });
  }

  function barDomain(spec, values) {
    if (spec.mode === 'percent') return [0, 100];
    if (spec.mode === 'stacked') {
      var tallest = 0;
      spec.categories.forEach(function (_, index) {
        var total = values.reduce(function (sum, column) { return sum + (column[index] || 0); }, 0);
        tallest = Math.max(tallest, total);
      });
      return [0, tallest];
    }
    var range = extent(values.map(function (column) { return { values: column }; }));
    return [Math.min(0, range[0]), Math.max(0, range[1])];
  }

  function barColor(spec, series, value) {
    return paint(spec.signColors ? (value < 0 ? 'neg' : 'pos') : series.color);
  }

  function barTooltipRows(spec, values, index) {
    var format = spec.mode === 'percent' ? function (v) { return fmt.percent(v); } : spec.valueFormat;
    var rows = [];
    spec.series.forEach(function (series, order) {
      var value = values[order][index];
      if (!fmt.isNumber(value)) return;
      rows.push({
        color: spec.signColors ? (value < 0 ? 'neg' : 'pos') : series.color,
        value: format(value),
        label: series.name
      });
    });
    return rows;
  }

  function renderVerticalBars(host, spec, width) {
    var height = spec.height || 280;
    var values = barValues(spec);
    var domain = barDomain(spec, values);
    var root = createRoot(host, width, height, ariaLabel(spec));
    var frameSpec = spec.mode === 'percent'
      ? Object.assign({}, spec, { tickFormat: function (v) { return v + '%'; } })
      : spec;
    var frame = verticalFrame(root, frameSpec, width, height, domain[0], domain[1]);
    var count = spec.categories.length;
    var band = frame.width / count;
    var stacked = spec.mode === 'stacked' || spec.mode === 'percent';
    var groups = stacked ? 1 : spec.series.length;
    var barWidth = clamp(Math.floor((band * 0.72 - (groups - 1) * 2) / groups), 3, 24);
    var groupWidth = groups * barWidth + (groups - 1) * 2;
    var zeroY = frame.y(0);

    var washes = spec.categories.map(function (_, index) {
      return svg('rect', {
        class: 'band-wash', x: frame.left + index * band, y: frame.top,
        width: band, height: frame.height, visibility: 'hidden'
      }, root);
    });

    spec.categories.forEach(function (_, index) {
      var x0 = frame.left + index * band + (band - groupWidth) / 2;
      if (stacked) {
        var last = -1;
        values.forEach(function (column, order) { if (column[index] > 0) last = order; });
        var running = 0;
        values.forEach(function (column, order) {
          var value = column[index] || 0;
          if (value <= 0) return;
          var yBottom = frame.y(running) - (running > 0 ? 1 : 0);
          running += value;
          var yTop = frame.y(running) + (order === last ? 0 : 1);
          if (yBottom - yTop < 0.5) return;
          svg('path', {
            d: barPath(x0, yTop, barWidth, yBottom - yTop, order === last ? 'top' : null),
            style: 'fill:' + paint(spec.series[order].color)
          }, root);
        });
        return;
      }
      values.forEach(function (column, order) {
        var value = column[index];
        if (!fmt.isNumber(value) || value === 0) return;
        var y = frame.y(value);
        svg('path', {
          d: barPath(x0 + order * (barWidth + 2), Math.min(y, zeroY), barWidth, Math.abs(y - zeroY), value < 0 ? 'bottom' : 'top'),
          style: 'fill:' + barColor(spec, spec.series[order], value)
        }, root);
      });
    });

    // Nhãn dạng số (năm) có thể thưa bớt; tên hạng mục thì không được bỏ, chỉ rút gọn cho vừa cột.
    var ticks = xTicks(spec.categories, 'category', frame.width);
    var named = spec.categories.some(function (category) { return !/^[\d\s.,/-]+$/.test(String(category)); });
    if (named && ticks.length < count && band >= 36) {
      ticks = spec.categories.map(function (category, index) {
        return { index: index, text: fitText(category, band - 4) };
      });
    }
    ticks.forEach(function (tick) {
      svg('text', {
        x: frame.left + (tick.index + 0.5) * band, y: frame.bottom + 18, 'text-anchor': 'middle'
      }, root).textContent = tick.text;
    });

    var target = svg('rect', {
      x: frame.left, y: frame.top, width: frame.width, height: frame.height, fill: 'transparent'
    }, root);
    var titleFor = spec.tooltipTitle || String;
    attachCursor(
      root, target, count,
      function (event) {
        var offset = event.clientX - root.getBoundingClientRect().left - frame.left;
        return clamp(Math.floor(offset / band), 0, count - 1);
      },
      function (index, anchor) {
        washes.forEach(function (wash, order) {
          wash.setAttribute('visibility', order === index ? 'visible' : 'hidden');
        });
        var box = root.getBoundingClientRect();
        showTooltip(
          titleFor(spec.categories[index]), barTooltipRows(spec, values, index),
          anchor || { x: box.left + frame.left + (index + 0.5) * band, y: box.top + frame.top + 24 }
        );
      },
      function () {
        washes.forEach(function (wash) { wash.setAttribute('visibility', 'hidden'); });
      }
    );
  }

  function renderHorizontalBars(host, spec, width) {
    var values = barValues(spec);
    var domain = barDomain(spec, values);
    var count = spec.categories.length;
    var stacked = spec.mode === 'stacked' || spec.mode === 'percent';
    var groups = stacked ? 1 : spec.series.length;
    var thickness = groups > 1 ? 12 : 16;
    var rowHeight = groups * thickness + (groups - 1) * 2 + 14;
    var format = spec.mode === 'percent' ? function (v) { return fmt.percent(v); } : spec.valueFormat;

    // Nhãn giá trị ở đầu cột: mỗi cột một nhãn (chuỗi đơn) hoặc nhãn tổng (cột chồng).
    var tipLabels = null;
    if (spec.valueLabels && groups === 1 && !stacked) {
      tipLabels = values[0].map(function (value) {
        return fmt.isNumber(value) ? { value: value, text: format(value) } : null;
      });
    } else if (spec.totalLabels && stacked) {
      tipLabels = spec.categories.map(function (_, index) {
        var total = values.reduce(function (sum, column) { return sum + (column[index] || 0); }, 0);
        return { value: total, text: format(total) };
      });
    }
    var positivePad = 0;
    var negativePad = 0;
    (tipLabels || []).forEach(function (label) {
      if (!label) return;
      var size = textWidth(label.text) + 8;
      if (label.value < 0) negativePad = Math.max(negativePad, size);
      else positivePad = Math.max(positivePad, size);
    });

    var showAxis = !tipLabels || stacked;
    var ticks = niceTicks(domain[0], domain[1], width < 420 ? 3 : 5);
    var low = showAxis ? ticks[0] : domain[0];
    var high = showAxis ? ticks[ticks.length - 1] : domain[1];
    if (low === high) high = low + 1;
    var labelWidth = Math.min(maxTextWidth(spec.categories), Math.floor(width * 0.42));
    var frame = {
      left: labelWidth + 12 + negativePad,
      right: width - 8 - positivePad,
      top: 4,
      bottom: 4 + count * rowHeight
    };
    frame.width = Math.max(40, frame.right - frame.left);
    var height = frame.bottom + (showAxis ? 26 : 6);
    var root = createRoot(host, width, height, ariaLabel(spec));
    var x = function (value) {
      return frame.left + ((value - low) / (high - low)) * frame.width;
    };
    var zeroX = x(Math.max(low, Math.min(0, high)));

    var washes = spec.categories.map(function (_, index) {
      return svg('rect', {
        class: 'band-wash', x: 0, y: frame.top + index * rowHeight,
        width: width, height: rowHeight, visibility: 'hidden'
      }, root);
    });

    if (showAxis) {
      var tickFormat = spec.mode === 'percent'
        ? function (v) { return v + '%'; }
        : spec.tickFormat || fmt.axisFormatter(Math.max(Math.abs(low), Math.abs(high)));
      ticks.forEach(function (tick) {
        var tx = Math.round(x(tick)) + 0.5;
        svg('line', { class: tick === 0 ? 'baseline' : 'grid', x1: tx, x2: tx, y1: frame.top, y2: frame.bottom }, root);
        svg('text', { x: tx, y: frame.bottom + 18, 'text-anchor': 'middle' }, root).textContent = tickFormat(tick);
      });
    } else {
      svg('line', {
        class: 'baseline', x1: Math.round(zeroX) + 0.5, x2: Math.round(zeroX) + 0.5,
        y1: frame.top, y2: frame.bottom
      }, root);
    }

    spec.categories.forEach(function (category, index) {
      var rowTop = frame.top + index * rowHeight;
      var y0 = rowTop + 7;
      svg('text', {
        class: 'category-label', x: labelWidth, y: rowTop + rowHeight / 2 + 4, 'text-anchor': 'end'
      }, root).textContent = fitText(category, labelWidth);

      if (stacked) {
        var last = -1;
        values.forEach(function (column, order) { if (column[index] > 0) last = order; });
        var running = 0;
        values.forEach(function (column, order) {
          var value = column[index] || 0;
          if (value <= 0) return;
          var xStart = x(running) + (running > 0 ? 1 : 0);
          running += value;
          var xEnd = x(running) - (order === last ? 0 : 1);
          if (xEnd - xStart < 0.5) return;
          svg('path', {
            d: barPath(xStart, y0, xEnd - xStart, thickness, order === last ? 'right' : null),
            style: 'fill:' + paint(spec.series[order].color)
          }, root);
        });
      } else {
        values.forEach(function (column, order) {
          var value = column[index];
          if (!fmt.isNumber(value) || value === 0) return;
          var xv = x(value);
          svg('path', {
            d: barPath(Math.min(xv, zeroX), y0 + order * (thickness + 2), Math.abs(xv - zeroX), thickness, value < 0 ? 'left' : 'right'),
            style: 'fill:' + barColor(spec, spec.series[order], value)
          }, root);
        });
      }

      var label = tipLabels && tipLabels[index];
      if (label) {
        var negative = label.value < 0;
        svg('text', {
          class: 'value-label',
          x: x(label.value) + (negative ? -6 : 6),
          y: rowTop + rowHeight / 2 + 4,
          'text-anchor': negative ? 'end' : 'start'
        }, root).textContent = label.text;
      }
    });

    var target = svg('rect', {
      x: 0, y: frame.top, width: width, height: count * rowHeight, fill: 'transparent'
    }, root);
    var titleFor = spec.tooltipTitle || String;
    attachCursor(
      root, target, count,
      function (event) {
        var offset = event.clientY - root.getBoundingClientRect().top - frame.top;
        return clamp(Math.floor(offset / rowHeight), 0, count - 1);
      },
      function (index, anchor) {
        washes.forEach(function (wash, order) {
          wash.setAttribute('visibility', order === index ? 'visible' : 'hidden');
        });
        var box = root.getBoundingClientRect();
        showTooltip(
          titleFor(spec.categories[index]), barTooltipRows(spec, values, index),
          anchor || { x: box.left + frame.left + frame.width / 2, y: box.top + frame.top + (index + 0.5) * rowHeight }
        );
      },
      function () {
        washes.forEach(function (wash) { wash.setAttribute('visibility', 'hidden'); });
      }
    );
  }

  function renderBars(host, spec, width) {
    (spec.horizontal ? renderHorizontalBars : renderVerticalBars)(host, spec, width);
  }

  /* ------------------------------------------------------------------ */
  /* Heatmap (thang tuần tự một sắc độ)                                  */
  /* ------------------------------------------------------------------ */

  // Thang xanh một sắc độ. Ở giao diện tối, thang được đảo chiều để giá trị thấp vẫn "lùi" về
  // phía nền, giá trị cao nổi lên.
  var SEQUENTIAL = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];

  function hexToRgb(hex) {
    return [1, 3, 5].map(function (start) { return parseInt(hex.slice(start, start + 2), 16); });
  }

  function sequentialColor(t, theme) {
    var ramp = theme === 'dark' ? SEQUENTIAL.slice().reverse() : SEQUENTIAL;
    var position = clamp(t, 0, 1) * (ramp.length - 1);
    var index = Math.min(ramp.length - 2, Math.floor(position));
    var from = hexToRgb(ramp[index]);
    var to = hexToRgb(ramp[index + 1]);
    var mix = position - index;
    return from.map(function (channel, k) { return Math.round(channel + (to[k] - channel) * mix); });
  }

  function luminance(rgb) {
    var linear = rgb.map(function (channel) {
      var c = channel / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }

  function renderHeatmap(host, spec, width) {
    var theme = currentTheme();
    var rows = spec.rows.length;
    var cols = spec.cols.length;
    var flat = [];
    spec.values.forEach(function (row) {
      row.forEach(function (value) { if (fmt.isNumber(value)) flat.push(value); });
    });
    var low = Math.min.apply(null, flat);
    var high = Math.max.apply(null, flat);
    var left = maxTextWidth(spec.rows) + 12;
    var top = 22;
    var cellWidth = (width - left) / cols;
    var cellHeight = spec.cellHeight || 30;
    var height = top + rows * cellHeight + 2;
    var root = createRoot(host, width, height, ariaLabel(spec));

    spec.cols.forEach(function (col, c) {
      svg('text', { x: left + (c + 0.5) * cellWidth, y: 14, 'text-anchor': 'middle' }, root).textContent = col;
    });
    spec.rows.forEach(function (row, r) {
      svg('text', {
        class: 'category-label', x: left - 10, y: top + (r + 0.5) * cellHeight + 4, 'text-anchor': 'end'
      }, root).textContent = row;
      spec.values[r].forEach(function (value, c) {
        var cell = {
          x: left + c * cellWidth + 1, y: top + r * cellHeight + 1,
          width: cellWidth - 2, height: cellHeight - 2, rx: 3
        };
        if (!fmt.isNumber(value)) {
          svg('rect', Object.assign(cell, { style: 'fill:' + paint('surface-2') }), root);
          return;
        }
        var rgb = sequentialColor(high === low ? 0.5 : (value - low) / (high - low), theme);
        svg('rect', Object.assign(cell, { fill: 'rgb(' + rgb.join(',') + ')' }), root);
        var text = spec.valueFormat(value);
        if (spec.showValues && textWidth(text) + 10 <= cellWidth) {
          // Chữ nằm trong ô màu: đen hoặc trắng, chọn màu tương phản hơn với ô. 0,179 là độ sáng
          // tương đối mà đen và trắng tương phản ngang nhau; ở ngưỡng đó vẫn đạt 4,58:1 (WCAG 4,5:1).
          svg('text', {
            x: left + (c + 0.5) * cellWidth, y: top + (r + 0.5) * cellHeight + 4,
            'text-anchor': 'middle', style: 'fill:' + (luminance(rgb) > 0.179 ? '#000000' : '#ffffff')
          }, root).textContent = text;
        }
      });
    });

    var focusRing = svg('rect', { class: 'cell-focus', rx: 3, visibility: 'hidden' }, root);
    var target = svg('rect', {
      x: left, y: top, width: cols * cellWidth, height: rows * cellHeight, fill: 'transparent'
    }, root);
    attachCursor(
      root, target, rows * cols,
      function (event) {
        var box = root.getBoundingClientRect();
        var c = clamp(Math.floor((event.clientX - box.left - left) / cellWidth), 0, cols - 1);
        var r = clamp(Math.floor((event.clientY - box.top - top) / cellHeight), 0, rows - 1);
        return r * cols + c;
      },
      function (index, anchor) {
        var r = Math.floor(index / cols);
        var c = index % cols;
        focusRing.setAttribute('x', left + c * cellWidth + 1);
        focusRing.setAttribute('y', top + r * cellHeight + 1);
        focusRing.setAttribute('width', cellWidth - 2);
        focusRing.setAttribute('height', cellHeight - 2);
        focusRing.setAttribute('visibility', 'visible');
        var value = spec.values[r][c];
        var box = root.getBoundingClientRect();
        showTooltip(
          spec.rowTitle + ' ' + spec.rows[r] + ' · ' + spec.colTitle + ' ' + spec.cols[c],
          [{
            value: fmt.isNumber(value) ? spec.valueFormat(value) : 'Chưa đủ dữ liệu',
            label: spec.valueName || ''
          }],
          anchor || { x: box.left + left + (c + 1) * cellWidth, y: box.top + top + (r + 0.5) * cellHeight }
        );
      },
      function () { focusRing.setAttribute('visibility', 'hidden'); },
      cols
    );

    var ramp = theme === 'dark' ? SEQUENTIAL.slice().reverse() : SEQUENTIAL;
    host.appendChild(
      html('div', { className: 'scale-legend' }, [
        html('span', { text: spec.valueFormat(low) }),
        html('span', {
          className: 'scale-legend-bar',
          style: 'background:linear-gradient(to right,' + ramp.join(',') + ')'
        }),
        html('span', { text: spec.valueFormat(high) }),
        spec.emptyNote ? html('span', { text: '· ' + spec.emptyNote }) : null
      ])
    );
  }

  /* ------------------------------------------------------------------ */
  /* Thanh phân đoạn: một tổng thể chia thành các phần                    */
  /* ------------------------------------------------------------------ */

  function renderSegmented(host, spec, width) {
    var list = html('div', { className: 'segbar-list' });
    spec.rows.forEach(function (row) {
      var total = row.parts.reduce(function (sum, part) { return sum + part.value; }, 0);
      var bar = html('div', {
        className: 'segbar',
        role: 'img',
        'aria-label': row.title + ': ' + row.parts.map(function (part) {
          return part.name + ' ' + fmt.percent((part.value / total) * 100, 0);
        }).join(', ')
      });
      row.parts.forEach(function (part) {
        if (part.value <= 0) return;
        var share = (part.value / total) * 100;
        var text = fmt.percent(share, 0);
        var blockWidth = (share / 100) * (width - 2 * (row.parts.length - 1));
        var block = html('div', {
          className: 'segbar-part',
          // Chữ gần đen: trên các màu chuỗi 1–4 của cả hai giao diện đạt từ 4,7:1 trở lên, chữ trắng
          // thì không (chỉ 2,0–4,1:1).
          style: 'flex:' + share + ' 0 0;background:' + paint(part.color) + ';color:#0b0b0b',
          // Khối quá hẹp thì không in số (số vẫn có trong chú giải, tooltip và bảng).
          text: textWidth(text, font('12.5px', 600)) + 18 <= blockWidth ? text : ''
        });
        ['pointermove', 'pointerdown'].forEach(function (type) {
          block.addEventListener(type, function (event) {
            showTooltip(row.title, [{ color: part.color, value: text, label: part.name }], {
              x: event.clientX, y: event.clientY
            });
          });
        });
        block.addEventListener('pointerleave', hideTooltip);
        bar.appendChild(block);
      });
      list.appendChild(
        html('div', {}, [
          html('div', { className: 'segbar-row-title', text: row.title }),
          bar,
          row.note ? html('div', { className: 'segbar-row-note', text: row.note }) : null
        ])
      );
    });
    host.appendChild(list);
  }

  /* ------------------------------------------------------------------ */
  /* Sparkline cho thẻ KPI                                               */
  /* ------------------------------------------------------------------ */

  function sparkline(values, label) {
    var width = 84;
    var height = 30;
    var root = svg('svg', {
      class: 'kpi-spark', viewBox: '0 0 ' + width + ' ' + height, role: 'img', 'aria-label': label
    });
    var low = Math.min.apply(null, values);
    var high = Math.max.apply(null, values);
    var x = function (index) { return 4 + (index / (values.length - 1)) * (width - 8); };
    var y = function (value) { return height - 5 - ((value - low) / (high - low || 1)) * (height - 10); };
    svg('path', {
      d: linePath(values, x, y), fill: 'none', 'stroke-width': 1.5,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round', style: 'stroke:' + paint('axis')
    }, root);
    var last = values.length - 1;
    svg('circle', {
      cx: x(last), cy: y(values[last]), r: 3.5, 'stroke-width': 2,
      style: 'fill:' + paint('series-1') + ';stroke:' + paint('surface')
    }, root);
    return root;
  }

  /* ------------------------------------------------------------------ */
  /* Chú giải, bảng số liệu và thẻ biểu đồ                               */
  /* ------------------------------------------------------------------ */

  function legendItems(spec) {
    if (spec.legend) return spec.legend;
    if (spec.type === 'segmented') {
      var seen = {};
      var items = [];
      spec.rows.forEach(function (row) {
        row.parts.forEach(function (part) {
          if (!seen[part.name]) {
            seen[part.name] = true;
            items.push({ name: part.name, color: part.color });
          }
        });
      });
      return items;
    }
    // Vùng bất định luôn cần chú giải để phân biệt với đường dự báo điểm.
    if (spec.bands && spec.bands.length) {
      return spec.series.concat(spec.bands.map(function (band) {
        return { name: band.name, color: band.color, band: true, outer: band.outer };
      }));
    }
    // Một chuỗi duy nhất thì tiêu đề đã nói rõ đang vẽ gì — không cần chú giải.
    return spec.series && spec.series.length > 1 ? spec.series : [];
  }

  /** Chú giải bấm được để ẩn/hiện từng chuỗi: chỉ với biểu đồ đường và cột có từ hai mục trở lên. */
  function canToggle(spec) {
    return !spec.legend && (spec.type === 'line' || spec.type === 'bar') && legendItems(spec).length > 1;
  }

  function swatch(spec, item) {
    return html('span', {
      className: 'swatch' + (item.band ? ' band' + (item.outer ? ' outer' : '') : spec.type === 'line' ? ' line' : ''),
      style: 'background:' + paint(item.color),
      'aria-hidden': 'true'
    });
  }

  function buildLegend(spec, hidden, onToggle) {
    var items = legendItems(spec);
    if (!items.length) return null;
    var interactive = canToggle(spec);
    return html('ul', { className: 'legend', 'aria-label': interactive ? 'Chú giải, bấm để ẩn hoặc hiện chuỗi' : 'Chú giải' },
      items.map(function (item) {
        if (!interactive) {
          return html('li', { className: 'legend-item' }, [
            swatch(spec, item),
            html('span', { className: 'legend-label', text: item.name })
          ]);
        }
        var button = html('button', {
          type: 'button', className: 'legend-item', 'aria-pressed': String(!hidden[item.name])
        }, [swatch(spec, item), html('span', { className: 'legend-label', text: item.name })]);
        button.addEventListener('click', function () { onToggle(item, button); });
        return html('li', {}, [button]);
      }));
  }

  /** Bản sao của `spec` chỉ còn các chuỗi và vùng đang hiện. */
  function visibleSpec(spec, hidden) {
    var copy = Object.assign({}, spec);
    if (spec.series) copy.series = spec.series.filter(function (series) { return !hidden[series.name]; });
    if (spec.bands) copy.bands = spec.bands.filter(function (band) { return !hidden[band.name]; });
    return copy;
  }

  function tableData(spec) {
    if (spec.table) return spec.table;
    if (spec.type === 'heatmap') {
      return {
        columns: [spec.rowTitle + ' \\ ' + spec.colTitle].concat(spec.cols),
        rows: spec.rows.map(function (row, r) {
          return [row].concat(spec.values[r].map(function (value) {
            return fmt.isNumber(value) ? spec.valueFormat(value) : '–';
          }));
        })
      };
    }
    if (spec.type === 'segmented') {
      var names = legendItems(spec).map(function (item) { return item.name; });
      return {
        columns: [''].concat(names),
        rows: spec.rows.map(function (row) {
          var total = row.parts.reduce(function (sum, part) { return sum + part.value; }, 0);
          return [row.title].concat(names.map(function (name) {
            var part = row.parts.filter(function (candidate) { return candidate.name === name; })[0];
            return part ? fmt.percent((part.value / total) * 100, 0) : '–';
          }));
        })
      };
    }
    var keys = spec.x || spec.categories;
    var titleFor = spec.tooltipTitle || String;
    var values = spec.type === 'bar' ? barValues(spec) : spec.series.map(function (s) { return s.values; });
    var format = spec.mode === 'percent' ? function (v) { return fmt.percent(v); } : spec.valueFormat;
    var columnNames = spec.series.map(function (series) { return series.name; });
    // Mỗi vùng thêm hai cột (cận dưới, cận trên) để bảng mang đủ thông tin như biểu đồ.
    (spec.bands || []).forEach(function (band) {
      columnNames.push(band.name + ' · cận dưới', band.name + ' · cận trên');
      values = values.concat([band.lower, band.upper]);
    });
    return {
      columns: [spec.xTitle || ''].concat(columnNames),
      rows: keys.map(function (key, index) {
        return [titleFor(key)].concat(values.map(function (column) {
          return fmt.isNumber(column[index]) ? format(column[index]) : '–';
        }));
      })
    };
  }

  /* ------------------------------------------------------------------ */
  /* Tải số liệu dạng CSV                                                */
  /* ------------------------------------------------------------------ */

  function rawNumber(value) {
    return fmt.isNumber(value) ? String(Number(value.toFixed(4))) : '';
  }

  /**
   * Số liệu thô (chưa làm tròn kiểu "1,17 tỷ") để mở bằng Excel, Google Sheets hay pandas. Biểu đồ có bảng
   * tự soạn (`spec.table`) thì dùng đúng bảng đó.
   */
  function csvData(spec) {
    if (spec.csv) return spec.csv;
    if (spec.table) return spec.table;
    if (spec.type === 'heatmap') {
      return {
        columns: [spec.rowTitle + ' \\ ' + spec.colTitle].concat(spec.cols),
        rows: spec.rows.map(function (row, r) { return [row].concat(spec.values[r].map(rawNumber)); })
      };
    }
    if (spec.type === 'segmented') {
      var names = legendItems(spec).map(function (item) { return item.name + ' (%)'; });
      return {
        columns: [''].concat(names),
        rows: spec.rows.map(function (row) {
          var total = row.parts.reduce(function (sum, part) { return sum + part.value; }, 0);
          return [row.title].concat(row.parts.map(function (part) { return rawNumber((part.value / total) * 100); }));
        })
      };
    }
    var keys = spec.x || spec.categories;
    var values = spec.type === 'bar' ? barValues(spec) : spec.series.map(function (s) { return s.values; });
    var columnNames = spec.series.map(function (series) {
      return series.name + (spec.mode === 'percent' ? ' (%)' : '');
    });
    (spec.bands || []).forEach(function (band) {
      columnNames.push(band.name + ' - cận dưới', band.name + ' - cận trên');
      values = values.concat([band.lower, band.upper]);
    });
    return {
      columns: [spec.xTitle || ''].concat(columnNames),
      rows: keys.map(function (key, index) {
        return [String(key)].concat(values.map(function (column) { return rawNumber(column[index]); }));
      })
    };
  }

  function csvCell(value) {
    var text = String(value === null || value === undefined ? '' : value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function slug(text) {
    return String(text)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'bieu-do';
  }

  function downloadCsv(spec) {
    var table = csvData(spec);
    var lines = [table.columns].concat(table.rows).map(function (row) {
      return row.map(csvCell).join(',');
    });
    // BOM để Excel nhận đúng chữ tiếng Việt (UTF-8).
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var name = slug(spec.title) + '.csv';
    var link = html('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(link);
    link.click();
    link.remove();
    global.setTimeout(function () { URL.revokeObjectURL(link.href); }, 4000);
    if (RF.ui && RF.ui.toast) RF.ui.toast('Đã tải xuống ' + name);
  }

  function buildTable(data, caption, className) {
    var table = html('table', { className: 'data' + (className ? ' ' + className : '') });
    if (caption) table.appendChild(html('caption', { className: 'visually-hidden', text: caption }));
    table.appendChild(
      html('thead', {}, [
        html('tr', {}, data.columns.map(function (column) {
          return html('th', { scope: 'col', text: column });
        }))
      ])
    );
    table.appendChild(
      html('tbody', {}, data.rows.map(function (row) {
        return html('tr', {}, row.map(function (cell, index) {
          return index === 0
            ? html('th', { scope: 'row', text: cell })
            : html('td', { text: cell });
        }));
      }))
    );
    return html('div', { className: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': caption || 'Bảng số liệu' }, [table]);
  }

  /* ------------------------------------------------------------------ */
  /* Nút giải thích thuật ngữ và thẻ biểu đồ                             */
  /* ------------------------------------------------------------------ */

  /** Nút ⓘ mở phần giải thích của thuật ngữ `key` (xem glossary.js); hộp giải thích do app.js quản lý. */
  function termButton(key) {
    var term = RF.glossary && RF.glossary.get(key);
    if (!term) return null;
    var button = html('button', {
      type: 'button', className: 'term-button', 'aria-expanded': 'false',
      'aria-label': 'Giải thích: ' + term.term
    }, [RF.icon('info', 16)]);
    button.addEventListener('click', function (event) {
      event.stopPropagation();
      if (RF.ui && RF.ui.toggleTerm) RF.ui.toggleTerm(button, key);
    });
    return button;
  }

  var RENDERERS = {
    line: renderLine,
    bar: renderBars,
    heatmap: renderHeatmap,
    segmented: renderSegmented
  };

  /**
   * Dựng một thẻ biểu đồ hoàn chỉnh từ `spec`.
   * Trả về `{ node, draw }`; gọi `draw()` mỗi khi chiều rộng hoặc giao diện sáng/tối thay đổi.
   *
   * Thẻ gồm: tiêu đề (kèm nút giải thích thuật ngữ nếu có `spec.term`), công tắc Biểu đồ / Bảng, nút tải
   * CSV, chú giải bấm được để ẩn/hiện chuỗi, vùng vẽ và ghi chú. `spec.id` đặt mã cho thẻ (`chart-<id>`)
   * để ô tìm kiếm và liên kết `#trang/chart-<id>` mở đúng biểu đồ.
   */
  // Dòng nguồn ở chân mỗi biểu đồ: số liệu lấy từ bảng gốc nào (dẫn tới danh mục bảng ở trang
  // Phương pháp), và phần nào là kết quả mô hình thay vì dữ liệu thực tế.
  function sourceLine(spec) {
    if (!spec.source && !spec.sourceText) return null;
    var parts = [html('span', { className: 'chart-source-label', text: 'Nguồn:' }), ' '];
    // Nguồn không phải bảng của dự án (ví dụ tệp người dùng tải lên): ghi bằng chữ, không dẫn link.
    if (spec.sourceText) parts.push(spec.sourceText);
    (spec.source || []).forEach(function (table, index) {
      if (index) parts.push(', ');
      parts.push(html('a', { className: 'chart-source-table', href: '#method/method-data', text: table }));
    });
    if (spec.derived) parts.push(' · ' + spec.derived);
    return html('p', { className: 'chart-source' }, parts);
  }

  function card(spec) {
    var titleId = 'chart-title-' + spec.id;
    var hidden = {};
    var showingTable = false;

    var chartButton = html('button', {
      type: 'button', className: 'tool-button', 'aria-pressed': 'true', title: 'Xem biểu đồ'
    }, [RF.icon('chart', 16), html('span', { className: 'visually-hidden', text: 'Biểu đồ' })]);
    var tableButton = html('button', {
      type: 'button', className: 'tool-button', 'aria-pressed': 'false', title: 'Xem bảng số liệu'
    }, [RF.icon('table', 16), html('span', { text: 'Bảng' })]);
    var downloadButton = html('button', {
      type: 'button', className: 'tool-button', title: 'Tải số liệu (CSV)',
      'aria-label': 'Tải số liệu dạng CSV: ' + spec.title
    }, [RF.icon('download', 16)]);

    var body = html('div', { className: 'chart-body' });
    var legend = null;

    function renderLegend() {
      var next = buildLegend(spec, hidden, function (item, button) {
        var willHide = !hidden[item.name];
        if (willHide && !item.band) {
          // Luôn giữ ít nhất một chuỗi dữ liệu trên biểu đồ.
          var shown = spec.series.filter(function (series) { return !hidden[series.name]; }).length;
          if (shown <= 1) {
            if (RF.ui && RF.ui.toast) RF.ui.toast('Cần giữ ít nhất một chuỗi trên biểu đồ');
            return;
          }
        }
        hidden[item.name] = willHide;
        button.setAttribute('aria-pressed', String(!willHide));
        draw();
      });
      if (legend && next) legend.replaceWith(next);
      legend = next;
    }
    renderLegend();

    var node = html('figure', {
      className: 'card chart-card' + (spec.wide ? ' wide' : ''),
      id: 'chart-' + spec.id,
      'aria-labelledby': titleId
    }, [
      html('div', { className: 'chart-head' }, [
        html('figcaption', { className: 'chart-heading' }, [
          // Tiêu đề và nút ⓘ nằm trong một hàng flex: nút luôn đứng cạnh tiêu đề, không rơi xuống dòng riêng.
          html('div', { className: 'chart-title-row' }, [
            html('h3', { className: 'chart-title', id: titleId, text: spec.title }),
            spec.term ? termButton(spec.term) : null
          ]),
          spec.subtitle ? html('p', { className: 'chart-subtitle', text: spec.subtitle }) : null
        ]),
        html('div', { className: 'chart-tools' }, [
          html('div', { className: 'view-switch', role: 'group', 'aria-label': 'Cách hiển thị' }, [chartButton, tableButton]),
          downloadButton
        ])
      ]),
      legend,
      body,
      spec.note ? html('p', { className: 'chart-note', text: spec.note }) : null,
      sourceLine(spec)
    ]);

    function draw() {
      if (showingTable) return;
      // Chiều ngang thật của khung có thể lẻ (ví dụ 309,6 điểm ảnh) mà clientWidth làm tròn lên 310:
      // vẽ rộng hơn khung thì hình bị thu nhỏ đôi chút theo viewBox. Làm tròn xuống từ số đo chính xác.
      var width = Math.floor(body.getBoundingClientRect().width);
      if (width < 40) return;
      body.replaceChildren();
      RENDERERS[spec.type](body, visibleSpec(spec, hidden), width);
    }

    function setView(table) {
      if (table === showingTable) return;
      showingTable = table;
      chartButton.setAttribute('aria-pressed', String(!table));
      tableButton.setAttribute('aria-pressed', String(table));
      if (legend) legend.hidden = table;
      hideTooltip();
      if (table) body.replaceChildren(buildTable(tableData(spec), spec.title));
      else draw();
    }

    chartButton.addEventListener('click', function () { setView(false); });
    tableButton.addEventListener('click', function () { setView(true); });
    downloadButton.addEventListener('click', function () { downloadCsv(spec); });

    return { node: node, draw: draw };
  }

  RF.charts = {
    card: card,
    sparkline: sparkline,
    buildTable: buildTable,
    termButton: termButton,
    html: html,
    hideTooltip: hideTooltip
  };
})(window);
