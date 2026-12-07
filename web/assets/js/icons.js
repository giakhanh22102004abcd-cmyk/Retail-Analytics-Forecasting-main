/**
 * Bộ biểu tượng SVG dùng chung (nét 1,75 px, đầu nét bo tròn, khung 24 × 24).
 *
 * Mọi biểu tượng là hằng số tĩnh viết sẵn trong tệp này, không bao giờ chứa dữ liệu, nên được gán
 * bằng innerHTML một cách an toàn. Biểu tượng luôn đi kèm chữ hoặc aria-label: hình chỉ là tín hiệu phụ.
 */
(function (global) {
  'use strict';

  var RF = (global.RF = global.RF || {});

  var PATHS = {
    summary: '<rect x="3.5" y="3.5" width="7" height="8.5" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.5"/>' +
      '<rect x="13.5" y="11.5" width="7" height="9" rx="1.5"/><rect x="3.5" y="15" width="7" height="5.5" rx="1.5"/>',
    revenue: '<path d="M3.5 17.5l5.5-5.5 4 4 7.5-7.5"/><path d="M15 8.5h5.5V14"/>',
    customers: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3 20c.7-3.5 3.1-5.5 6-5.5s5.3 2 6 5.5"/>' +
      '<path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6"/><path d="M17.5 14.9c1.7.7 2.9 2.3 3.4 5.1"/>',
    products: '<path d="M8.6 3.8L3.5 6.6l1.9 3.8 2.3-1.1v11.2h8.6V9.3l2.3 1.1 1.9-3.8-5.1-2.8C15 5.4 13.6 6.4 12 6.4s-3-1-3.4-2.6z"/>',
    marketing: '<path d="M4 10v4a1 1 0 0 0 1 1h2.5l7 4V5l-7 4H5a1 1 0 0 0-1 1z"/><path d="M18 9.5a3.5 3.5 0 0 1 0 5"/>' +
      '<path d="M7.5 15l1.4 4.5"/>',
    operations: '<path d="M3 6.5h10.5v9.5H3z"/><path d="M13.5 9.5h4l3 3.2V16h-7"/>' +
      '<circle cx="7" cy="17.6" r="1.7"/><circle cx="17" cy="17.6" r="1.7"/>',
    forecast: '<path d="M3.5 3.5v17h17"/><path d="M7 15l3.2-3.4 3 2.2 3-3.8"/><path d="M17.6 8.6l2.4-2.1" stroke-dasharray="1.4 2.2"/>',
    method: '<path d="M12 6.6C10.5 5.1 8 4.5 3.5 4.5v14c4.5 0 7 .6 8.5 2 1.5-1.4 4-2 8.5-2v-14c-4.5 0-7 .6-8.5 2.1z"/><path d="M12 6.6v13.9"/>',
    glossary: '<path d="M5 18V6.5a2 2 0 0 1 2-2h11.5V16H7a2 2 0 0 0-2 2 2 2 0 0 0 2 2h11.5"/><path d="M9.3 12.6l2.2-5.2 2.2 5.2M10.1 10.9h2.8"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v1.9M12 19.3v1.9M2.8 12h1.9M19.3 12h1.9M5.5 5.5l1.3 1.3M17.2 17.2l1.3 1.3M5.5 18.5l1.3-1.3M17.2 6.8l1.3-1.3"/>',
    moon: '<path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>',
    chart: '<path d="M4 20h16"/><path d="M7.5 16.5v-4M12 16.5v-9M16.5 16.5v-6"/>',
    download: '<path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.7v.1"/>',
    up: '<path d="M12 19V5.5M6.5 11L12 5.5 17.5 11"/>',
    down: '<path d="M12 5v13.5M6.5 13L12 18.5 17.5 13"/>',
    right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    external: '<path d="M14 4.5h5.5V10"/><path d="M19.5 4.5L11 13"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
    descriptive: '<path d="M4 20h16"/><path d="M7.5 16.5v-4M12 16.5v-9M16.5 16.5v-6"/>',
    diagnostic: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    predictive: '<path d="M3.5 17l5.5-5.5 3.5 3.5 7.5-7.5"/><path d="M15 7.5h5V12.5"/>',
    prescriptive: '<path d="M4.5 12.5l4.5 4.5 10.5-10.5"/>',
    plan: '<rect x="4" y="5" width="16" height="15.5" rx="2"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/><path d="M8 14h3M8 17h6"/>',
    upload: '<path d="M12 15.5V4"/><path d="M7.5 8.5L12 4l4.5 4.5"/><path d="M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15"/>',
    file: '<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3.5V8h4.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    print: '<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="1.5"/><path d="M7 14h10v6.5H7z"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.2 12.3l2.6 2.6 5-5.2"/>',
    warning: '<path d="M10.3 4.3L3 17.5a2 2 0 0 0 1.7 3h14.6a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.5"/><path d="M12 17.2v.1"/>',
    error: '<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>'
  };

  /** Trả về phần tử <svg> của biểu tượng `name`, cỡ `size` px (mặc định 18). */
  function icon(name, size) {
    var px = size || 18;
    var node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.setAttribute('viewBox', '0 0 24 24');
    node.setAttribute('width', px);
    node.setAttribute('height', px);
    node.setAttribute('fill', 'none');
    node.setAttribute('stroke', 'currentColor');
    node.setAttribute('stroke-width', '1.75');
    node.setAttribute('stroke-linecap', 'round');
    node.setAttribute('stroke-linejoin', 'round');
    node.setAttribute('aria-hidden', 'true');
    node.setAttribute('focusable', 'false');
    node.setAttribute('class', 'icon');
    node.innerHTML = PATHS[name] || ''; // hằng số tĩnh, không chứa dữ liệu
    return node;
  }

  RF.icon = icon;
})(window);
