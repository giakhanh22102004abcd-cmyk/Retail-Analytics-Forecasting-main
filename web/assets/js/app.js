/**
 * Khung ứng dụng: giao diện sáng/tối, điều hướng theo tab và dựng trang.
 *
 * Luồng xử lý: `RF.pages` (định nghĩa trang) + `window.DASHBOARD_DATA` (dữ liệu do pipeline sinh ra)
 * → thẻ KPI, thẻ biểu đồ và nhận định trong vùng <main>. Trang được chọn qua phần hash của URL
 * (ví dụ `index.html#forecast`) nên có thể đánh dấu và chia sẻ từng trang.
 */
(function (global) {
  'use strict';

  var RF = global.RF;
  var html = RF.charts.html;
  var data = global.DASHBOARD_DATA;
  var root = document.documentElement;
  var main = document.getElementById('page');
  var tabList = document.getElementById('tabs');

  var THEME_KEY = 'rf-theme';
  var activeCards = [];
  var pageState = {};
  var currentPage = null;

  /* ------------------------------------------------------------------ */
  /* Giao diện sáng / tối                                                */
  /* ------------------------------------------------------------------ */

  var SUN_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/></svg>';
  var MOON_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z"/></svg>';

  function activeTheme() {
    return getComputedStyle(root).getPropertyValue('--theme').trim() === 'dark' ? 'dark' : 'light';
  }

  function redraw() {
    RF.charts.hideTooltip();
    activeCards.forEach(function (card) { card.draw(); });
  }

  function setupTheme() {
    var button = document.getElementById('theme-toggle');
    var icon = html('span', { style: 'display:inline-flex' });
    var label = html('span', { className: 'theme-label' });
    button.replaceChildren(icon, label);

    function refresh() {
      var next = activeTheme() === 'dark' ? 'sáng' : 'tối';
      icon.innerHTML = activeTheme() === 'dark' ? SUN_ICON : MOON_ICON; // hằng số tĩnh
      label.textContent = 'Giao diện ' + next;
      button.setAttribute('aria-label', 'Chuyển sang giao diện ' + next);
    }

    button.addEventListener('click', function () {
      var next = activeTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        global.localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        /* Trình duyệt chặn lưu trữ (chế độ riêng tư, file://): lựa chọn chỉ giữ trong phiên. */
      }
      refresh();
      redraw();
    });

    // Khi người dùng chưa chọn thủ công, giao diện đi theo thiết lập của hệ điều hành.
    if (global.matchMedia) {
      var query = global.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () { refresh(); redraw(); };
      if (query.addEventListener) query.addEventListener('change', onChange);
      else if (query.addListener) query.addListener(onChange);
    }
    refresh();
  }

  /* ------------------------------------------------------------------ */
  /* Thành phần của trang                                                */
  /* ------------------------------------------------------------------ */

  function kpiTile(kpi) {
    var children = [
      html('div', { className: 'kpi-label', text: kpi.label }),
      html('div', { className: 'kpi-main' }, [
        html('div', { className: 'kpi-value', text: kpi.value }),
        kpi.spark ? RF.charts.sparkline(kpi.spark.values, kpi.spark.label) : null
      ])
    ];
    if (kpi.delta) {
      children.push(
        html('div', { className: 'kpi-delta' }, [
          // Hướng thay đổi được nói bằng mũi tên và bằng chữ, màu chỉ là tín hiệu phụ.
          html('span', { className: 'delta', 'data-tone': kpi.delta.tone }, [
            html('span', { 'aria-hidden': 'true', text: kpi.delta.text }),
            html('span', { className: 'visually-hidden', text: kpi.delta.label })
          ]),
          html('span', { className: 'kpi-note', text: kpi.delta.versus })
        ])
      );
    }
    if (kpi.note) children.push(html('div', { className: 'kpi-note', text: kpi.note }));
    return html('div', { className: 'card kpi' }, children);
  }

  function filterRow(filters, onChange) {
    var form = html('form', { className: 'filter-row', 'aria-label': 'Bộ lọc của trang' },
      filters.map(function (filter) {
        return html('fieldset', { className: 'filter' }, [
          html('legend', { text: filter.legend }),
          html('div', { className: 'segmented' }, filter.options.map(function (option) {
            var input = html('input', { type: 'radio', name: 'filter-' + filter.id, value: option.value });
            input.checked = option.value === filter.value;
            input.addEventListener('change', function () { onChange(filter.id, option.value); });
            return html('label', {}, [input, html('span', { text: option.label })]);
          }))
        ]);
      })
    );
    form.addEventListener('submit', function (event) { event.preventDefault(); });
    return form;
  }

  var LEVELS = {
    descriptive: {
      label: 'Mô tả',
      icon: '<path d="M2.5 13.5h11M4.5 11V8M8 11V4M11.5 11V6.5"/>'
    },
    diagnostic: {
      label: 'Chẩn đoán',
      icon: '<circle cx="7" cy="7" r="4"/><path d="M10 10l3.5 3.5"/>'
    },
    predictive: {
      label: 'Dự báo',
      icon: '<path d="M2 11.5l4-4 2.5 2.5L14 4.5M10.5 4.5H14V8"/>'
    },
    prescriptive: {
      label: 'Đề xuất',
      icon: '<path d="M3 8.5l3.2 3.2L13 4.8"/>'
    }
  };

  function insightCard(insight) {
    var level = LEVELS[insight.level] || { label: insight.level, icon: '' };
    var badge = html('span', { className: 'insight-level' });
    badge.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + level.icon + '</svg>'; // hằng số tĩnh
    badge.appendChild(html('span', { text: level.label }));
    return html('article', { className: 'card insight' }, [
      badge,
      html('h3', { className: 'insight-title', text: insight.title }),
      html('p', { className: 'insight-text', text: insight.text })
    ]);
  }

  /* ------------------------------------------------------------------ */
  /* Dựng trang                                                          */
  /* ------------------------------------------------------------------ */

  function renderContent(page, container) {
    activeCards = [];
    container.replaceChildren();
    var built = page.build(data, pageState[page.id]);

    container.appendChild(
      html('section', { className: 'kpi-grid', 'aria-label': 'Chỉ số chính' }, built.kpis.map(kpiTile))
    );

    var grid = html('section', { className: 'chart-grid', 'aria-label': 'Biểu đồ' });
    built.charts.forEach(function (spec) {
      var card = RF.charts.card(spec);
      activeCards.push(card);
      grid.appendChild(card.node);
    });
    container.appendChild(grid);

    // Biểu đồ đo chiều rộng thật của thẻ nên chỉ vẽ sau khi thẻ đã nằm trong trang.
    activeCards.forEach(function (card) { card.draw(); });
  }

  function renderPage(page) {
    currentPage = page;
    activeCards = [];
    RF.charts.hideTooltip();
    main.replaceChildren();
    main.setAttribute('aria-labelledby', 'tab-' + page.id);
    document.title = page.tab + ' · Fashion Retail Forecasting';

    main.appendChild(
      html('header', { className: 'page-header' }, [
        html('p', { className: 'eyebrow', text: page.eyebrow }),
        html('h1', { className: 'page-title', text: page.title }),
        html('p', { className: 'page-lead', text: page.lead })
      ])
    );

    if (page.render) {
      page.render(main, data);
      return;
    }

    pageState[page.id] = pageState[page.id] || Object.assign({}, page.defaults);
    var content = html('div');
    if (page.filters) {
      // Bộ lọc nằm trên mọi thứ nó chi phối; đổi bộ lọc chỉ dựng lại phần nội dung bên dưới.
      main.appendChild(
        filterRow(page.filters(pageState[page.id]), function (id, value) {
          pageState[page.id][id] = value;
          RF.charts.hideTooltip();
          renderContent(page, content);
        })
      );
    }
    main.appendChild(content);

    var insights = (data.insights && data.insights[page.id]) || [];
    if (insights.length) {
      main.appendChild(html('h2', { className: 'section-title', text: 'Nhận định' }));
      main.appendChild(html('section', { className: 'insight-grid' }, insights.map(insightCard)));
    }

    renderContent(page, content);
  }

  /* ------------------------------------------------------------------ */
  /* Điều hướng theo tab                                                 */
  /* ------------------------------------------------------------------ */

  function pageFromHash() {
    var id = global.location.hash.replace('#', '');
    return RF.pages.filter(function (page) { return page.id === id; })[0] || null;
  }

  function selectTab(page) {
    Array.prototype.forEach.call(tabList.children, function (tab) {
      var selected = tab.id === 'tab-' + page.id;
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('tabindex', selected ? '0' : '-1');
      if (selected && tab.scrollIntoView) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  function show(page) {
    if (page === currentPage) return;
    selectTab(page);
    renderPage(page);
    global.scrollTo(0, 0);
  }

  function navigate(page) {
    if (global.location.hash === '#' + page.id) show(page);
    else global.location.hash = page.id; // sự kiện hashchange sẽ dựng trang
  }

  function setupTabs() {
    RF.pages.forEach(function (page) {
      var tab = html('button', {
        type: 'button', className: 'tab', role: 'tab', id: 'tab-' + page.id,
        'aria-controls': 'page', 'aria-selected': 'false', tabindex: '-1', text: page.tab
      });
      tab.addEventListener('click', function () { navigate(page); });
      tabList.appendChild(tab);
    });

    tabList.addEventListener('keydown', function (event) {
      var index = RF.pages.indexOf(currentPage);
      var last = RF.pages.length - 1;
      var next;
      if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1;
      else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = last;
      else return;
      event.preventDefault();
      navigate(RF.pages[next]);
      document.getElementById('tab-' + RF.pages[next].id).focus();
    });

    global.addEventListener('hashchange', function () {
      // Hash rỗng (quay lại địa chỉ ban đầu bằng nút Back) hoặc không hợp lệ: về trang đầu tiên.
      show(pageFromHash() || RF.pages[0]);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Khởi động                                                           */
  /* ------------------------------------------------------------------ */

  function setupResize() {
    var timer = null;
    var lastWidth = main.clientWidth;
    var schedule = function () {
      if (main.clientWidth === lastWidth) return;
      lastWidth = main.clientWidth;
      global.clearTimeout(timer);
      timer = global.setTimeout(redraw, 120);
    };
    if (global.ResizeObserver) new global.ResizeObserver(schedule).observe(main);
    else global.addEventListener('resize', schedule);
  }

  function renderFooter() {
    var footer = document.getElementById('footer');
    footer.textContent =
      'Dữ liệu lịch sử ' + RF.fmt.shortDate(data.meta.history_start) + ' – ' + RF.fmt.shortDate(data.meta.history_end) +
      ' · Dữ liệu dashboard tạo ngày ' + RF.fmt.shortDate(data.meta.generated_on) +
      ' · Đơn vị tiền tệ theo dữ liệu gốc · Biểu đồ nào cũng có bảng số liệu tương đương.';
  }

  function showMissingData() {
    main.replaceChildren(
      html('div', { className: 'card empty-state' }, [
        html('h1', { className: 'page-title', text: 'Chưa có dữ liệu cho dashboard' }),
        html('p', { className: 'page-lead', style: 'margin-inline:auto' }, [
          document.createTextNode('Hãy chạy pipeline để sinh tệp '),
          html('code', { text: 'web/data/dashboard-data.js' }),
          document.createTextNode(': '),
          html('code', { text: 'python -m retail_forecasting run' })
        ])
      ])
    );
  }

  setupTheme();

  // Liên kết "bỏ qua điều hướng" đưa tiêu điểm vào nội dung mà không đụng tới hash định tuyến.
  document.querySelector('.skip-link').addEventListener('click', function (event) {
    event.preventDefault();
    main.focus();
  });

  if (!data) {
    showMissingData();
    return;
  }

  setupTabs();
  setupResize();
  renderFooter();
  show(pageFromHash() || RF.pages[0]);
})(window);
