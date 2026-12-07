/**
 * Khung ứng dụng: điều hướng, tìm kiếm, giao diện sáng/tối, giải thích thuật ngữ và dựng trang.
 *
 * Luồng xử lý: `RF.pages` (định nghĩa trang) + `window.DASHBOARD_DATA` (dữ liệu do pipeline sinh ra)
 * → thẻ KPI, điểm chính, thẻ biểu đồ trong vùng <main>. Trang được chọn qua phần hash của URL:
 * `#forecast` mở trang Dự báo, `#forecast/chart-forecast-daily` mở trang và cuộn tới đúng biểu đồ,
 * nên có thể đánh dấu và chia sẻ từng trang, từng biểu đồ, từng thuật ngữ.
 */
(function (global) {
  'use strict';

  var RF = global.RF;
  var html = RF.charts.html;
  var icon = RF.icon;
  var data = global.DASHBOARD_DATA;
  var root = document.documentElement;
  var main = document.getElementById('page');
  var mainCol = document.getElementById('main-col');
  var sidebar = document.getElementById('sidebar');
  var scrim = document.getElementById('scrim');
  var navNode = document.getElementById('nav');
  var openButton = document.getElementById('nav-open');
  var closeButton = document.getElementById('nav-close');

  var THEME_KEY = 'rf-theme';
  var SITE = 'Fashion Retail Forecasting';
  var narrowQuery = global.matchMedia('(max-width: 960px)');
  var reducedMotion = global.matchMedia('(prefers-reduced-motion: reduce)');

  var activeCards = [];
  var pageState = {};
  var currentPage = null;

  RF.ui = {};

  /* ------------------------------------------------------------------ */
  /* Tiện ích                                                            */
  /* ------------------------------------------------------------------ */

  function findPage(id) {
    return RF.pages.filter(function (page) { return page.id === id; })[0] || null;
  }

  function redraw() {
    RF.charts.hideTooltip();
    activeCards.forEach(function (card) { card.draw(); });
  }

  /** Bỏ dấu tiếng Việt và viết thường để tìm "doanh thu" khi gõ "doanh thu", "Doanh Thu" hay "doanh thu". */
  function fold(text) {
    return String(text)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  /* ------------------------------------------------------------------ */
  /* Thông báo ngắn                                                      */
  /* ------------------------------------------------------------------ */

  var toastNode = document.getElementById('toast');
  var toastTimer = null;

  RF.ui.toast = function (message) {
    toastNode.textContent = message;
    toastNode.classList.add('is-visible');
    global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(function () {
      toastNode.classList.remove('is-visible');
    }, 2800);
  };

  /* ------------------------------------------------------------------ */
  /* Giao diện sáng / tối                                                */
  /* ------------------------------------------------------------------ */

  function activeTheme() {
    return getComputedStyle(root).getPropertyValue('--theme').trim() === 'dark' ? 'dark' : 'light';
  }

  function setupTheme() {
    var button = document.getElementById('theme-toggle');

    function refresh() {
      var dark = activeTheme() === 'dark';
      var next = dark ? 'sáng' : 'tối';
      button.replaceChildren(
        icon(dark ? 'sun' : 'moon', 18),
        html('span', { className: 'theme-label', text: 'Giao diện ' + next })
      );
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
    var query = global.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function () { refresh(); redraw(); };
    if (query.addEventListener) query.addEventListener('change', onChange);
    else if (query.addListener) query.addListener(onChange);
    refresh();
  }

  /* ------------------------------------------------------------------ */
  /* Thanh bên và ngăn kéo trên màn hình hẹp                             */
  /* ------------------------------------------------------------------ */

  var drawerOpen = false;

  function setDrawer(open, restoreFocus) {
    drawerOpen = open && narrowQuery.matches;
    sidebar.classList.toggle('is-open', drawerOpen);
    openButton.setAttribute('aria-expanded', String(drawerOpen));
    scrim.hidden = !drawerOpen;
    if (drawerOpen) {
      global.requestAnimationFrame(function () { scrim.classList.add('is-visible'); });
    } else {
      scrim.classList.remove('is-visible');
    }
    // Khi ngăn kéo mở, phần còn lại của trang không nhận tiêu điểm; khi đóng, ngăn kéo không nhận.
    sidebar.inert = narrowQuery.matches && !drawerOpen;
    mainCol.inert = drawerOpen;
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    if (drawerOpen) {
      var current = navNode.querySelector('[aria-current="page"]') || closeButton;
      current.focus();
    } else if (restoreFocus) {
      openButton.focus();
    }
  }

  function setupDrawer() {
    openButton.appendChild(icon('menu', 20));
    closeButton.appendChild(icon('close', 20));
    openButton.addEventListener('click', function () { setDrawer(true); });
    closeButton.addEventListener('click', function () { setDrawer(false, true); });
    scrim.addEventListener('click', function () { setDrawer(false, true); });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && drawerOpen) setDrawer(false, true);
    });
    var sync = function () { setDrawer(false); };
    if (narrowQuery.addEventListener) narrowQuery.addEventListener('change', sync);
    else if (narrowQuery.addListener) narrowQuery.addListener(sync);
    sync();
  }

  function buildNav() {
    var groups = [];
    RF.pages.forEach(function (page) {
      var group = groups.filter(function (item) { return item.name === page.group; })[0];
      if (!group) {
        group = { name: page.group, pages: [] };
        groups.push(group);
      }
      group.pages.push(page);
    });

    groups.forEach(function (group, index) {
      var labelId = 'nav-group-' + index;
      navNode.appendChild(
        html('div', { className: 'nav-group' }, [
          html('p', { className: 'nav-group-label', id: labelId, text: group.name }),
          html('ul', { className: 'nav-list', 'aria-labelledby': labelId }, group.pages.map(function (page) {
            var link = html('a', { className: 'nav-link', href: '#' + page.id, 'data-page': page.id }, [
              icon(page.icon, 18),
              html('span', { text: page.nav })
            ]);
            link.addEventListener('click', function (event) {
              // Bấm lại trang đang xem: không đổi hash nên tự cuộn về đầu trang.
              if (global.location.hash === '#' + page.id) {
                event.preventDefault();
                global.scrollTo(0, 0);
              }
              if (drawerOpen) setDrawer(false);
            });
            return html('li', {}, [link]);
          }))
        ])
      );
    });
  }

  function updateNav(page) {
    Array.prototype.forEach.call(navNode.querySelectorAll('.nav-link'), function (link) {
      if (link.getAttribute('data-page') === page.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Giải thích thuật ngữ (toggletip)                                    */
  /* ------------------------------------------------------------------ */

  var popover = document.getElementById('popover');
  var popoverOwner = null;

  function closeTerm(restoreFocus) {
    if (!popoverOwner) return;
    var owner = popoverOwner;
    popoverOwner = null;
    owner.setAttribute('aria-expanded', 'false');
    popover.hidden = true;
    popover.replaceChildren();
    if (restoreFocus) owner.focus();
  }

  function placePopover(button) {
    var anchor = button.getBoundingClientRect();
    var box = popover.getBoundingClientRect();
    var left = Math.min(Math.max(8, anchor.left - 10), global.innerWidth - box.width - 8);
    var top = anchor.bottom + 8;
    if (top + box.height > global.innerHeight - 8) top = Math.max(8, anchor.top - box.height - 8);
    popover.style.left = left + 'px';
    popover.style.top = top + 'px';
  }

  RF.ui.toggleTerm = function (button, key) {
    if (popoverOwner === button) {
      closeTerm();
      return;
    }
    closeTerm();
    var term = RF.glossary.get(key);
    if (!term) return;
    popoverOwner = button;
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-controls', 'popover');
    popover.hidden = false;
    var link = html('a', { className: 'rf-popover-link', href: '#glossary/term-' + term.key }, [
      html('span', { text: 'Xem trong trang Thuật ngữ' }),
      icon('right', 14)
    ]);
    link.addEventListener('click', function () { closeTerm(); });
    popover.replaceChildren(
      html('p', { className: 'rf-popover-title', text: term.term }),
      html('p', { className: 'rf-popover-text', text: term.text }),
      currentPage && currentPage.id === 'glossary' ? null : link
    );
    placePopover(button);
  };

  function setupPopover() {
    document.addEventListener('click', function (event) {
      if (!popoverOwner) return;
      if (popover.contains(event.target) || popoverOwner.contains(event.target)) return;
      closeTerm();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && popoverOwner) closeTerm(true);
    });
    // Hộp giải thích đặt theo toạ độ cửa sổ: cuộn hoặc đổi cỡ thì đóng thay vì để nó trôi lệch.
    global.addEventListener('scroll', function () { closeTerm(); }, { passive: true });
    global.addEventListener('resize', function () { closeTerm(); });
  }

  /* ------------------------------------------------------------------ */
  /* Tìm kiếm: trang, biểu đồ, thuật ngữ                                 */
  /* ------------------------------------------------------------------ */

  var searchInput = document.getElementById('search-input');
  var searchPanel = document.getElementById('search-panel');
  var searchList = document.getElementById('search-list');
  var searchEmpty = document.getElementById('search-empty');
  var searchIndex = null;
  var searchResults = [];
  var activeResult = -1;

  function buildSearchIndex() {
    var entries = [];
    RF.pages.forEach(function (page, order) {
      entries.push({
        kind: 0, order: order, icon: page.icon, title: page.nav, meta: page.title,
        hash: page.id, text: fold(page.nav + ' ' + page.title + ' ' + page.lead)
      });
      if (!page.build || !data) return;
      var built;
      try {
        built = page.build(data, Object.assign({}, page.defaults));
      } catch (error) {
        return;
      }
      built.charts.forEach(function (spec) {
        entries.push({
          kind: 1, order: order, icon: 'chart', title: spec.title, meta: 'Biểu đồ · ' + page.nav,
          hash: page.id + '/chart-' + spec.id, text: fold(spec.title + ' ' + (spec.subtitle || '') + ' ' + page.nav)
        });
      });
    });
    RF.glossary.groups.forEach(function (group) {
      group.terms.forEach(function (term) {
        entries.push({
          kind: 2, order: 99, icon: 'glossary', title: term.term, meta: 'Thuật ngữ · ' + group.name,
          hash: 'glossary/term-' + term.key, text: fold(term.term + ' ' + term.key.replace(/_/g, ' ') + ' ' + term.text)
        });
      });
    });
    return entries;
  }

  function runSearch(query) {
    if (!searchIndex) searchIndex = buildSearchIndex();
    var folded = fold(query).trim();
    if (!folded) {
      return searchIndex.filter(function (entry) { return entry.kind === 0; });
    }
    var words = folded.split(/\s+/);
    // Mỗi từ gõ vào phải khớp với đầu một từ trong nội dung ("ton" khớp "tồn", không khớp "tổng" ở giữa câu
    // khác). Nếu có mục chứa nguyên cụm từ thì chỉ giữ các mục đó để kết quả gọn và đúng ý.
    var startsWord = function (text, word) {
      return text.indexOf(word) === 0 || text.indexOf(' ' + word) >= 0 || text.indexOf('(' + word) >= 0;
    };
    var scored = [];
    searchIndex.forEach(function (entry) {
      if (!words.every(function (word) { return startsWord(entry.text, word); })) return;
      var title = fold(entry.title);
      var phrase = startsWord(entry.text, folded);
      var score = (startsWord(title, folded) ? 4 : 0) + (phrase ? 2 : 0);
      score += words.every(function (word) { return startsWord(title, word); }) ? 1 : 0;
      scored.push({ entry: entry, score: score, phrase: phrase });
    });
    if (scored.some(function (item) { return item.phrase; })) {
      scored = scored.filter(function (item) { return item.phrase; });
    }
    scored.sort(function (a, b) {
      return b.score - a.score || a.entry.kind - b.entry.kind || a.entry.order - b.entry.order;
    });
    return scored.slice(0, 14).map(function (item) { return item.entry; });
  }

  function setActiveResult(index) {
    activeResult = index;
    Array.prototype.forEach.call(searchList.children, function (option, order) {
      option.setAttribute('aria-selected', String(order === index));
    });
    if (index >= 0) {
      var option = searchList.children[index];
      searchInput.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    } else {
      searchInput.removeAttribute('aria-activedescendant');
    }
  }

  function openSearchPanel() {
    searchResults = runSearch(searchInput.value);
    searchList.replaceChildren.apply(searchList, searchResults.map(function (entry, index) {
      var option = html('li', {
        className: 'search-option', role: 'option', id: 'search-option-' + index, 'aria-selected': 'false'
      }, [
        icon(entry.icon, 18),
        html('span', { className: 'search-option-text' }, [
          html('span', { className: 'search-option-title', text: entry.title }),
          html('span', { className: 'search-option-meta', text: entry.meta })
        ])
      ]);
      // mousedown giữ tiêu điểm trong ô tìm kiếm để danh sách không đóng trước khi kịp chọn.
      option.addEventListener('mousedown', function (event) { event.preventDefault(); });
      option.addEventListener('click', function () { chooseResult(index); });
      return option;
    }));
    var empty = !searchResults.length;
    searchEmpty.hidden = !empty;
    searchEmpty.textContent = empty ? 'Không tìm thấy kết quả cho "' + searchInput.value.trim() + '".' : '';
    searchPanel.hidden = false;
    searchInput.setAttribute('aria-expanded', 'true');
    setActiveResult(searchResults.length ? 0 : -1);
  }

  function closeSearchPanel() {
    searchPanel.hidden = true;
    searchInput.setAttribute('aria-expanded', 'false');
    setActiveResult(-1);
  }

  function chooseResult(index) {
    var entry = searchResults[index];
    if (!entry) return;
    closeSearchPanel();
    searchInput.value = '';
    searchInput.blur();
    go(entry.hash);
  }

  function setupSearch() {
    document.getElementById('search-icon').appendChild(icon('search', 18));
    searchInput.addEventListener('focus', openSearchPanel);
    searchInput.addEventListener('input', openSearchPanel);
    searchInput.addEventListener('blur', closeSearchPanel);
    searchInput.addEventListener('keydown', function (event) {
      var count = searchResults.length;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (searchPanel.hidden) openSearchPanel();
        if (!count) return;
        var step = event.key === 'ArrowDown' ? 1 : -1;
        setActiveResult((activeResult + step + count) % count);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (activeResult >= 0) chooseResult(activeResult);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        if (!searchPanel.hidden && searchInput.value) {
          searchInput.value = '';
          openSearchPanel();
        } else {
          closeSearchPanel();
          searchInput.blur();
        }
      }
    });

    // Ctrl K (⌘K trên máy Mac) hoặc phím / ở bất kỳ đâu để mở tìm kiếm.
    document.addEventListener('keydown', function (event) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable;
      var shortcut = (event.key === 'k' || event.key === 'K') && (event.ctrlKey || event.metaKey);
      if (shortcut || (event.key === '/' && !typing)) {
        event.preventDefault();
        if (drawerOpen) setDrawer(false);
        searchInput.focus();
        searchInput.select();
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Thành phần của trang                                                */
  /* ------------------------------------------------------------------ */

  function kpiTile(kpi) {
    var children = [
      html('div', { className: 'kpi-label' }, [
        html('span', { text: kpi.label }),
        kpi.term ? RF.charts.termButton(kpi.term) : null
      ]),
      html('div', { className: 'kpi-main' }, [
        html('div', { className: 'kpi-value', text: kpi.value }),
        kpi.spark ? RF.charts.sparkline(kpi.spark.values, kpi.spark.label) : null
      ])
    ];
    if (kpi.delta) {
      var delta = html('span', { className: 'delta', 'data-tone': kpi.delta.tone });
      // Hướng thay đổi được nói bằng mũi tên và bằng chữ; màu chỉ là tín hiệu phụ.
      delta.appendChild(icon(kpi.delta.direction === 'up' ? 'up' : 'down', 14));
      delta.appendChild(html('span', { 'aria-hidden': 'true', text: kpi.delta.text }));
      delta.appendChild(html('span', { className: 'visually-hidden', text: kpi.delta.label }));
      children.push(
        html('div', { className: 'kpi-delta' }, [
          delta,
          html('span', { className: 'kpi-note', text: kpi.delta.versus })
        ])
      );
    }
    if (kpi.note) children.push(html('div', { className: 'kpi-note', text: kpi.note }));
    return html('div', { className: 'card kpi' }, children);
  }

  // Trang tự dựng (render) dùng lại thẻ KPI và đăng ký thẻ biểu đồ để được vẽ lại khi đổi cỡ, đổi giao diện.
  RF.ui.kpiTile = kpiTile;
  RF.ui.registerCard = function (card) {
    activeCards.push(card);
    card.draw();
  };
  RF.ui.unregisterCards = function (cards) {
    activeCards = activeCards.filter(function (card) { return cards.indexOf(card) < 0; });
  };

  function filterBar(filters, onChange) {
    var form = html('form', { className: 'card filter-bar', 'aria-label': 'Bộ lọc của trang' },
      filters.map(function (filter) {
        return html('fieldset', { className: 'filter' }, [
          html('legend', {}, [
            html('span', { text: filter.legend }),
            filter.term ? RF.charts.termButton(filter.term) : null
          ]),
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
    descriptive: 'Mô tả',
    diagnostic: 'Chẩn đoán',
    predictive: 'Dự báo',
    prescriptive: 'Đề xuất'
  };

  RF.ui.levelLabel = function (level) {
    return html('span', { className: 'insight-level' }, [
      icon(level, 15),
      html('span', { text: LEVELS[level] || level })
    ]);
  };

  function insightSection(insights) {
    return html('section', { className: 'section', 'aria-labelledby': 'insights-title' }, [
      html('div', { className: 'section-head' }, [
        html('h2', { className: 'section-title', id: 'insights-title', text: 'Điểm chính' }),
        html('p', { className: 'section-note', text: 'Từ mô tả đến đề xuất' })
      ]),
      html('div', { className: 'card insight-panel' }, [
        html('ul', { className: 'insight-list' }, insights.map(function (insight) {
          return html('li', { className: 'insight' }, [
            RF.ui.levelLabel(insight.level),
            html('h3', { className: 'insight-title', text: insight.title }),
            html('p', { className: 'insight-text', text: insight.text })
          ]);
        }))
      ])
    ]);
  }

  function pager(page) {
    var index = RF.pages.indexOf(page);
    var previous = RF.pages[index - 1];
    var next = RF.pages[index + 1];
    var link = function (target, direction) {
      return html('a', { className: 'card pager-link ' + direction, href: '#' + target.id }, [
        direction === 'prev' ? icon('left', 18) : null,
        html('span', { className: 'pager-text' }, [
          html('span', { className: 'pager-label', text: direction === 'prev' ? 'Trang trước' : 'Trang tiếp theo' }),
          html('span', { className: 'pager-title', text: target.nav })
        ]),
        direction === 'next' ? icon('right', 18) : null
      ]);
    };
    return html('nav', { className: 'pager', 'aria-label': 'Chuyển trang' }, [
      previous ? link(previous, 'prev') : null,
      next ? link(next, 'next') : null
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

    if (built.overview) built.overview(container);

    var insights = (data.insights && data.insights[page.id]) || [];
    if (insights.length) container.appendChild(insightSection(insights));

    if (built.charts.length) {
      var grid = html('div', { className: 'chart-grid' });
      built.charts.forEach(function (spec) {
        var card = RF.charts.card(spec);
        activeCards.push(card);
        grid.appendChild(card.node);
      });
      container.appendChild(
        html('section', { className: 'section', 'aria-labelledby': 'charts-title' }, [
          html('div', { className: 'section-head' }, [
            html('h2', { className: 'section-title', id: 'charts-title', text: built.chartsTitle || 'Biểu đồ chi tiết' }),
            html('p', {
              className: 'section-note',
              text: 'Bấm chú giải để ẩn/hiện chuỗi'
            })
          ]),
          grid
        ])
      );
    }

    if (built.extra) built.extra(container);

    // Lưu ý cho người dùng: số liệu gồm gì, không gồm gì, đừng rút kết luận gì. Viết bằng lời thường;
    // đánh giá kỹ thuật chi tiết nằm trong tài liệu dự án, không đưa lên trang.
    var caveats = page.caveats ? page.caveats(data) : [];
    if (caveats.length) {
      container.appendChild(
        html('section', { className: 'section', 'aria-labelledby': 'caveats-title' }, [
          html('div', { className: 'section-head' }, [
            html('h2', { className: 'section-title', id: 'caveats-title', text: 'Lưu ý khi đọc số' })
          ]),
          html('div', { className: 'card panel' }, [
            html('ul', { className: 'note-list' }, caveats.map(function (line) {
              return html('li', { text: line });
            }))
          ])
        ])
      );
    }

    // Biểu đồ đo chiều rộng thật của thẻ nên chỉ vẽ sau khi thẻ đã nằm trong trang.
    activeCards.forEach(function (card) { card.draw(); });
  }

  function renderPage(page) {
    currentPage = page;
    activeCards = [];
    RF.charts.hideTooltip();
    closeTerm();
    main.replaceChildren();
    main.setAttribute('aria-labelledby', 'page-title');
    document.title = page.nav + ' · ' + SITE;
    updateNav(page);

    main.appendChild(
      html('header', { className: 'page-header' }, [
        html('div', { className: 'page-heading' }, [
          html('h1', { className: 'page-title', id: 'page-title', text: page.title }),
          html('p', { className: 'page-lead', text: page.lead })
        ])
      ])
    );

    if (page.render) {
      page.render(main, data);
    } else {
      pageState[page.id] = pageState[page.id] || Object.assign({}, page.defaults);
      var content = html('div');
      if (page.filters) {
        // Bộ lọc nằm trên mọi thứ nó chi phối; đổi bộ lọc chỉ dựng lại phần nội dung bên dưới.
        main.appendChild(
          filterBar(page.filters(pageState[page.id]), function (id, value) {
            pageState[page.id][id] = value;
            RF.charts.hideTooltip();
            closeTerm();
            renderContent(page, content);
          })
        );
      }
      main.appendChild(content);
      renderContent(page, content);
    }

    main.appendChild(pager(page));
  }

  /* ------------------------------------------------------------------ */
  /* Định tuyến theo hash                                                */
  /* ------------------------------------------------------------------ */

  function parseHash() {
    var raw = global.location.hash.replace(/^#/, '');
    try {
      raw = decodeURIComponent(raw);
    } catch (error) {
      /* hash không hợp lệ: dùng nguyên văn */
    }
    var slash = raw.indexOf('/');
    return {
      page: findPage(slash < 0 ? raw : raw.slice(0, slash)),
      anchor: slash < 0 ? null : raw.slice(slash + 1)
    };
  }

  /** Cuộn tới một biểu đồ hoặc thuật ngữ, đưa tiêu điểm vào đó và nháy viền nhấn một lần. */
  function reveal(anchorId) {
    var target = document.getElementById(anchorId);
    if (!target) return;
    target.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    target.classList.remove('is-target');
    void target.offsetWidth; // khởi động lại hiệu ứng nếu mở lại cùng phần tử
    target.classList.add('is-target');
  }

  function route(userInitiated) {
    var parsed = parseHash();
    var page = parsed.page || RF.pages[0];
    if (page !== currentPage) {
      renderPage(page);
      global.scrollTo(0, 0);
      // Chuyển trang bằng điều hướng: đưa tiêu điểm vào nội dung mới để trình đọc màn hình đọc tiếp.
      if (userInitiated && !parsed.anchor) main.focus({ preventScroll: true });
    }
    if (parsed.anchor) {
      // Đợi một khung hình để biểu đồ vẽ xong và trang có chiều cao thật trước khi cuộn.
      global.requestAnimationFrame(function () { reveal(parsed.anchor); });
    }
  }

  function go(hash) {
    if (global.location.hash === '#' + hash) route(true);
    else global.location.hash = hash; // sự kiện hashchange sẽ dựng trang
  }

  RF.ui.go = go;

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

  function renderMeta() {
    var fmt = RF.fmt;
    document.getElementById('sidebar-foot').replaceChildren(
      html('strong', { text: 'Dữ liệu lịch sử' }),
      html('span', { text: fmt.shortDate(data.meta.history_start) + ' – ' + fmt.shortDate(data.meta.history_end) }),
      html('br'),
      html('span', { text: 'Cập nhật ' + fmt.shortDate(data.meta.generated_on) })
    );
    document.getElementById('footer').textContent =
      'Dữ liệu lịch sử ' + fmt.shortDate(data.meta.history_start) + ' – ' + fmt.shortDate(data.meta.history_end) +
      ' · Dữ liệu dashboard tạo ngày ' + fmt.shortDate(data.meta.generated_on) +
      ' · Đơn vị tiền tệ theo dữ liệu gốc · Biểu đồ nào cũng có bảng số liệu tương đương và tải được dưới dạng CSV.';
  }

  function showMissingData() {
    main.replaceChildren(
      html('div', { className: 'card empty-state' }, [
        html('h1', { className: 'page-title', text: 'Chưa có dữ liệu cho dashboard' }),
        html('p', { className: 'page-lead' }, [
          document.createTextNode('Hãy chạy pipeline để sinh tệp '),
          html('code', { text: 'web/data/dashboard-data.js' }),
          document.createTextNode(': '),
          html('code', { text: 'python -m retail_forecasting run' })
        ])
      ])
    );
  }

  setupTheme();
  setupDrawer();
  setupPopover();

  // Liên kết "bỏ qua điều hướng" đưa tiêu điểm vào nội dung mà không đụng tới hash định tuyến.
  document.querySelector('.skip-link').addEventListener('click', function (event) {
    event.preventDefault();
    main.focus();
  });

  buildNav();

  if (!data) {
    showMissingData();
    return;
  }

  setupSearch();
  setupResize();
  renderMeta();
  global.addEventListener('hashchange', function () { route(true); });
  // Liên kết trỏ đúng địa chỉ đang mở (ví dụ bấm lại "Cách dùng" sau khi đã cuộn đi) không sinh
  // sự kiện hashchange: tự cuộn lại tới phần đó.
  document.addEventListener('click', function (event) {
    var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (link.getAttribute('href') !== global.location.hash) return;
    event.preventDefault();
    route(true);
  });
  route(false);

  // Phông chữ web tải xong sau lần vẽ đầu: vẽ lại để nhãn được đo bằng đúng phông đang hiển thị.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
})(window);
