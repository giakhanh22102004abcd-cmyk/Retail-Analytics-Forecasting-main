/**
 * Hai trang công cụ dùng thật, chạy hoàn toàn trong trình duyệt (nhóm "Công cụ" trên thanh điều hướng).
 *
 *   1. Lập kế hoạch: chọn kỳ, kịch bản, mức dự phòng và thời gian đặt hàng trước; nhận kế hoạch theo
 *      tháng gồm doanh thu, giá vốn, lợi nhuận gộp, ngân sách nhập hàng và tiền chi nhập hàng từng tháng.
 *      Đầu vào: dự báo của ensemble (forecast.monthly) và sai số theo tháng của ensemble trên dữ liệu kiểm
 *      định mà mô hình chưa thấy (forecast.oof).
 *   2. Dự báo từ dữ liệu của bạn: tải tệp CSV doanh thu theo ngày; trình duyệt kiểm tra dữ liệu, chấm dự
 *      báo rút gọn trên năm cuối so với số cùng ngày năm trước rồi dự báo kỳ tới. Tệp không rời khỏi máy.
 *
 * Phần tính toán nằm trong forecast-core.js; tệp này chỉ dựng giao diện. Trạng thái của từng công cụ được
 * giữ trong bộ nhớ khi chuyển trang, nên quay lại vẫn thấy kết quả vừa làm.
 */
(function (global) {
  'use strict';

  var RF = global.RF;
  var fmt = RF.fmt;
  var core = RF.core;
  var html = RF.charts.html;
  var icon = RF.icon;

  /* ------------------------------------------------------------------ */
  /* Tiện ích giao diện dùng chung                                       */
  /* ------------------------------------------------------------------ */

  var compact = function (value) { return fmt.compact(value); };
  var uid = 0;

  function nextId(prefix) {
    uid += 1;
    return prefix + '-' + uid;
  }

  function sectionHead(title, id, note) {
    return html('div', { className: 'section-head' }, [
      html('h2', { className: 'section-title', id: id, text: title }),
      note ? html('p', { className: 'section-note', text: note }) : null
    ]);
  }

  function section(title, id, note, children) {
    return html('section', { className: 'section', 'aria-labelledby': id }, [sectionHead(title, id, note)].concat(children));
  }

  /** Thay đổi tương đối cho thẻ KPI (mũi tên + chữ; màu chỉ là tín hiệu phụ). */
  function deltaOf(change, versus, upIsGood) {
    var up = change >= 0;
    var amount = fmt.percent(Math.abs(change));
    return {
      direction: up ? 'up' : 'down',
      text: amount,
      label: (up ? 'Tăng ' : 'Giảm ') + amount,
      tone: upIsGood === null ? 'neutral' : up === upIsGood ? 'good' : 'bad',
      versus: versus
    };
  }

  /** Ô nhập có nhãn, gợi ý và chỗ báo lỗi ngay bên dưới (liên kết bằng aria-describedby). */
  function field(label, control, hint, options) {
    var id = control.id || (control.id = nextId('field'));
    var hintNode = hint ? html('p', { className: 'field-hint', id: id + '-hint', text: hint }) : null;
    var errorNode = html('p', { className: 'field-error', id: id + '-error', role: 'alert' });
    errorNode.hidden = true;
    control.setAttribute('aria-describedby', [hintNode ? id + '-hint' : '', id + '-error'].join(' ').trim());
    var node = html('div', { className: 'field' + (options && options.wide ? ' wide' : '') }, [
      html('label', { className: 'field-label', for: id, text: label }),
      options && options.wrap ? options.wrap(control) : control,
      hintNode,
      errorNode
    ]);
    return {
      node: node,
      hint: hintNode,
      setError: function (message) {
        errorNode.hidden = !message;
        errorNode.replaceChildren();
        if (message) errorNode.append(icon('error', 15), html('span', { text: message }));
        if (message) control.setAttribute('aria-invalid', 'true');
        else control.removeAttribute('aria-invalid');
      }
    };
  }

  function select(options, value) {
    var node = html('select', { className: 'select' }, options.map(function (option) {
      var item = html('option', { value: option.value, text: option.label });
      if (option.value === value) item.selected = true;
      return item;
    }));
    return node;
  }

  /** Nhóm nút chọn một (radio) dạng phân đoạn, dùng lại kiểu của bộ lọc. */
  function segmented(legend, name, options, value, onChange, hint) {
    var hintId = hint ? nextId('hint') : null;
    var group = html('fieldset', { className: 'field segmented-field' }, [
      html('legend', { className: 'field-label', text: legend }),
      html('div', { className: 'segmented' }, options.map(function (option) {
        var input = html('input', { type: 'radio', name: name, value: option.value });
        if (hintId) input.setAttribute('aria-describedby', hintId);
        input.checked = option.value === value;
        input.addEventListener('change', function () { onChange(option.value); });
        return html('label', {}, [input, html('span', { text: option.label })]);
      })),
      hint ? html('p', { className: 'field-hint', id: hintId, text: hint }) : null
    ]);
    return group;
  }

  function button(label, iconName, onClick, primary) {
    var node = html('button', { type: 'button', className: primary ? 'button' : 'ghost-button' }, [
      iconName ? icon(iconName, 16) : null,
      html('span', { text: label })
    ]);
    node.addEventListener('click', onClick);
    return node;
  }

  /** Hộp thông báo có biểu tượng; `tone`: info | good | warn | bad. */
  function callout(tone, title, text, extra) {
    var icons = { info: 'info', good: 'check', warn: 'warning', bad: 'error' };
    return html('div', { className: 'callout', 'data-tone': tone }, [
      icon(icons[tone], 18),
      html('div', { className: 'callout-body' }, [
        title ? html('p', { className: 'callout-title', text: title }) : null,
        text ? html('p', { className: 'callout-text', text: text }) : null,
        extra || null
      ])
    ]);
  }

  function noteList(items) {
    return html('ul', { className: 'note-list' }, items.map(function (item) {
      return html('li', {}, typeof item === 'string' ? [item] : item);
    }));
  }

  function panel(title, children) {
    return html('div', { className: 'card panel' }, [html('h3', { className: 'panel-title', text: title })].concat(children));
  }

  function csvCell(value) {
    var text = String(value === null || value === undefined ? '' : value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function rawNumber(value) {
    return fmt.isNumber(value) ? String(Math.round(value * 100) / 100) : '';
  }

  /** Tải một bảng thành tệp CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt). */
  function downloadCsv(name, columns, rows) {
    var lines = [columns].concat(rows).map(function (row) { return row.map(csvCell).join(','); });
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var link = html('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(link);
    link.click();
    link.remove();
    global.setTimeout(function () { URL.revokeObjectURL(link.href); }, 4000);
    if (RF.ui.toast) RF.ui.toast('Đã tải xuống ' + name);
  }

  /** Bảng số liệu có dòng tổng; ô có thể là chuỗi hoặc { text, tone, note }. */
  function dataTable(caption, columns, rows, total) {
    var cell = function (tag, value, scope) {
      var props = scope ? { scope: scope } : {};
      if (value && typeof value === 'object') {
        var node = html(tag, props, [html('span', { text: value.text })]);
        if (value.tone) node.setAttribute('data-tone', value.tone);
        if (value.note) node.appendChild(html('span', { className: 'cell-note', text: value.note }));
        return node;
      }
      props.text = value;
      return html(tag, props);
    };
    var table = html('table', { className: 'data' }, [
      html('caption', { className: 'visually-hidden', text: caption }),
      html('thead', {}, [html('tr', {}, columns.map(function (column) { return html('th', { scope: 'col', text: column }); }))]),
      html('tbody', {}, rows.map(function (row) {
        return html('tr', {}, row.map(function (value, index) {
          return index === 0 ? cell('th', value, 'row') : cell('td', value);
        }));
      })),
      total ? html('tfoot', {}, [html('tr', {}, total.map(function (value, index) {
        return index === 0 ? cell('th', value, 'row') : cell('td', value);
      }))]) : null
    ]);
    return html('div', { className: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': caption }, [table]);
  }

  function chartCard(spec, cards) {
    var card = RF.charts.card(spec);
    cards.push(card);
    return card;
  }

  /** Đưa các thẻ biểu đồ đã nằm trong trang vào danh sách vẽ lại (đổi cỡ cửa sổ, đổi giao diện). */
  function drawCards(cards) {
    cards.forEach(function (card) { RF.ui.registerCard(card); });
  }

  /* ------------------------------------------------------------------ */
  /* Công cụ 1: Lập kế hoạch                                             */
  /* ------------------------------------------------------------------ */

  var PLAN_FOLDS = ['A_2022_primary', 'B_2021_stability'];
  var planState = null;

  function planPage(container, data) {
    var forecast = data.forecast;
    var months = forecast.monthly.filter(function (row) { return row.is_full_month; });
    var errors = core.monthlyErrors(forecast.oof, PLAN_FOLDS, 'Revenue');
    var history = {};
    data.revenue.monthly.forEach(function (row) { history[row.year_month] = row; });
    var monthIndex = {};
    months.forEach(function (row, index) { monthIndex[row.year_month] = index; });

    var scenarios = [
      {
        value: 'low', label: 'Thận trọng', factor: 1 + errors.p10,
        hint: 'Doanh thu thấp hơn dự báo ' + fmt.percent(-errors.p10 * 100) + '. Trong ' + errors.months.length +
          ' tháng đã thử dự báo lại, chỉ ' + errors.below(1 + errors.p10) + ' tháng bán thấp hơn mức này. Dùng làm mức cam kết.'
      },
      {
        value: 'base', label: 'Cơ sở', factor: 1,
        hint: 'Đúng bằng doanh thu dự báo (trang Dự báo). Dùng làm mục tiêu.'
      },
      {
        value: 'high', label: 'Tích cực', factor: 1 + errors.p90,
        hint: 'Doanh thu cao hơn dự báo ' + fmt.percent(errors.p90 * 100) + '. Trong ' + errors.months.length +
          ' tháng đã thử dự báo lại, chỉ ' + (errors.months.length - errors.below(1 + errors.p90)) +
          ' tháng thực tế vượt mức này. Dùng để chuẩn bị hàng và nhân sự khi bán tốt.'
      }
    ];
    var scenarioOf = function (value) { return scenarios.filter(function (s) { return s.value === value; })[0]; };

    if (!planState) {
      var firstYear = months[0].year_month.slice(0, 4);
      var yearMonths = months.filter(function (row) { return row.year_month.slice(0, 4) === firstYear; });
      planState = {
        from: yearMonths[0].year_month,
        to: yearMonths[yearMonths.length - 1].year_month,
        scenario: 'base',
        reserve: '10',
        lead: '1',
        stock: '0'
      };
    }
    var state = planState;
    var cards = [];

    /* ---- Thiết lập ---- */

    var monthOptions = months.map(function (row) { return { value: row.year_month, label: fmt.monthLabel(row.year_month) }; });
    var fromSelect = select(monthOptions, state.from);
    var toSelect = select(monthOptions, state.to);
    var fromField = field('Từ tháng', fromSelect);
    var toField = field('Đến tháng', toSelect);
    var reserveInput = html('input', {
      type: 'number', className: 'input', inputmode: 'decimal', min: '0', max: '50', step: '1', value: state.reserve
    });
    var reserveField = field('Dự phòng nhập hàng', reserveInput, reserveHint(), {
      wrap: function (control) {
        return html('div', { className: 'input-group' }, [control, html('span', { className: 'input-suffix', text: '%', 'aria-hidden': 'true' })]);
      }
    });
    var stockInput = html('input', {
      type: 'number', className: 'input', inputmode: 'decimal', min: '0', step: '1', value: state.stock
    });
    var stockField = field('Hàng tồn đầu kỳ', stockInput,
      'Giá trị hàng đang có trong kho, tính theo giá vốn. Được dùng cho các tháng đầu trước khi nhập thêm. Để 0 nếu không tính.', {
        wrap: function (control) {
          return html('div', { className: 'input-group' }, [control, html('span', { className: 'input-suffix', text: 'triệu đồng', 'aria-hidden': 'true' })]);
        }
      });
    var scenarioHint = html('p', { className: 'field-hint' });

    function reserveHint() {
      var chosen = scenarioOf(state.scenario);
      var high = scenarioOf('high');
      if (chosen.value === 'high') return 'Phần mua thêm để không hết hàng khi bán tốt hơn kế hoạch (0–50%).';
      var cover = (high.factor / chosen.factor - 1) * 100;
      return 'Phần mua thêm để không hết hàng khi bán tốt hơn kế hoạch (0–50%). Đủ hàng cho kịch bản tích cực: khoảng ' +
        fmt.number(Math.ceil(cover)) + '%.';
    }

    var scenarioGroup = segmented('Kịch bản doanh thu', 'plan-scenario', scenarios, state.scenario, function (value) {
      state.scenario = value;
      update();
    });
    scenarioGroup.appendChild(scenarioHint);

    var leadGroup = segmented('Đặt hàng trước khi bán', 'plan-lead', [
      { value: '0', label: 'Cùng tháng' },
      { value: '1', label: '1 tháng' },
      { value: '2', label: '2 tháng' }
    ], state.lead, function (value) {
      state.lead = value;
      update();
    }, 'Tiền nhập hàng phải chi trước tháng bán bao lâu.');

    fromSelect.addEventListener('change', function () { state.from = fromSelect.value; update(); });
    toSelect.addEventListener('change', function () { state.to = toSelect.value; update(); });
    reserveInput.addEventListener('input', function () { state.reserve = reserveInput.value; update(); });
    stockInput.addEventListener('input', function () { state.stock = stockInput.value; update(); });

    var form = html('form', { className: 'card tool-form no-print', 'aria-label': 'Thiết lập kế hoạch' }, [
      html('div', { className: 'tool-form-row' }, [
        html('fieldset', { className: 'field period-field' }, [
          html('legend', { className: 'field-label', text: 'Kỳ kế hoạch' }),
          html('div', { className: 'period' }, [fromField.node, toField.node])
        ]),
        scenarioGroup
      ]),
      html('div', { className: 'tool-form-row columns' }, [reserveField.node, stockField.node, leadGroup])
    ]);
    form.addEventListener('submit', function (event) { event.preventDefault(); });

    /* ---- Kết quả ---- */

    var summaryText = html('p', { className: 'plan-summary-text' });
    var csvButton = button('Tải kế hoạch (CSV)', 'download', function () { exportPlan(); });
    var printButton = button('In kế hoạch', 'print', function () { global.print(); });
    var results = html('div', { className: 'tool-results', 'aria-live': 'polite' });
    var current = null;

    container.appendChild(section('Thiết lập', 'plan-setup', 'Kết quả cập nhật ngay khi bạn đổi lựa chọn', [form]));
    container.appendChild(
      html('section', { className: 'section', 'aria-labelledby': 'plan-result' }, [
        html('div', { className: 'section-head' }, [
          html('h2', { className: 'section-title', id: 'plan-result', text: 'Kế hoạch' }),
          html('div', { className: 'section-actions no-print' }, [csvButton, printButton])
        ]),
        summaryText,
        results
      ])
    );

    function validate() {
      var ok = true;
      fromField.setError('');
      toField.setError('');
      reserveField.setError('');
      stockField.setError('');
      if (monthIndex[state.to] < monthIndex[state.from]) {
        toField.setError('Tháng kết thúc phải bằng hoặc sau tháng bắt đầu.');
        ok = false;
      }
      var reserve = Number(state.reserve);
      if (String(state.reserve).trim() === '' || !isFinite(reserve) || reserve < 0 || reserve > 50) {
        reserveField.setError('Nhập một số từ 0 đến 50.');
        ok = false;
      }
      var stock = stockMillions();
      if (!isFinite(stock) || stock < 0) {
        stockField.setError('Nhập giá trị hàng tồn bằng triệu đồng, từ 0 trở lên.');
        ok = false;
      }
      return ok;
    }

    // Ô trống nghĩa là không tính hàng tồn.
    function stockMillions() {
      var text = String(state.stock).trim();
      return text === '' ? 0 : Number(text);
    }

    function compute() {
      var scenario = scenarioOf(state.scenario);
      var reserve = Number(state.reserve) / 100;
      var lead = Number(state.lead);
      var start = monthIndex[state.from];
      var end = monthIndex[state.to];
      var stock = stockMillions() * 1e6;
      var budgetOf = function (row) {
        return row.revenue * scenario.factor * (row.cogs / row.revenue) * (1 + reserve);
      };
      // Tiền hàng cần có từ tháng đầu kỳ tới tháng xa nhất mà lịch chi tiền cần (cuối kỳ + số tháng đặt trước);
      // hàng tồn đầu kỳ được dùng cho các tháng đầu, phần còn lại mới phải nhập thêm.
      var last = Math.min(end + lead, months.length - 1);
      var needs = months.slice(start, last + 1).map(budgetOf);
      var stocked = core.useStock(needs, stock);
      var rows = months.slice(start, end + 1).map(function (row, offset) {
        var revenue = row.revenue * scenario.factor;
        var cogs = revenue * (row.cogs / row.revenue);
        var lastYear = history[(Number(row.year_month.slice(0, 4)) - 1) + row.year_month.slice(4)];
        return {
          month: row.year_month,
          revenue: revenue,
          low: row.revenue * scenarioOf('low').factor,
          high: row.revenue * scenarioOf('high').factor,
          cogs: cogs,
          profit: revenue - cogs,
          margin: ((revenue - cogs) / revenue) * 100,
          need: needs[offset],
          fromStock: stocked.fromStock[offset],
          budget: stocked.purchase[offset],
          spend: offset + lead < needs.length ? stocked.purchase[offset + lead] : null,
          lastYear: lastYear ? lastYear.revenue : null
        };
      });
      // Hàng bán trong `lead` tháng đầu kỳ phải nhập (và trả tiền) trước khi kỳ bắt đầu.
      var before = rows.slice(0, lead).reduce(function (total, row) { return total + row.budget; }, 0);
      var total = function (key) { return rows.reduce(function (sum, row) { return sum + (row[key] || 0); }, 0); };
      var fromStock = total('fromStock');
      return {
        scenario: scenario, reserve: reserve, lead: lead, rows: rows, before: before,
        stock: stock, fromStock: fromStock, stockLeft: stock - fromStock, need: total('need'),
        revenue: total('revenue'), cogs: total('cogs'), profit: total('profit'), budget: total('budget'),
        spend: rows.every(function (row) { return row.spend !== null; }) ? total('spend') : null,
        lastYear: rows.every(function (row) { return row.lastYear !== null; }) ? total('lastYear') : null
      };
    }

    function periodLabel(plan) {
      var first = plan.rows[0].month;
      var last = plan.rows[plan.rows.length - 1].month;
      return first === last ? fmt.monthLabel(first) : fmt.monthLabel(first) + ' – ' + fmt.monthLabel(last).toLowerCase();
    }

    function leadLabel(lead) {
      return lead === 0 ? 'nhập hàng cùng tháng bán' : 'đặt hàng trước ' + lead + ' tháng';
    }

    function monthBefore(month, count) {
      var year = Number(month.slice(0, 4));
      var index = year * 12 + Number(month.slice(5, 7)) - 1 - count;
      var m = (index % 12) + 1;
      return Math.floor(index / 12) + '-' + (m < 10 ? '0' : '') + m;
    }

    function renderResults(plan) {
      RF.ui.unregisterCards(cards);
      cards = [];
      results.replaceChildren();
      var count = plan.rows.length;
      summaryText.textContent = periodLabel(plan) + ' · kịch bản ' + plan.scenario.label.toLowerCase() + ' · dự phòng ' +
        fmt.number(plan.reserve * 100) + '% · ' + leadLabel(plan.lead) + (plan.stock ? ' · hàng tồn đầu kỳ ' + compact(plan.stock) : '');

      var peak = plan.rows.reduce(function (best, row) { return row.revenue > best.revenue ? row : best; }, plan.rows[0]);
      var kpis = [
        {
          label: 'Doanh thu kế hoạch',
          term: 'revenue',
          value: compact(plan.revenue),
          delta: plan.lastYear ? deltaOf((plan.revenue / plan.lastYear - 1) * 100, 'so với thực tế cùng kỳ năm trước', true) : null,
          note: plan.lastYear ? null : count + ' tháng · chưa có số thực tế cùng kỳ năm trước để so'
        },
        {
          label: 'Lợi nhuận gộp',
          term: 'gross_profit',
          value: compact(plan.profit),
          note: 'Biên gộp ' + fmt.percent((plan.profit / plan.revenue) * 100)
        },
        {
          label: 'Ngân sách nhập hàng',
          term: 'purchase_budget',
          value: compact(plan.budget),
          note: plan.stock
            ? 'Cần ' + compact(plan.need) + ', lấy ' + compact(plan.fromStock) + ' từ hàng tồn' +
              (plan.stockLeft > 0 ? ' · còn dư ' + compact(plan.stockLeft) + ' cuối kỳ' : '')
            : 'Giá vốn ' + compact(plan.cogs) + ' + dự phòng ' + fmt.number(plan.reserve * 100) + '%'
        },
        {
          label: 'Tháng bán cao nhất',
          value: fmt.monthLabel(peak.month),
          note: compact(peak.revenue) + (plan.lead ? ' · nhập hàng từ ' + fmt.monthLabel(monthBefore(peak.month, plan.lead)).toLowerCase() : '')
        }
      ];
      results.appendChild(html('div', { className: 'kpi-grid' }, kpis.map(RF.ui.kpiTile)));

      var losses = plan.rows.filter(function (row) { return row.profit < 0; });
      if (losses.length) {
        results.appendChild(callout('warn',
          losses.length + ' tháng dự kiến lỗ gộp: ' + losses.map(function (row) { return fmt.monthLabel(row.month); }).join(', '),
          'Giá vốn vượt doanh thu ở các tháng này. Xem lại giá bán, mức khuyến mãi và lượng hàng nhập trước khi chốt kế hoạch.'
        ));
      }

      var hasLastYear = plan.rows.some(function (row) { return row.lastYear !== null; });
      var series = [
        { name: 'Doanh thu kế hoạch', color: 'series-1', values: plan.rows.map(function (row) { return row.revenue; }) },
        { name: 'Ngân sách nhập hàng', color: 'series-2', values: plan.rows.map(function (row) { return row.budget; }) }
      ];
      if (hasLastYear) {
        series.push({ name: 'Doanh thu cùng kỳ năm trước', color: 'ink-2', values: plan.rows.map(function (row) { return row.lastYear; }) });
      }
      var chart = chartCard({
        id: 'plan-monthly',
        source: ['sales'],
        derived: 'doanh thu dự báo, điều chỉnh theo kịch bản',
        term: 'scenario',
        type: 'line',
        wide: true,
        height: 300,
        title: 'Doanh thu kế hoạch và ngân sách nhập hàng theo tháng',
        subtitle: 'Vùng tô: doanh thu từ kịch bản thận trọng đến tích cực',
        x: plan.rows.map(function (row) { return row.month; }),
        xKind: 'month',
        xTitle: 'Tháng',
        tooltipTitle: fmt.monthLabel,
        valueFormat: compact,
        series: series,
        bands: [{
          name: 'Doanh thu: thận trọng – tích cực',
          color: 'series-1',
          lower: plan.rows.map(function (row) { return row.low; }),
          upper: plan.rows.map(function (row) { return row.high; })
        }]
      }, cards);
      results.appendChild(chart.node);

      // Cột "Lấy từ hàng tồn" chỉ hiện khi người dùng nhập hàng tồn đầu kỳ.
      var withStock = plan.stock > 0;
      var columns = ['Tháng', 'Doanh thu', 'Giá vốn', 'Lợi nhuận gộp', 'Biên gộp']
        .concat(withStock ? ['Lấy từ hàng tồn'] : [])
        .concat(['Ngân sách nhập hàng', 'Chi nhập hàng trong tháng']);
      var tableRows = plan.rows.map(function (row) {
        return [
          fmt.monthLabel(row.month),
          compact(row.revenue),
          compact(row.cogs),
          { text: compact(row.profit), tone: row.profit < 0 ? 'bad' : null },
          { text: fmt.percent(row.margin), tone: row.profit < 0 ? 'bad' : null, note: row.profit < 0 ? 'lỗ gộp' : null }
        ].concat(withStock ? [compact(row.fromStock)] : []).concat([
          compact(row.budget),
          row.spend === null ? { text: '–', note: 'ngoài kỳ dự báo' } : compact(row.spend)
        ]);
      });
      var totalRow = [
        'Cả kỳ',
        compact(plan.revenue),
        compact(plan.cogs),
        compact(plan.profit),
        fmt.percent((plan.profit / plan.revenue) * 100)
      ].concat(withStock ? [compact(plan.fromStock)] : []).concat([
        compact(plan.budget),
        plan.spend === null ? '–' : compact(plan.spend)
      ]);
      var tableNote = plan.lead
        ? 'Chi nhập hàng trong tháng = ngân sách nhập hàng của tháng bán sau ' + plan.lead + ' tháng. Hàng bán ' +
          (plan.lead === 1 ? fmt.monthLabel(plan.rows[0].month).toLowerCase() : 'trong ' + plan.lead + ' tháng đầu kỳ') +
          (plan.before > 0
            ? ' cần chi trước khi kỳ bắt đầu: ' + compact(plan.before) + '.'
            : ' lấy từ hàng tồn, không phải chi trước khi kỳ bắt đầu.')
        : 'Tiền nhập hàng chi cùng tháng bán, nên chi nhập hàng trong tháng bằng ngân sách nhập hàng.';
      results.appendChild(
        html('div', { className: 'card panel plan-table' }, [
          html('h3', { className: 'panel-title', text: 'Kế hoạch chi tiết theo tháng' }),
          html('p', { className: 'panel-note', text: tableNote }),
          dataTable('Kế hoạch chi tiết theo tháng', columns, tableRows, totalRow)
        ])
      );

      results.appendChild(
        html('div', { className: 'two-col plan-notes' }, [
          panel('Cách đọc kế hoạch', [noteList([
            'Doanh thu: dự báo theo tháng (trang Dự báo), tăng hoặc giảm theo kịch bản bạn chọn.',
            'Giá vốn đi cùng doanh thu theo tỷ lệ giá vốn / doanh thu dự báo của từng tháng.',
            'Ngân sách nhập hàng = giá vốn × (1 + dự phòng), trừ phần lấy từ hàng tồn đầu kỳ (hàng tồn dùng cho các tháng đầu trước): số tiền hàng phải nhập thêm để bán hết kế hoạch.',
            'Lập lại kế hoạch mỗi tháng khi có số thực tế mới (chạy lại quy trình, mở lại trang này).'
          ])]),
          panel('Ba kịch bản nghĩa là gì', [noteList([
            'Dự báo đã được thử lại trên ' + errors.months.length + ' tháng của năm 2021 và 2022, như thể chưa biết trước số thực tế. ' +
              'Mỗi tháng, số thực tế lệch dự báo trung bình ' + fmt.percent(errors.mape * 100) + '.',
            'Thận trọng (−' + fmt.percent(-errors.p10 * 100) + '): hiếm khi bán thấp hơn mức này. Dùng làm số cam kết với ngân hàng, nhà cung cấp.',
            'Tích cực (+' + fmt.percent(errors.p90 * 100) + '): hiếm khi bán vượt mức này. Dùng để chuẩn bị hàng, kho và nhân sự cho tháng bán tốt.'
          ])])
        ])
      );

      // Lưu ý viết cho người lập kế hoạch: chỗ nào cần tự điều chỉnh. Đánh giá kỹ thuật nằm trong tài liệu dự án.
      var cautions = [
        'Ngân sách nhập hàng chưa tính hàng khách trả lại được bán lại và hạn thanh toán với nhà cung cấp.' +
          (plan.stock ? '' : ' Nếu kho đang còn hàng, nhập giá trị hàng tồn ở phần Thiết lập để trừ vào ngân sách.'),
        'Biên lợi nhuận mỗi tháng giữ như dự báo ở cả ba kịch bản. Nếu bán vượt kế hoạch nhờ giảm giá sâu hơn, lãi thực tế sẽ thấp hơn số trên bảng.'
      ];
      if (losses.length) {
        cautions.push('Tháng lỗ gộp xuất hiện vì dự báo giả định các đợt giảm giá sâu của những năm trước lặp lại đúng lịch. ' +
          'Nếu năm nay không chạy chương trình như vậy, hãy xem lại số của ' + (losses.length > 1 ? 'các tháng đó.' : 'tháng đó.'));
      }
      if (errors.p50 > 0) {
        cautions.push('Khi thử lại năm 2021–2022, số thực tế thường nhỉnh hơn dự báo khoảng ' +
          fmt.percent(errors.p50 * 100) + ', nên kịch bản cơ sở hơi thận trọng.');
      }
      if (months.length > 12) {
        cautions.push('Số kế hoạch đáng tin nhất cho 12 tháng đầu (đến ' + fmt.monthLabel(months[11].year_month).toLowerCase() +
          '); các tháng sau chỉ nên xem là tham khảo.');
      }
      results.appendChild(panel('Lưu ý khi dùng', [noteList(cautions)]));

      drawCards(cards);
    }

    function exportPlan() {
      if (!current) return;
      var plan = current;
      var name = 'ke-hoach-' + plan.rows[0].month + '-den-' + plan.rows[plan.rows.length - 1].month + '-' +
        { low: 'than-trong', base: 'co-so', high: 'tich-cuc' }[plan.scenario.value] + '.csv';
      downloadCsv(name, [
        'Tháng', 'Doanh thu kế hoạch', 'Doanh thu thận trọng', 'Doanh thu tích cực', 'Giá vốn', 'Lợi nhuận gộp',
        'Biên gộp (%)', 'Hàng cần có', 'Lấy từ hàng tồn', 'Ngân sách nhập hàng', 'Chi nhập hàng trong tháng',
        'Doanh thu thực tế cùng kỳ năm trước'
      ], plan.rows.map(function (row) {
        return [row.month, rawNumber(row.revenue), rawNumber(row.low), rawNumber(row.high), rawNumber(row.cogs),
          rawNumber(row.profit), rawNumber(row.margin), rawNumber(row.need), rawNumber(row.fromStock), rawNumber(row.budget),
          rawNumber(row.spend), rawNumber(row.lastYear)];
      }));
    }

    function update() {
      scenarioHint.textContent = scenarioOf(state.scenario).hint;
      reserveField.hint.textContent = reserveHint();
      var ok = validate();
      csvButton.disabled = !ok;
      printButton.disabled = !ok;
      results.classList.toggle('is-stale', !ok);
      if (!ok) {
        results.setAttribute('aria-hidden', 'true');
        return;
      }
      results.removeAttribute('aria-hidden');
      current = compute();
      renderResults(current);
    }

    update();
  }

  /* ------------------------------------------------------------------ */
  /* Công cụ 2: Dự báo từ dữ liệu của bạn                                */
  /* ------------------------------------------------------------------ */

  var MAX_BYTES = 30 * 1024 * 1024;
  var ownState = { fileName: null, table: null, mapping: null, months: '12', target: 'revenue' };

  /** Tệp mẫu: doanh thu và giá vốn thực tế theo ngày 2021–2022 của dự án (lấy từ dữ liệu kiểm định). */
  function sampleCsv(data) {
    var oof = data.forecast.oof;
    var lines = ['Date,Revenue,COGS'];
    ['B_2021_stability', 'A_2022_primary'].forEach(function (key) {
      var fold = oof[key];
      fold.date.forEach(function (date, index) {
        lines.push(date + ',' + fold.Revenue.actual[index] + ',' + fold.COGS.actual[index]);
      });
    });
    return lines.join('\r\n');
  }

  var SAMPLE_NAME = 'mau-doanh-thu-theo-ngay-2021-2022.csv';

  function decodeFile(buffer) {
    var bytes = new Uint8Array(buffer);
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      throw new Error('Đây là tệp Excel hoặc tệp nén, không phải CSV. Trong Excel chọn Tệp → Lưu thành → "CSV UTF-8" rồi tải lại.');
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
      // Tệp CSV do Excel cũ lưu thường dùng bảng mã Windows cho tiếng Việt.
      return new TextDecoder('windows-1258').decode(bytes);
    }
  }

  function ownDataPage(container, data) {
    var state = ownState;
    var cards = [];

    /* ---- Bước 1: chọn tệp ---- */

    var input = html('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', className: 'visually-hidden', id: 'own-file' });
    var dropTitle = html('span', { className: 'dropzone-title', text: 'Kéo thả tệp CSV vào đây' });
    var dropHint = html('span', { className: 'dropzone-hint', text: 'hoặc bấm để chọn tệp trên máy · tối đa 30 MB' });
    var dropzone = html('label', { className: 'dropzone', for: 'own-file' }, [
      icon('upload', 22),
      html('span', { className: 'dropzone-text' }, [dropTitle, dropHint]),
      input
    ]);
    var fileError = html('p', { className: 'field-error', role: 'alert' });
    fileError.hidden = true;
    var fileChip = html('div', { className: 'file-chip' });
    fileChip.hidden = true;

    var sampleButton = button('Dùng dữ liệu mẫu', 'file', function () {
      loadText(sampleCsv(data), SAMPLE_NAME);
    });
    var templateButton = button('Tải tệp mẫu', 'download', function () {
      var text = sampleCsv(data);
      var blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
      var link = html('a', { href: URL.createObjectURL(blob), download: SAMPLE_NAME });
      document.body.appendChild(link);
      link.click();
      link.remove();
      global.setTimeout(function () { URL.revokeObjectURL(link.href); }, 4000);
      RF.ui.toast('Đã tải xuống ' + SAMPLE_NAME);
    });

    var formatTable = dataTable('Ví dụ định dạng tệp', ['Date', 'Revenue', 'COGS'], [
      ['2022-12-30', '2.931.205', '2.512.887'],
      ['2022-12-31', '3.104.560', '2.660.012']
    ]);

    var upload = html('div', { className: 'card upload-card' }, [
      html('div', { className: 'upload-main' }, [dropzone, fileError, fileChip]),
      html('div', { className: 'upload-aside' }, [
        html('h3', { className: 'panel-title', text: 'Tệp cần có' }),
        noteList([
          'Một cột ngày (2022-12-31 hoặc 31/12/2022) và một cột doanh thu; cột giá vốn nếu có.',
          'Mỗi dòng một ngày, hoặc mỗi dòng một đơn hàng: các dòng cùng ngày được cộng dồn.',
          'Ít nhất 2 năm liên tục: một năm để học nhịp bán theo mùa, một năm để thử dự báo lại.'
        ]),
        formatTable,
        html('div', { className: 'upload-actions' }, [sampleButton, templateButton]),
        html('p', { className: 'privacy-note' }, [
          icon('lock', 15),
          html('span', { text: 'Tệp được đọc ngay trong trình duyệt của bạn, không gửi lên máy chủ nào.' })
        ])
      ])
    ]);

    /* ---- Bước 2 và 3: kiểm tra và kết quả ---- */

    var checkSection = html('section', { className: 'section', 'aria-labelledby': 'own-check' });
    var resultSection = html('section', { className: 'section tool-results', 'aria-labelledby': 'own-result', 'aria-live': 'polite' });
    checkSection.hidden = true;
    resultSection.hidden = true;

    container.appendChild(section('1. Chọn tệp dữ liệu', 'own-file-title', 'Chỉ cần ngày và doanh thu theo ngày', [upload]));
    container.appendChild(checkSection);
    container.appendChild(resultSection);

    function setFileError(message) {
      fileError.hidden = !message;
      fileError.replaceChildren();
      if (message) fileError.append(icon('error', 15), html('span', { text: message }));
    }

    function setBusy(busy, label) {
      dropzone.classList.toggle('is-busy', busy);
      dropzone.setAttribute('aria-busy', String(busy));
      dropTitle.textContent = busy ? label : 'Kéo thả tệp CSV vào đây';
      dropHint.textContent = busy ? 'Thường chỉ mất một giây' : 'hoặc bấm để chọn tệp trên máy · tối đa 30 MB';
      input.disabled = busy;
    }

    function readFile(file) {
      if (!file) return;
      setFileError('');
      if (file.size > MAX_BYTES) {
        setFileError('Tệp nặng ' + fmt.number(file.size / 1048576, 1) + ' MB, vượt giới hạn 30 MB. Hãy cộng dồn theo ngày trước (mỗi ngày một dòng) rồi tải lại.');
        return;
      }
      setBusy(true, 'Đang đọc ' + file.name + '…');
      file.arrayBuffer().then(function (buffer) {
        var text = decodeFile(buffer);
        // Nhường một khung hình để trạng thái "đang đọc" kịp hiện trước khi tách tệp lớn.
        global.setTimeout(function () {
          setBusy(false);
          loadText(text, file.name);
        }, 30);
      }).catch(function (error) {
        setBusy(false);
        setFileError(error && error.message ? error.message : 'Không đọc được tệp này.');
      });
    }

    function loadText(text, name) {
      setFileError('');
      var table = core.parseCsv(text);
      if (table.header.length < 2) {
        setFileError('Tệp chỉ có ' + table.header.length + ' cột. Cần ít nhất một cột ngày và một cột doanh thu, ngăn cách bằng dấu phẩy, chấm phẩy hoặc tab.');
        return;
      }
      state.fileName = name;
      state.table = table;
      state.mapping = core.guessColumns(table);
      state.target = 'revenue';
      renderAll(true);
    }

    input.addEventListener('change', function () {
      readFile(input.files && input.files[0]);
      input.value = '';
    });
    ['dragenter', 'dragover'].forEach(function (type) {
      dropzone.addEventListener(type, function (event) {
        event.preventDefault();
        dropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (type) {
      dropzone.addEventListener(type, function (event) {
        event.preventDefault();
        dropzone.classList.remove('is-dragover');
      });
    });
    dropzone.addEventListener('drop', function (event) {
      var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      readFile(file);
    });

    function renderChip() {
      fileChip.hidden = !state.table;
      if (!state.table) return;
      var change = html('label', { className: 'ghost-button small', for: 'own-file', text: 'Đổi tệp' });
      fileChip.replaceChildren(
        icon('file', 18),
        html('span', { className: 'file-chip-text' }, [
          html('span', { className: 'file-chip-name', text: state.fileName }),
          html('span', { className: 'file-chip-meta', text: fmt.number(state.table.rows.length) + ' dòng · ' + state.table.header.length + ' cột' })
        ]),
        change
      );
    }

    function columnSelect(label, key, optional) {
      var options = (optional ? [{ value: '-1', label: '— Không có —' }] : [{ value: '-1', label: '— Chọn cột —' }])
        .concat(state.table.header.map(function (name, index) { return { value: String(index), label: name || 'Cột ' + (index + 1) }; }));
      var control = select(options, String(state.mapping[key]));
      control.addEventListener('change', function () {
        state.mapping[key] = Number(control.value);
        state.target = 'revenue';
        renderAll(false);
      });
      return field(label, control).node;
    }

    function checkItem(tone, text) {
      var icons = { good: 'check', warn: 'warning', bad: 'error', info: 'info' };
      var words = { good: 'Đạt', warn: 'Lưu ý', bad: 'Lỗi', info: 'Thông tin' };
      return html('li', { className: 'check', 'data-tone': tone }, [
        icon(icons[tone], 17),
        html('span', { className: 'visually-hidden', text: words[tone] + ': ' }),
        html('span', { text: text })
      ]);
    }

    function renderCheck(series) {
      var items = [];
      if (series.first !== null) {
        items.push(checkItem('good', 'Đọc được ' + fmt.number(series.days.length) + ' ngày có số liệu, từ ' +
          fmt.shortDate(core.isoDate(series.first)) + ' đến ' + fmt.shortDate(core.isoDate(series.last)) +
          (series.cogs ? ', có cả doanh thu và giá vốn.' : ', chỉ có doanh thu.')));
      }
      series.errors.forEach(function (text) { items.push(checkItem('bad', text)); });
      series.warnings.forEach(function (text) { items.push(checkItem('warn', text)); });
      series.notes.forEach(function (text) { items.push(checkItem('info', text)); });

      var horizon = segmented('Dự báo cho', 'own-months', [
        { value: '3', label: '3 tháng' },
        { value: '6', label: '6 tháng' },
        { value: '12', label: '12 tháng' }
      ], state.months, function (value) {
        state.months = value;
        renderResults(series);
      }, 'Tính từ ngày sau ngày cuối của tệp.');

      checkSection.replaceChildren(
        sectionHead('2. Kiểm tra dữ liệu', 'own-check', 'Đổi cột nếu công cụ đoán sai'),
        html('div', { className: 'card tool-form' }, [
          html('div', { className: 'tool-form-row columns' }, [
            columnSelect('Cột ngày', 'date'),
            columnSelect('Cột doanh thu', 'revenue'),
            columnSelect('Cột giá vốn (không bắt buộc)', 'cogs', true)
          ]),
          html('ul', { className: 'check-list', 'aria-label': 'Kết quả kiểm tra dữ liệu' }, items),
          series.ok ? html('div', { className: 'tool-form-row' }, [horizon]) : null
        ])
      );
      checkSection.hidden = false;
    }

    function renderAll(scroll) {
      renderChip();
      var series = core.readSeries(state.table, state.mapping);
      renderCheck(series);
      renderResults(series);
      if (scroll) checkSection.scrollIntoView({ block: 'start', behavior: 'auto' });
    }

    function renderResults(series) {
      RF.ui.unregisterCards(cards);
      cards = [];
      if (!series.ok) {
        resultSection.hidden = true;
        resultSection.replaceChildren();
        return;
      }
      var months = Number(state.months);
      var outputs = { revenue: core.forecastSeries(series, series.revenue, months) };
      if (series.cogs) outputs.cogs = core.forecastSeries(series, series.cogs, months);
      if (!outputs[state.target]) state.target = 'revenue';
      var target = state.target;
      var names = { revenue: 'Doanh thu', cogs: 'Giá vốn' };
      var name = names[target];
      var values = target === 'revenue' ? series.revenue : series.cogs;
      var out = outputs[target];
      var check = out.check;

      var children = [sectionHead('3. Kết quả', 'own-result', 'Dự báo ' + months + ' tháng tới')];

      if (series.cogs) {
        children.push(html('div', { className: 'card filter-bar' }, [
          segmented('Chỉ tiêu', 'own-target', [
            { value: 'revenue', label: 'Doanh thu' },
            { value: 'cogs', label: 'Giá vốn' }
          ], target, function (value) {
            state.target = value;
            renderResults(series);
          })
        ]));
      }

      // Kết luận trước: có nên dùng dự báo này không, nói bằng ngôn ngữ thường ngày. Mức tin cậy đo bằng cách
      // thử dự báo lại 12 tháng gần nhất như chưa biết trước, rồi đặt cạnh số thực tế.
      var period = fmt.shortDate(core.isoDate(check.start)) + ' – ' + fmt.shortDate(core.isoDate(check.end));
      var tried = 'Thử dự báo lại ' + check.monthCount + ' tháng gần nhất (' + period + ') như chưa biết trước: tổng mỗi tháng lệch thực tế trung bình ' +
        fmt.percent(check.monthMape * 100);
      var verdict;
      if (check.skill >= 5) {
        verdict = callout('good', 'Mức tin cậy: tốt',
          tried + '. Tính từng ngày, dự báo sát thực tế hơn việc lấy luôn số năm trước. Dùng được làm số kế hoạch.');
      } else if (check.skill >= 0) {
        verdict = callout('info', 'Mức tin cậy: trung bình',
          tried + '. Tính từng ngày, dự báo chỉ sát hơn số năm trước một chút. Nên dùng tham khảo cùng với số năm trước.');
      } else {
        verdict = callout('bad', 'Mức tin cậy: thấp',
          tried + '. Tính từng ngày, dự báo còn kém việc lấy luôn số năm trước. Nên dùng số năm trước làm kế hoạch, hoặc bổ sung thêm dữ liệu.');
      }
      children.push(verdict);

      // So với cùng kỳ năm trước: tổng thực tế của đúng các ngày đó, lùi một năm.
      var lookup = {};
      series.days.forEach(function (day, index) { lookup[day] = values[index]; });
      var lastYear = 0;
      var covered = 0;
      out.days.forEach(function (day) {
        var value = lookup[core.shiftYears(day, 1)];
        if (value !== undefined) {
          lastYear += value;
          covered += 1;
        }
      });
      var total = out.value.reduce(function (sum, value) { return sum + value; }, 0);
      var fullMonths = out.monthly.filter(function (row) { return row.full; });
      function peakTile(label, direction) {
        var pick = fullMonths.reduce(function (best, row) {
          return !best || (row.value - best.value) * direction > 0 ? row : best;
        }, null);
        return pick
          ? { label: label, value: fmt.monthLabel(pick.month), note: compact(pick.value) + ' · trong ' + fullMonths.length + ' tháng dự báo trọn' }
          : { label: label, value: '–', note: 'Chưa có tháng dự báo trọn' };
      }
      var comparable = covered === out.days.length && lastYear > 0;
      children.push(html('div', { className: 'kpi-grid' }, [
        {
          label: name + ' dự báo',
          value: compact(total),
          delta: comparable ? deltaOf((total / lastYear - 1) * 100, 'so với cùng kỳ năm trước', target === 'revenue' ? true : null) : null,
          note: fmt.shortDate(core.isoDate(out.start)) + ' – ' + fmt.shortDate(core.isoDate(out.end))
        },
        peakTile('Tháng cao nhất', 1),
        peakTile('Tháng thấp nhất', -1),
        {
          label: 'Lệch trung bình mỗi tháng',
          value: '±' + fmt.percent(check.monthMape * 100),
          note: 'Khi thử dự báo lại ' + check.monthCount + ' tháng gần nhất'
        }
      ].map(RF.ui.kpiTile)));

      // Biểu đồ 1: 24 tháng gần nhất và các tháng dự báo, kèm khoảng 80%.
      var historyMonths = core.monthlyTotals(series.days, values);
      var boundary = core.yearMonth(series.last);
      var forecastMonths = out.monthly.map(function (row) { return Object.assign({}, row); });
      var mergeNote = null;
      if (forecastMonths.length && forecastMonths[0].month === boundary) {
        // Tháng đang dở: cộng phần thực tế đã có vào tháng dự báo đầu tiên để cột tháng đủ ngày.
        var partial = historyMonths.pop();
        forecastMonths[0].value += partial.value;
        if (forecastMonths[0].lower !== null) {
          forecastMonths[0].lower += partial.value;
          forecastMonths[0].upper += partial.value;
        }
        mergeNote = fmt.monthLabel(boundary) + ' gồm ' + partial.days + ' ngày thực tế và ' + forecastMonths[0].days + ' ngày dự báo.';
      }
      historyMonths = historyMonths.slice(-24);
      var x = historyMonths.map(function (row) { return row.month; }).concat(forecastMonths.map(function (row) { return row.month; }));
      var blanks = function (count) { return new Array(count).fill(null); };
      var monthlyChart = chartCard({
        id: 'own-forecast',
        sourceText: 'tệp ' + state.fileName,
        term: 'interval',
        derived: 'phần dự báo tính ngay trong trình duyệt',
        type: 'line',
        wide: true,
        height: 300,
        title: name + ' theo tháng: thực tế và dự báo',
        subtitle: 'Tổng theo tháng · vùng tô là mức dao động thường gặp',
        x: x,
        xKind: 'month',
        xTitle: 'Tháng',
        tooltipTitle: fmt.monthLabel,
        valueFormat: compact,
        marker: { index: historyMonths.length, label: 'Bắt đầu dự báo' },
        series: [
          { name: 'Thực tế', color: 'series-1', values: historyMonths.map(function (row) { return row.value; }).concat(blanks(forecastMonths.length)) },
          { name: 'Dự báo', color: 'series-2', values: blanks(historyMonths.length).concat(forecastMonths.map(function (row) { return row.value; })) }
        ],
        bands: [{
          name: 'Khoảng 80%',
          color: 'series-2',
          lower: blanks(historyMonths.length).concat(forecastMonths.map(function (row) { return row.lower; })),
          upper: blanks(historyMonths.length).concat(forecastMonths.map(function (row) { return row.upper; }))
        }],
        note: [mergeNote, check.monthlySpread === null ? null
          : 'Vùng tô: khi thử dự báo lại, 8/10 tháng có số thực tế nằm trong khoảng ±' + fmt.percent(check.monthlySpread * 100) + ' quanh dự báo.']
          .filter(Boolean).join(' ')
      }, cards);

      // Biểu đồ 2: thử dự báo lại 12 tháng gần nhất (học trên dữ liệu cũ hơn) và đặt cạnh số thực tế.
      var testMonths = check.months.filter(function (row) { return row.full; });
      var backtestChart = chartCard({
        id: 'own-backtest',
        sourceText: 'tệp ' + state.fileName,
        derived: 'dự báo thử, làm như chưa biết số các tháng này',
        type: 'line',
        height: 280,
        title: 'Thử dự báo lại ' + testMonths.length + ' tháng gần nhất',
        subtitle: 'Dự báo chỉ dùng dữ liệu đến ' + fmt.shortDate(core.isoDate(check.trainEnd)) + ', đặt cạnh số thực tế',
        x: testMonths.map(function (row) { return row.month; }),
        xKind: 'month',
        xTitle: 'Tháng',
        tooltipTitle: fmt.monthLabel,
        valueFormat: compact,
        series: [
          { name: 'Thực tế', color: 'series-1', values: testMonths.map(function (row) { return row.actual; }) },
          { name: 'Dự báo thử', color: 'series-2', values: testMonths.map(function (row) { return row.predicted; }) }
        ]
      }, cards);

      // Bảng theo tháng: con số để chép vào kế hoạch, kèm mức thấp và cao.
      var sumOf = function (rows, key) {
        return rows.some(function (row) { return row[key] === null; }) ? null
          : rows.reduce(function (acc, row) { return acc + row[key]; }, 0);
      };
      var cell = function (value) { return value === null ? '–' : compact(value); };
      var monthTable = panel(name + ' dự báo theo tháng', [
        html('p', { className: 'panel-note', text: 'Thấp và cao: mức dao động thường gặp (8/10 tháng nằm trong khoảng này).' }),
        dataTable(name + ' dự báo theo tháng', ['Tháng', 'Dự báo', 'Thấp', 'Cao'], forecastMonths.map(function (row) {
          return [fmt.monthLabel(row.month), cell(row.value), cell(row.lower), cell(row.upper)];
        }), ['Tổng', cell(sumOf(forecastMonths, 'value')), cell(sumOf(forecastMonths, 'lower')), cell(sumOf(forecastMonths, 'upper'))])
      ]);

      children.push(html('div', { className: 'chart-grid' }, [monthlyChart.node, backtestChart.node, monthTable]));

      var downloadButton = button('Tải dự báo theo ngày (CSV)', 'download', function () {
        var columns = ['Ngày'];
        var keys = Object.keys(outputs);
        keys.forEach(function (key) {
          var label = names[key];
          columns.push(label + ' dự báo', label + ' mức thấp', label + ' mức cao');
        });
        var rows = out.days.map(function (day, index) {
          var row = [core.isoDate(day)];
          keys.forEach(function (key) {
            var o = outputs[key];
            row.push(rawNumber(o.value[index]), rawNumber(o.lower[index]), rawNumber(o.upper[index]));
          });
          return row;
        });
        var base = String(state.fileName).replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').slice(0, 40) || 'du-lieu';
        downloadCsv('du-bao-' + base + '.csv', columns, rows);
      }, true);

      children.push(html('div', { className: 'result-actions' }, [
        downloadButton,
        html('p', { className: 'section-note', text: 'Mỗi ngày một dòng: dự báo, mức thấp và mức cao của ' + Object.keys(outputs).map(function (key) { return names[key].toLowerCase(); }).join(' và ') + '. Mở bằng Excel hoặc Google Sheets.' })
      ]));

      children.push(panel('Lưu ý khi dùng', [noteList([
        'Dự báo dựa trên nhịp bán của những năm trước: mùa vụ, thứ trong tuần, ngày lễ, Tết. Nếu sắp có việc mới như khuyến mãi lớn, tăng giá, ' +
          'mở thêm cửa hàng hay ngừng một nhóm hàng, hãy tự cộng hoặc trừ phần ảnh hưởng đó.',
        'Lập kế hoạch theo cả mức thấp và mức cao, không chỉ con số dự báo: mức thấp để cam kết chi phí, mức cao để chuẩn bị hàng.',
        'Cập nhật tệp mỗi tháng khi có số mới. Dự báo gần (1–3 tháng) thường sát hơn dự báo xa.'
      ])]));

      resultSection.replaceChildren.apply(resultSection, children);
      resultSection.hidden = false;
      drawCards(cards);
    }

    if (state.table) renderAll(false);
  }

  /* ------------------------------------------------------------------ */
  /* Đăng ký trang (trước nhóm Tài liệu trên thanh điều hướng)           */
  /* ------------------------------------------------------------------ */

  var TOOL_PAGES = [
    {
      id: 'plan',
      nav: 'Lập kế hoạch',
      icon: 'plan',
      group: 'Công cụ',
      title: 'Lập kế hoạch doanh thu và nhập hàng',
      lead: 'Chọn kỳ, kịch bản và mức dự phòng; nhận ngay kế hoạch từng tháng: doanh thu, giá vốn, lợi nhuận gộp, ' +
        'tiền nhập hàng cần có và tháng nào phải chi. Tải về CSV để đưa vào Excel, hoặc in ra để trình bày.',
      render: planPage
    },
    {
      id: 'own-data',
      nav: 'Dự báo dữ liệu riêng',
      icon: 'upload',
      group: 'Công cụ',
      title: 'Dự báo từ dữ liệu bán hàng của bạn',
      lead: 'Chọn tệp CSV doanh thu theo ngày của bạn. Công cụ kiểm tra tệp, cho biết dự báo đáng tin tới đâu ' +
        'rồi dự báo 3–12 tháng tới, tải về được bằng Excel. Tệp không rời khỏi máy bạn.',
      render: ownDataPage
    }
  ];

  var docsIndex = RF.pages.map(function (page) { return page.group; }).indexOf('Tài liệu');
  Array.prototype.splice.apply(RF.pages, [docsIndex < 0 ? RF.pages.length : docsIndex, 0].concat(TOOL_PAGES));
})(window);
