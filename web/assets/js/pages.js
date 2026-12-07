/**
 * Định nghĩa nội dung từng trang của dashboard.
 *
 * Mỗi trang là một đối tượng thuần dữ liệu:
 *   { id, nav, icon, group, title, lead, defaults?, filters?(state),
 *     build(data, state) → { kpis, charts, extra?(container) } }
 * hoặc, với trang không có biểu đồ, `render(container, data)`.
 *
 * Mỗi biểu đồ có `id` riêng (thẻ mang mã `chart-<id>`, mở thẳng được bằng `#trang/chart-<id>`) và có thể
 * có `term`: khoá thuật ngữ trong glossary.js để gắn nút giải thích cạnh tiêu đề. Thẻ KPI và bộ lọc cũng
 * nhận `term` theo cùng cách.
 *
 * Màu được gán theo *thực thể* chứ không theo thứ hạng: "Doanh thu" luôn là màu số 1,
 * "Giá vốn" luôn là màu số 2, mỗi danh mục và mỗi mô hình giữ một màu cố định trên mọi biểu đồ.
 */
(function (global) {
  'use strict';

  var RF = (global.RF = global.RF || {});
  var fmt = RF.fmt;
  var html = RF.charts.html;

  /* ------------------------------------------------------------------ */
  /* Nhãn hiển thị và bảng màu theo thực thể                             */
  /* ------------------------------------------------------------------ */

  var CATEGORIES = ['Streetwear', 'Outdoor', 'Casual', 'GenZ'];
  var CHANNELS = {
    organic_search: 'Tìm kiếm tự nhiên',
    paid_search: 'Tìm kiếm trả phí',
    social_media: 'Mạng xã hội',
    email_campaign: 'Email',
    referral: 'Giới thiệu',
    direct: 'Trực tiếp'
  };
  var RETURN_REASONS = {
    wrong_size: 'Sai kích cỡ',
    defective: 'Lỗi sản phẩm',
    not_as_described: 'Không đúng mô tả',
    changed_mind: 'Đổi ý',
    late_delivery: 'Giao trễ'
  };
  var REGIONS = { East: 'Miền Đông', Central: 'Miền Trung', West: 'Miền Tây' };
  // Ensemble mang màu 2, đúng màu của đường "Dự báo" và "Ensemble" trên các biểu đồ đường của trang
  // Dự báo (dự báo cuối chính là ensemble), nên mỗi mô hình giữ một màu ở mọi biểu đồ của trang.
  var MODELS = [
    { key: 'ridge', name: 'Ridge', color: 'series-1' },
    { key: 'lightgbm', name: 'LightGBM', color: 'series-4' },
    { key: 'seasonal', name: 'Mùa vụ–lịch', color: 'series-3' },
    { key: 'ensemble_calibrated', name: 'Ensemble', color: 'series-2' }
  ];
  // Baseline không phải một mô hình: dùng màu mực trung tính để nó đọc như đường tham chiếu.
  var BASELINE = { key: 'seasonal_naive', name: 'Baseline năm trước', color: 'ink-2' };
  var SCORED = [BASELINE].concat(MODELS);
  var FOLDS = {
    A_2022_primary: 'A · 2022',
    B_2021_stability: 'B · 2021',
    C_12m_horizon: 'C · 07/2021–06/2022'
  };
  var TARGETS = {
    Revenue: { name: 'Doanh thu', lower: 'doanh thu', key: 'revenue' },
    COGS: { name: 'Giá vốn', lower: 'giá vốn', key: 'cogs' }
  };
  var PROMO = 'Có khuyến mãi';
  var NO_PROMO = 'Không khuyến mãi';
  var SIGN_LEGEND = [
    { name: 'Lãi gộp', color: 'pos' },
    { name: 'Lỗ gộp', color: 'neg' }
  ];

  /* ------------------------------------------------------------------ */
  /* Tiện ích dữ liệu                                                    */
  /* ------------------------------------------------------------------ */

  function pluck(records, key) {
    return records.map(function (record) { return record[key]; });
  }

  function unique(values) {
    return values.filter(function (value, index) { return values.indexOf(value) === index; });
  }

  /** Bảng dài (hàng, cột, giá trị) → ma trận theo thứ tự hàng/cột cho trước; ô thiếu là null. */
  function pivot(records, rowKey, colKey, valueKey, rows, cols) {
    var lookup = {};
    records.forEach(function (record) {
      lookup[record[rowKey] + '|' + record[colKey]] = record[valueKey];
    });
    return rows.map(function (row) {
      return cols.map(function (col) {
        var value = lookup[row + '|' + col];
        return value === undefined ? null : value;
      });
    });
  }

  function sum(values) {
    return values.reduce(function (total, value) { return total + (value || 0); }, 0);
  }

  function mean(values) {
    return sum(values) / values.length;
  }

  var compact = function (value) { return fmt.compact(value); };
  var compact1 = function (value) { return fmt.compact(value, 1); };
  var percent = function (value) { return fmt.percent(value); };
  var percentTick = function (value) { return fmt.number(value, 0) + '%'; };
  var whole = function (value) { return fmt.number(value); };

  /**
   * Thay đổi tương đối; giao diện vẽ mũi tên lên/xuống theo `direction`. `upIsGood` quyết định tông màu,
   * không quyết định ý nghĩa (null: không tô màu tốt/xấu).
   */
  function delta(value, versus, upIsGood, unit) {
    var up = value >= 0;
    var amount = unit ? fmt.number(Math.abs(value), 1) + ' ' + unit : fmt.percent(Math.abs(value));
    return {
      direction: up ? 'up' : 'down',
      text: amount,
      label: (up ? 'Tăng ' : 'Giảm ') + amount,
      tone: upIsGood === null ? 'neutral' : up === upIsGood ? 'good' : 'bad',
      versus: versus
    };
  }

  var DOW = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
  var DOW_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

  /* ------------------------------------------------------------------ */
  /* Trang 1 — Doanh thu và lợi nhuận                                    */
  /* ------------------------------------------------------------------ */

  function revenuePage(data) {
    var kpi = data.kpis.revenue;
    var monthly = data.revenue.monthly;
    var annual = data.revenue.annual;
    var fullYears = annual.filter(function (year) { return year.is_full_year; });
    var years = pluck(annual, 'year');
    var share = data.revenue.category_share;
    var versus = 'so với ' + kpi.prior_year;

    return {
      kpis: [
        {
          label: 'Doanh thu ' + kpi.latest_year,
          term: 'revenue',
          value: fmt.compact(kpi.revenue),
          delta: delta(kpi.revenue_yoy_pct, versus, true),
          spark: {
            values: pluck(fullYears, 'revenue'),
            label: 'Xu hướng doanh thu ' + fullYears[0].year + '–' + kpi.latest_year
          }
        },
        {
          label: 'Lợi nhuận gộp ' + kpi.latest_year,
          term: 'gross_profit',
          value: fmt.compact(kpi.gross_profit, 1),
          delta: delta(kpi.gross_profit_yoy_pct, versus, true),
          spark: {
            values: pluck(fullYears, 'gross_profit'),
            label: 'Xu hướng lợi nhuận gộp ' + fullYears[0].year + '–' + kpi.latest_year
          }
        },
        {
          label: 'Biên lợi nhuận gộp ' + kpi.latest_year,
          term: 'gross_margin',
          value: fmt.percent(kpi.gross_margin_pct),
          delta: delta(kpi.gross_margin_pp_delta, versus, true, 'điểm %')
        },
        {
          label: 'Tăng trưởng kép ' + kpi.cagr_from_year + '–' + kpi.latest_year,
          term: 'cagr',
          value: fmt.percent(kpi.cagr_pct, 1, true) + '/năm',
          note: 'Đỉnh ' + fmt.compact(kpi.peak_revenue) + ' năm ' + kpi.peak_year
        }
      ],
      charts: [
        {
          id: 'revenue-monthly',
          source: ['sales'],
          term: 'gross_profit',
          type: 'line',
          wide: true,
          height: 300,
          title: 'Doanh thu và giá vốn theo tháng',
          subtitle: 'Tổng theo tháng · khoảng cách giữa hai đường là lợi nhuận gộp',
          x: pluck(monthly, 'year_month'),
          xKind: 'month',
          xTitle: 'Tháng',
          tooltipTitle: fmt.monthLabel,
          valueFormat: compact,
          series: [
            { name: 'Doanh thu', color: 'series-1', values: pluck(monthly, 'revenue') },
            { name: 'Giá vốn', color: 'series-2', values: pluck(monthly, 'cogs') }
          ],
          note: 'Tháng 7/2012 chỉ có dữ liệu từ ngày 4.'
        },
        {
          id: 'revenue-annual',
          source: ['sales'],
          term: 'revenue',
          type: 'bar',
          title: 'Doanh thu theo năm',
          subtitle: 'Năm 2012 chỉ gồm nửa cuối năm',
          categories: years,
          xTitle: 'Năm',
          valueFormat: compact,
          series: [{ name: 'Doanh thu', color: 'series-1', values: pluck(annual, 'revenue') }]
        },
        {
          id: 'revenue-margin',
          source: ['sales'],
          term: 'gross_margin',
          type: 'line',
          title: 'Biên lợi nhuận gộp theo năm',
          subtitle: '(Doanh thu − giá vốn) / doanh thu',
          x: years,
          xKind: 'category',
          xTitle: 'Năm',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [{ name: 'Biên lợi nhuận gộp', color: 'series-1', values: pluck(annual, 'gross_margin_pct') }]
        },
        {
          id: 'revenue-category-share',
          source: ['order_items', 'orders', 'products'],
          type: 'bar',
          mode: 'percent',
          title: 'Cơ cấu doanh thu theo danh mục',
          subtitle: 'Tỷ trọng trong doanh thu mỗi năm',
          categories: years,
          xTitle: 'Năm',
          valueFormat: percent,
          series: CATEGORIES.map(function (category, index) {
            return {
              name: category,
              color: 'series-' + (index + 1),
              values: pivot(share, 'year', 'category', 'revenue', years, [category]).map(function (row) { return row[0]; })
            };
          })
        },
        {
          id: 'revenue-season-month',
          source: ['sales'],
          term: 'seasonality',
          type: 'bar',
          title: 'Mùa vụ trong năm',
          subtitle: 'Doanh thu trung bình ngày theo tháng, toàn giai đoạn',
          categories: data.revenue.seasonality.month.map(function (row) { return 'T' + row.month; }),
          xTitle: 'Tháng',
          tooltipTitle: function (label) { return 'Tháng ' + label.slice(1); },
          valueFormat: compact,
          series: [{
            name: 'Doanh thu trung bình ngày', color: 'series-1',
            values: pluck(data.revenue.seasonality.month, 'avg_revenue')
          }]
        },
        {
          id: 'revenue-season-dow',
          source: ['sales'],
          term: 'seasonality',
          type: 'bar',
          title: 'Doanh thu theo thứ trong tuần',
          subtitle: 'Doanh thu trung bình ngày, toàn giai đoạn',
          categories: data.revenue.seasonality.dow.map(function (row) { return DOW_SHORT[row.dow]; }),
          xTitle: 'Thứ',
          tooltipTitle: function (label) { return DOW[DOW_SHORT.indexOf(label)]; },
          valueFormat: compact,
          series: [{
            name: 'Doanh thu trung bình ngày', color: 'series-1',
            values: pluck(data.revenue.seasonality.dow, 'avg_revenue')
          }]
        },
        {
          id: 'revenue-season-day',
          source: ['sales'],
          term: 'seasonality',
          type: 'bar',
          title: 'Doanh thu theo ngày trong tháng',
          subtitle: 'Doanh thu trung bình ngày, toàn giai đoạn · đầu và cuối tháng cao hơn giữa tháng',
          categories: data.revenue.seasonality.day.map(function (row) { return String(row.day); }),
          xTitle: 'Ngày',
          tooltipTitle: function (label) { return 'Ngày ' + label + ' trong tháng'; },
          valueFormat: compact,
          series: [{
            name: 'Doanh thu trung bình ngày', color: 'series-1',
            values: pluck(data.revenue.seasonality.day, 'avg_revenue')
          }],
          note: 'Ngày 29–31 không có ở mọi tháng nên được tính trên ít ngày hơn.'
        }
      ]
    };
  }

  /* ------------------------------------------------------------------ */
  /* Trang 2 — Khách hàng                                                */
  /* ------------------------------------------------------------------ */

  function customersPage(data) {
    var kpi = data.kpis.customers;
    var segments = data.customers.segments;
    var activity = data.customers.activity_by_year;
    var cohort = data.customers.cohort_by_year;
    var cohortYears = unique(pluck(cohort, 'cohort_year'));
    var periods = unique(pluck(cohort, 'period_number')).sort(function (a, b) { return a - b; });
    var years = pluck(activity, 'year');

    return {
      kpis: [
        {
          label: 'Khách hàng đăng ký',
          value: fmt.number(kpi.total_customers),
          note: fmt.percent(kpi.never_purchased_pct) + ' chưa từng mua hàng'
        },
        {
          label: 'Khách đang hoạt động',
          term: 'active',
          value: fmt.percent(kpi.active_pct),
          note: fmt.number(kpi.active_customers) + ' khách thuộc Champions, Loyal, New, Potential'
        },
        {
          label: 'Tỷ lệ rời bỏ',
          term: 'churn',
          value: fmt.percent(kpi.churn_rate_pct),
          note: 'Hai phân khúc At Risk và Lost'
        },
        {
          label: 'Giá trị vòng đời trung bình',
          term: 'ltv',
          value: fmt.compact(kpi.avg_ltv, 1),
          note: 'Trên khách đã mua · ' + fmt.percent(kpi.repeat_buyer_pct) + ' mua từ 2 lần'
        }
      ],
      charts: [
        {
          id: 'customers-rfm',
          source: ['customers', 'orders', 'payments'],
          term: 'rfm',
          type: 'bar',
          horizontal: true,
          title: 'Phân khúc RFM: số khách so với doanh thu',
          subtitle: 'Tỷ trọng trong tổng số khách và trong doanh thu luỹ kế',
          categories: pluck(segments, 'rfm_segment'),
          xTitle: 'Phân khúc',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [
            { name: '% số khách', color: 'series-1', values: pluck(segments, 'customer_share_pct') },
            { name: '% doanh thu', color: 'series-2', values: pluck(segments, 'revenue_share_pct') }
          ]
        },
        {
          id: 'customers-new-returning',
          source: ['orders'],
          type: 'bar',
          mode: 'stacked',
          title: 'Khách mới và khách quay lại theo năm',
          subtitle: 'Số khách có ít nhất một đơn không bị huỷ trong năm',
          categories: years,
          xTitle: 'Năm',
          valueFormat: whole,
          series: [
            { name: 'Khách quay lại', color: 'series-1', values: pluck(activity, 'returning_customers') },
            { name: 'Khách mới', color: 'series-2', values: pluck(activity, 'new_customers') }
          ]
        },
        {
          id: 'customers-cohort',
          source: ['orders'],
          term: 'cohort',
          type: 'heatmap',
          wide: true,
          title: 'Tỷ lệ quay lại mua theo thế hệ khách (cohort)',
          subtitle: '% khách có đơn đầu tiên trong năm cohort còn mua hàng ở tháng thứ N sau đó',
          rows: cohortYears.map(String),
          cols: periods.map(String),
          values: pivot(cohort, 'cohort_year', 'period_number', 'retention_rate', cohortYears, periods),
          rowTitle: 'Cohort',
          colTitle: 'tháng thứ',
          valueName: 'khách còn mua hàng',
          valueFormat: percent,
          showValues: true,
          emptyNote: 'ô xám: cohort chưa đủ tháng theo dõi'
        },
        {
          id: 'customers-orders-per-customer',
          source: ['orders'],
          type: 'line',
          zero: false,
          title: 'Số đơn trên mỗi khách theo năm',
          subtitle: 'Đơn không bị huỷ / số khách mua hàng trong năm',
          x: years,
          xKind: 'category',
          xTitle: 'Năm',
          valueFormat: function (value) { return fmt.number(value, 2) + ' đơn'; },
          tickFormat: function (value) { return fmt.number(value, 1); },
          series: [{ name: 'Đơn mỗi khách', color: 'series-1', values: pluck(activity, 'orders_per_customer') }]
        },
        {
          id: 'customers-aov',
          source: ['orders', 'payments'],
          term: 'aov',
          type: 'line',
          zero: false,
          title: 'Giá trị đơn trung bình (AOV) theo năm',
          subtitle: 'Giá trị thanh toán trung bình của đơn không bị huỷ',
          x: years,
          xKind: 'category',
          xTitle: 'Năm',
          valueFormat: compact1,
          series: [{ name: 'AOV', color: 'series-1', values: pluck(activity, 'aov') }]
        }
      ]
    };
  }

  /* ------------------------------------------------------------------ */
  /* Trang 3 — Sản phẩm                                                  */
  /* ------------------------------------------------------------------ */

  function productsPage(data) {
    var kpi = data.kpis.products;
    var performance = data.products.category_performance;
    var reasons = data.products.return_reasons;
    var matrix = data.products.return_matrix;
    var sizes = ['S', 'M', 'L', 'XL'];
    var returnRates = pluck(matrix, 'return_rate_pct');
    var ranking = data.products.ranking.slice().sort(function (a, b) {
      return b.gross_profit - a.gross_profit;
    });

    return {
      kpis: [
        {
          label: 'Sản phẩm có doanh số',
          value: fmt.number(kpi.products_sold),
          note: 'Trên ' + fmt.number(data.meta.row_counts.products) + ' mã trong danh mục'
        },
        {
          label: 'Sản phẩm lỗ gộp',
          term: 'gross_profit',
          value: fmt.number(kpi.loss_making_products),
          note: fmt.percent((kpi.loss_making_products / kpi.products_sold) * 100) + ' số mã có doanh số'
        },
        {
          label: 'Tỷ lệ trả hàng',
          value: fmt.percent(kpi.return_rate_pct),
          note: 'Số lượng trả / số lượng bán'
        },
        {
          label: 'Điểm đánh giá trung bình',
          value: fmt.number(kpi.avg_rating, 2) + '/5',
          note: fmt.percent(kpi.low_rating_pct) + ' đánh giá từ 2 sao trở xuống'
        }
      ],
      charts: [
        {
          id: 'products-category-revenue',
          source: ['order_items', 'products'],
          type: 'bar',
          horizontal: true,
          valueLabels: true,
          title: 'Doanh thu theo danh mục',
          subtitle: 'Luỹ kế toàn giai đoạn',
          categories: pluck(performance, 'category'),
          xTitle: 'Danh mục',
          valueFormat: compact,
          series: [{ name: 'Doanh thu', color: 'series-1', values: pluck(performance, 'revenue') }]
        },
        {
          id: 'products-category-margin',
          source: ['order_items', 'products'],
          term: 'gross_margin',
          type: 'bar',
          horizontal: true,
          valueLabels: true,
          title: 'Biên lợi nhuận gộp theo danh mục',
          subtitle: 'Lợi nhuận gộp / doanh thu, luỹ kế toàn giai đoạn',
          categories: pluck(performance, 'category'),
          xTitle: 'Danh mục',
          valueFormat: percent,
          series: [{ name: 'Biên lợi nhuận gộp', color: 'series-1', values: pluck(performance, 'gross_margin_pct') }]
        },
        {
          id: 'products-return-matrix',
          source: ['order_items', 'products', 'returns'],
          type: 'heatmap',
          title: 'Tỷ lệ trả hàng theo danh mục và kích cỡ',
          subtitle: 'Số lượng trả / số lượng bán',
          rows: CATEGORIES,
          cols: sizes,
          values: pivot(matrix, 'category', 'size', 'return_rate_pct', CATEGORIES, sizes),
          rowTitle: 'Danh mục',
          colTitle: 'cỡ',
          valueName: 'tỷ lệ trả hàng',
          valueFormat: function (value) { return fmt.percent(value, 2); },
          showValues: true,
          cellHeight: 38,
          note: 'Thang màu trải trên một khoảng rất hẹp: ô cao nhất và ô thấp nhất chỉ chênh nhau ' +
            fmt.number(Math.max.apply(null, returnRates) - Math.min.apply(null, returnRates), 2) + ' điểm %.'
        },
        {
          id: 'products-return-reasons',
          source: ['returns'],
          type: 'bar',
          horizontal: true,
          valueLabels: true,
          title: 'Lý do trả hàng',
          subtitle: 'Tỷ trọng theo số lượt trả',
          categories: reasons.map(function (row) { return RETURN_REASONS[row.return_reason] || row.return_reason; }),
          xTitle: 'Lý do',
          valueFormat: percent,
          series: [{ name: 'Tỷ trọng lượt trả', color: 'series-1', values: pluck(reasons, 'share_pct') }]
        },
        {
          id: 'products-ranking',
          source: ['order_items', 'products'],
          term: 'gross_profit',
          type: 'bar',
          horizontal: true,
          wide: true,
          signColors: true,
          valueLabels: true,
          legend: SIGN_LEGEND,
          title: '10 sản phẩm lãi nhất và 10 sản phẩm lỗ nhất',
          subtitle: 'Lợi nhuận gộp luỹ kế toàn giai đoạn',
          categories: pluck(ranking, 'product_name'),
          valueFormat: compact1,
          series: [{ name: 'Lợi nhuận gộp', color: 'pos', values: pluck(ranking, 'gross_profit') }],
          table: {
            columns: ['Sản phẩm', 'Danh mục', 'Doanh thu', 'Lợi nhuận gộp', 'Biên lợi nhuận gộp'],
            rows: ranking.map(function (row) {
              return [
                row.product_name, row.category, fmt.compact(row.revenue, 1),
                fmt.compact(row.gross_profit, 1), fmt.percent(row.gross_margin_pct)
              ];
            })
          }
        }
      ]
    };
  }

  /* ------------------------------------------------------------------ */
  /* Trang 4 — Marketing                                                 */
  /* ------------------------------------------------------------------ */

  function marketingPage(data) {
    var kpi = data.kpis.marketing;
    var margin = data.marketing.promo_margin_by_year;
    var campaigns = data.marketing.promo_campaigns;
    var promoAov = data.marketing.promo_aov;
    var conversion = data.marketing.conversion_by_year;
    var sourceShare = data.marketing.source_share;
    var marginYears = unique(pluck(margin, 'year'));
    var shareYears = unique(pluck(sourceShare, 'year'));
    var first = conversion[0];
    var last = conversion[conversion.length - 1];
    var column = function (matrix) { return matrix.map(function (row) { return row[0]; }); };

    return {
      kpis: [
        {
          label: 'Tổng đơn hàng',
          value: fmt.number(kpi.total_orders),
          note: 'Toàn giai đoạn, mọi trạng thái đơn'
        },
        {
          label: 'Đơn có khuyến mãi',
          term: 'promo',
          value: fmt.percent(kpi.promo_orders_pct),
          note: 'Thực trả thấp hơn giá niêm yết ' + fmt.percent(kpi.avg_discount_pct)
        },
        {
          label: 'Giá trị đơn trung bình (AOV)',
          term: 'aov',
          value: fmt.compact(kpi.aov, 1),
          note: 'Có khuyến mãi ' + fmt.compact(kpi.aov_promo, 1) + ' · không ' + fmt.compact(kpi.aov_no_promo, 1)
        },
        {
          label: 'Đơn / 100 phiên web, ' + last.year,
          term: 'conversion',
          value: fmt.number(last.orders_per_100_sessions, 2),
          delta: delta(
            (last.orders_per_100_sessions / first.orders_per_100_sessions - 1) * 100,
            'so với ' + first.year, true
          )
        }
      ],
      charts: [
        {
          id: 'marketing-promo-margin',
          source: ['order_items', 'orders', 'products'],
          term: 'promo',
          type: 'line',
          title: 'Biên lợi nhuận gộp: có và không khuyến mãi',
          subtitle: 'Theo năm, tính trên từng dòng hàng',
          x: marginYears,
          xKind: 'category',
          xTitle: 'Năm',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [
            { name: NO_PROMO, color: 'series-1', values: column(pivot(margin, 'year', 'promo_label', 'gross_margin_pct', marginYears, [NO_PROMO])) },
            { name: PROMO, color: 'series-2', values: column(pivot(margin, 'year', 'promo_label', 'gross_margin_pct', marginYears, [PROMO])) }
          ],
          note: 'Năm 2012 chưa có chương trình khuyến mãi.'
        },
        {
          id: 'marketing-campaigns',
          source: ['order_items', 'products', 'promotions'],
          term: 'promo',
          type: 'bar',
          horizontal: true,
          signColors: true,
          valueLabels: true,
          legend: SIGN_LEGEND,
          title: 'Biên lợi nhuận gộp theo chương trình khuyến mãi',
          subtitle: 'Gộp mọi lần tổ chức · trong ngoặc là mức giảm của chương trình · biên tính trên doanh thu ghi nhận',
          categories: campaigns.map(function (row) {
            return row.campaign + ' (−' + fmt.number(row.discount_value) + '%)';
          }),
          xTitle: 'Chương trình',
          valueFormat: percent,
          series: [{ name: 'Biên lợi nhuận gộp', color: 'pos', values: pluck(campaigns, 'gross_margin_pct') }],
          table: {
            columns: ['Chương trình', 'Mức giảm', 'Số lần', 'Số đơn', 'Doanh thu', 'Lợi nhuận gộp', 'Biên',
              'Thực trả so với niêm yết', 'Biên trên tiền thực thu'],
            rows: campaigns.map(function (row) {
              return [
                row.campaign, fmt.number(row.discount_value) + '%', fmt.number(row.editions),
                fmt.number(row.orders), fmt.compact(row.revenue, 1), fmt.compact(row.gross_profit, 1),
                fmt.percent(row.gross_margin_pct), fmt.percent(-row.paid_vs_list_pct, 1, true),
                fmt.percent(row.cash_margin_pct)
              ];
            })
          },
          note: 'Giá bán của dòng có khuyến mãi đã thấp hơn giá niêm yết đúng bằng mức giảm; khoản giảm trừ ghi '
            + 'trên đơn còn trừ thêm vào tiền thanh toán. Xem hai cột cuối ở chế độ bảng.'
        },
        {
          id: 'marketing-promo-aov',
          source: ['orders', 'payments', 'order_items', 'products'],
          term: 'aov',
          type: 'bar',
          title: 'Giá trị đơn theo danh mục: có và không khuyến mãi',
          subtitle: 'AOV theo danh mục chính của đơn',
          categories: CATEGORIES,
          xTitle: 'Danh mục',
          valueFormat: compact1,
          series: [
            { name: NO_PROMO, color: 'series-1', values: column(pivot(promoAov, 'category', 'promo_label', 'aov', CATEGORIES, [NO_PROMO])) },
            { name: PROMO, color: 'series-2', values: column(pivot(promoAov, 'category', 'promo_label', 'aov', CATEGORIES, [PROMO])) }
          ]
        },
        {
          id: 'marketing-conversion',
          source: ['orders', 'web_traffic'],
          term: 'conversion',
          type: 'line',
          title: 'Số đơn trên 100 phiên truy cập',
          subtitle: 'Tỷ lệ chuyển đổi xấp xỉ toàn trang, theo năm',
          x: pluck(conversion, 'year'),
          xKind: 'category',
          xTitle: 'Năm',
          valueFormat: function (value) { return fmt.number(value, 2) + ' đơn'; },
          tickFormat: function (value) { return fmt.number(value, 1); },
          series: [{ name: 'Đơn / 100 phiên', color: 'series-1', values: pluck(conversion, 'orders_per_100_sessions') }]
        },
        {
          id: 'marketing-sessions',
          source: ['web_traffic'],
          type: 'bar',
          title: 'Phiên truy cập web theo năm',
          subtitle: 'Tổng số phiên; dữ liệu web bắt đầu từ 2013',
          categories: pluck(conversion, 'year'),
          xTitle: 'Năm',
          valueFormat: compact1,
          series: [{ name: 'Phiên truy cập', color: 'series-1', values: pluck(conversion, 'sessions') }]
        },
        {
          id: 'marketing-channel-share',
          source: ['orders', 'payments'],
          type: 'bar',
          mode: 'percent',
          title: 'Cơ cấu doanh thu theo kênh đặt hàng',
          subtitle: 'Tỷ trọng giá trị thanh toán mỗi năm',
          categories: shareYears,
          xTitle: 'Năm',
          valueFormat: percent,
          series: Object.keys(CHANNELS).map(function (channel, index) {
            return {
              name: CHANNELS[channel],
              color: 'series-' + (index + 1),
              values: column(pivot(sourceShare, 'year', 'order_source', 'revenue', shareYears, [channel]))
            };
          })
        }
      ]
    };
  }

  /* ------------------------------------------------------------------ */
  /* Trang 5 — Vận hành                                                  */
  /* ------------------------------------------------------------------ */

  function operationsPage(data) {
    var kpi = data.kpis.operations;
    var days = data.operations.delivery_days;
    var regions = data.operations.delivery_by_region;
    var inventory = data.operations.inventory_by_year;
    var impact = data.operations.stockout_impact;
    var years = pluck(inventory, 'year');
    var dayUnit = function (value) { return fmt.number(value, 1) + ' ngày'; };

    return {
      kpis: [
        {
          label: 'Thời gian giao trung bình',
          term: 'lead_time',
          value: fmt.number(kpi.avg_delivery_days, 1) + ' ngày',
          note: 'Sau ' + fmt.number(kpi.avg_processing_days, 1) + ' ngày xử lý trước khi xuất kho'
        },
        {
          label: 'Lô hàng giao từ 6 ngày',
          value: fmt.percent(kpi.slow_delivery_pct),
          note: 'Trên ' + fmt.number(kpi.shipments) + ' lô hàng'
        },
        {
          label: 'Lượt kiểm kê có hết hàng',
          term: 'stockout',
          value: fmt.percent(kpi.stockout_snapshot_pct),
          note: fmt.percent(kpi.both_flags_pct) + ' vừa hết hàng vừa tồn dư trong cùng tháng'
        },
        {
          label: 'Tỷ lệ đáp ứng đơn (fill rate)',
          term: 'fill_rate',
          value: fmt.percent(kpi.fill_rate_pct),
          note: 'Phần nhu cầu được đáp ứng từ hàng có sẵn'
        }
      ],
      charts: [
        {
          id: 'operations-delivery-days',
          source: ['shipments'],
          term: 'lead_time',
          type: 'bar',
          title: 'Phân bố thời gian giao hàng',
          subtitle: 'Tỷ trọng lô hàng theo số ngày từ xuất kho đến nhận',
          categories: days.map(function (row) { return row.delivery_days + ' ngày'; }),
          xTitle: 'Thời gian giao',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [{ name: 'Tỷ trọng lô hàng', color: 'series-1', values: pluck(days, 'share_pct') }]
        },
        {
          id: 'operations-region',
          source: ['shipments', 'orders', 'geography'],
          term: 'lead_time',
          type: 'bar',
          horizontal: true,
          mode: 'stacked',
          totalLabels: true,
          title: 'Thời gian từ đặt hàng đến nhận theo vùng',
          subtitle: 'Số ngày trung bình: xử lý rồi vận chuyển',
          categories: regions.map(function (row) { return REGIONS[row.region] || row.region; }),
          xTitle: 'Vùng',
          valueFormat: dayUnit,
          tickFormat: function (value) { return fmt.number(value, 0); },
          series: [
            { name: 'Xử lý đơn', color: 'series-1', values: pluck(regions, 'processing_days') },
            { name: 'Vận chuyển', color: 'series-2', values: pluck(regions, 'delivery_days') }
          ]
        },
        {
          id: 'operations-stock-flags',
          source: ['inventory'],
          term: 'stockout',
          type: 'line',
          title: 'Tỷ lệ hết hàng và tồn dư theo năm',
          subtitle: '% lượt kiểm kê tháng bị gắn cờ; một lượt có thể dính cả hai',
          x: years,
          xKind: 'category',
          xTitle: 'Năm',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [
            { name: 'Có ngày hết hàng', color: 'series-1', values: pluck(inventory, 'stockout_rate_pct') },
            { name: 'Tồn dư', color: 'series-2', values: pluck(inventory, 'overstock_rate_pct') }
          ]
        },
        {
          id: 'operations-days-of-supply',
          source: ['inventory'],
          term: 'days_of_supply',
          type: 'bar',
          title: 'Số ngày tồn kho trung vị theo năm',
          subtitle: 'Số ngày để bán hết lượng tồn với tốc độ bán hiện tại',
          categories: years,
          xTitle: 'Năm',
          valueFormat: function (value) { return fmt.number(value) + ' ngày'; },
          series: [{ name: 'Số ngày tồn kho', color: 'series-1', values: pluck(inventory, 'median_days_of_supply') }]
        },
        {
          id: 'operations-stockout-impact',
          source: ['inventory'],
          term: 'fill_rate',
          type: 'bar',
          wide: true,
          title: 'Hết hàng càng lâu, càng ít đơn được đáp ứng ngay',
          subtitle: 'Tỷ lệ đáp ứng theo số ngày hết hàng trong tháng của một mã, trên mọi lượt kiểm kê',
          categories: impact.map(function (row) { return row.stockout_bucket + ' ngày'; }),
          xTitle: 'Số ngày hết hàng',
          tooltipTitle: function (label) { return 'Hết hàng ' + label + ' trong tháng'; },
          valueFormat: percent,
          tickFormat: percentTick,
          series: [{ name: 'Tỷ lệ đáp ứng', color: 'series-1', values: pluck(impact, 'fill_rate_pct') }],
          table: {
            columns: ['Số ngày hết hàng', 'Tỷ trọng lượt kiểm kê', 'Tỷ lệ đáp ứng', 'Tỷ lệ bán hết (sell-through)', 'Số lượng bán TB'],
            rows: impact.map(function (row) {
              return [
                row.stockout_bucket + ' ngày', fmt.percent(row.share_pct), fmt.percent(row.fill_rate_pct),
                fmt.percent(row.sell_through_pct), fmt.number(row.avg_units_sold, 1)
              ];
            })
          },
          note: 'Các nhóm từ 3 ngày trở lên chỉ chiếm ' + fmt.percent(sum(pluck(impact.slice(3), 'share_pct'))) +
            ' số lượt kiểm kê, nhưng đó là nơi tỷ lệ đáp ứng tụt mạnh. Xem thêm tỷ trọng và tốc độ bán ở chế độ Bảng.'
        }
      ]
    };
  }

  /* ------------------------------------------------------------------ */
  /* Trang 6 — Dự báo                                                    */
  /* ------------------------------------------------------------------ */

  function forecastFilters(state) {
    return [
      {
        id: 'target',
        legend: 'Biến mục tiêu',
        value: state.target,
        options: Object.keys(TARGETS).map(function (key) {
          return { value: key, label: TARGETS[key].name };
        })
      },
      {
        id: 'fold',
        legend: 'Fold kiểm định',
        term: 'fold',
        value: state.fold,
        options: Object.keys(FOLDS).map(function (key) {
          return { value: key, label: FOLDS[key] };
        })
      },
      {
        id: 'interval',
        legend: 'Khoảng dự báo',
        term: 'interval',
        value: state.interval,
        options: [
          { value: '80', label: '80%' },
          { value: '95', label: '95%' },
          { value: 'both', label: 'Cả hai' }
        ]
      }
    ];
  }

  /** Vùng bất định của biểu đồ dự báo ngày theo lựa chọn 80% / 95% / cả hai (vùng 95% nằm ngoài, nhạt hơn). */
  function intervalBands(daily, key, choice) {
    var band = function (level, outer) {
      return {
        name: 'Khoảng dự báo ' + level + '%',
        color: 'series-2',
        outer: outer,
        lower: daily[key + '_lower_' + level],
        upper: daily[key + '_upper_' + level]
      };
    };
    if (choice === 'both') return [band('95', true), band('80', false)];
    return [band(choice === '95' ? '95' : '80', false)];
  }

  function forecastPage(data, state) {
    var forecast = data.forecast;
    var summary = forecast.summary;
    var target = TARGETS[state.target];
    var key = target.key;
    var history = data.revenue.monthly;
    var future = forecast.monthly.filter(function (row) { return row.is_full_month; });
    var months = pluck(history, 'year_month').concat(pluck(future, 'year_month'));
    var blanks = function (count) { return Array.apply(null, Array(count)).map(function () { return null; }); };

    var latestYear = String(summary.forecast_year - 1);
    var nextYear = String(summary.forecast_year);
    var latestTotal = sum(history.filter(function (row) { return row.year_month.slice(0, 4) === latestYear; }).map(function (row) { return row[key]; }));
    var nextTotal = sum(forecast.monthly.filter(function (row) { return row.year_month.slice(0, 4) === nextYear; }).map(function (row) { return row[key]; }));

    var metrics = forecast.metrics.filter(function (row) { return row.target === state.target; });
    var metric = function (fold, model) {
      return metrics.filter(function (row) { return row.fold === fold && row.model === model; })[0];
    };
    var chosen = metric(state.fold, 'ensemble_calibrated');
    var naive = metric(state.fold, BASELINE.key);
    var evaluation = summary.evaluation;
    var coverage = summary.intervals.coverage;
    var daily = forecast.daily;
    var intervalTitle = state.interval === 'both' ? 'khoảng dự báo 80% và 95%' : 'khoảng dự báo ' + (state.interval === '95' ? '95%' : '80%');
    var oof = forecast.oof[state.fold];
    var actual = oof[state.target].actual;
    var foldKeys = Object.keys(FOLDS);
    var importance = forecast.importance
      .filter(function (row) { return row.target === state.target; })
      .sort(function (a, b) { return b.shap_share_pct - a.shap_share_pct; });

    return {
      kpis: [
        {
          label: target.name + ' dự báo năm ' + nextYear,
          term: 'ensemble',
          value: fmt.compact(nextTotal),
          delta: delta((nextTotal / latestTotal - 1) * 100, 'so với thực tế ' + latestYear, state.target === 'Revenue' ? true : null)
        },
        {
          label: 'MAE so với baseline',
          term: 'skill',
          value: fmt.percent(-chosen.skill_vs_naive_pct, 1, true),
          note: 'Fold ' + FOLDS[state.fold] + ' · baseline "cùng ngày năm trước" có MAE ' + fmt.compact(naive.MAE, 1)
        },
        {
          label: 'MAE mỗi ngày của ensemble',
          term: 'mae',
          value: fmt.compact(chosen.MAE, 1),
          note: 'Fold ' + FOLDS[state.fold] + ' · bằng ' + fmt.percent((chosen.MAE / mean(actual)) * 100) + ' giá trị ngày trung bình'
        },
        {
          label: 'R² của ensemble',
          term: 'r2',
          value: fmt.number(chosen.R2, 3),
          note: 'LightGBM đơn lẻ trên cùng fold: ' + fmt.number(metric(state.fold, 'lightgbm').R2, 3)
        }
      ],
      charts: [
        {
          id: 'forecast-monthly',
          source: ['sales'],
          derived: 'phần dự báo do ensemble tính',
          term: 'calendar_features',
          type: 'line',
          wide: true,
          height: 300,
          title: 'Lịch sử và dự báo theo tháng',
          subtitle: target.name + ' tổng theo tháng · dự báo bắt đầu từ ' + fmt.monthLabel(future[0].year_month).toLowerCase(),
          x: months,
          xKind: 'month',
          xTitle: 'Tháng',
          tooltipTitle: fmt.monthLabel,
          valueFormat: compact,
          marker: { index: history.length, label: 'Bắt đầu dự báo' },
          series: [
            { name: 'Thực tế', color: 'series-1', values: pluck(history, key).concat(blanks(future.length)) },
            { name: 'Dự báo', color: 'series-2', values: blanks(history.length).concat(pluck(future, key)) }
          ]
        },
        {
          id: 'forecast-daily',
          source: ['sales'],
          derived: 'dự báo và khoảng dự báo do ensemble tính',
          term: 'interval',
          type: 'line',
          wide: true,
          title: 'Dự báo theo ngày và ' + intervalTitle,
          subtitle: target.name + ' mỗi ngày · ' + summary.horizon_days + ' ngày, ' + fmt.shortDate(summary.start) + ' → ' + fmt.shortDate(summary.end) + ' · tổng ' + fmt.compact(sum(daily[key])),
          x: daily.date,
          xKind: 'day',
          xTitle: 'Ngày',
          tooltipTitle: fmt.dateLabel,
          valueFormat: compact,
          series: [{ name: 'Dự báo', color: 'series-2', values: daily[key] }],
          bands: intervalBands(daily, key, state.interval),
          note: 'Khoảng dự báo dựng từ sai số thực tế trong backtest. ' +
            (summary.intervals.out_of_sample ? 'Kiểm chứng trên fold giữ lại' : 'Trên chính dữ liệu dùng để dựng khoảng') +
            ': khoảng 80% chứa ' + fmt.percent(coverage['80'].min, 0) + '–' + fmt.percent(coverage['80'].max, 0) +
            ' số ngày thực tế, khoảng 95% chứa ' + fmt.percent(coverage['95'].min, 0) + '–' + fmt.percent(coverage['95'].max, 0) +
            '. Độ phủ cho phần xa hơn 12 tháng chưa được kiểm chứng.'
        },
        {
          id: 'forecast-backtest',
          source: ['sales'],
          derived: 'dự báo ngoài mẫu trên fold giữ lại',
          term: 'fold',
          type: 'line',
          wide: true,
          title: 'Kiểm định trên dữ liệu mô hình chưa thấy',
          subtitle: 'Fold ' + FOLDS[state.fold] + ': ' + target.lower + ' thực tế so với dự báo của ensemble, theo ngày',
          x: oof.date,
          xKind: 'day',
          xTitle: 'Ngày',
          tooltipTitle: fmt.dateLabel,
          valueFormat: compact,
          series: [
            { name: 'Thực tế', color: 'series-1', values: actual },
            { name: 'Ensemble', color: 'series-2', values: oof[state.target].ensemble_calibrated }
          ]
        },
        {
          id: 'forecast-mae',
          source: ['sales'],
          derived: 'sai số đo khi kiểm định ba fold',
          term: 'mae',
          type: 'bar',
          title: 'Sai số MAE theo mô hình',
          subtitle: target.name + ' · thấp hơn là tốt hơn · ba fold kiểm định',
          categories: foldKeys.map(function (fold) { return FOLDS[fold]; }),
          xTitle: 'Fold',
          valueFormat: compact1,
          series: SCORED.map(function (model) {
            return {
              name: model.name,
              color: model.color,
              values: foldKeys.map(function (fold) { return metric(fold, model.key).MAE; })
            };
          }),
          note: evaluation.out_of_sample
            ? 'Điểm ensemble của mỗi fold dùng trọng số chọn trên hai fold còn lại (leave-one-fold-out), nên không fold nào tự chấm điểm cho mình.'
            : 'Trọng số ensemble được chọn trên fold A nên điểm ensemble ở fold A là lạc quan.',
          table: {
            columns: ['Fold · mô hình', 'MAE', 'RMSE', 'R²', 'MAE so với baseline'],
            rows: metrics.map(function (row) {
              var model = SCORED.filter(function (item) { return item.key === row.model; })[0];
              return [
                FOLDS[row.fold] + ' · ' + model.name, fmt.number(row.MAE), fmt.number(row.RMSE), fmt.number(row.R2, 3),
                row.model === BASELINE.key ? '–' : fmt.percent(-row.skill_vs_naive_pct, 1, true)
              ];
            })
          }
        },
        {
          id: 'forecast-ensemble',
          source: ['sales'],
          derived: 'trọng số chọn khi kiểm định',
          term: 'ensemble',
          type: 'segmented',
          title: 'Cấu hình ensemble',
          subtitle: evaluation.out_of_sample
            ? 'Trọng số trộn ba mô hình cho dự báo cuối, chọn theo MAE trên cả ba fold gộp lại'
            : 'Trọng số trộn ba mô hình, chọn theo MAE trên fold A (năm 2022)',
          rows: forecast.weights.map(function (row) {
            return {
              title: TARGETS[row.target].name,
              note: 'Hệ số hiệu chỉnh mức: × ' + fmt.number(row.calibration, 3),
              parts: MODELS.slice(0, 3).map(function (model) {
                return { name: model.name, color: model.color, value: row[model.key] };
              })
            };
          })
        },
        {
          id: 'forecast-importance',
          source: ['sales'],
          derived: 'đóng góp tính từ LightGBM (gain, SHAP)',
          term: 'shap',
          type: 'bar',
          horizontal: true,
          wide: true,
          title: 'Mô hình dựa vào nhóm đặc trưng nào',
          subtitle: 'LightGBM cho ' + target.lower + ': tỷ trọng gain khi huấn luyện và tỷ trọng SHAP trên giai đoạn dự báo',
          categories: importance.map(function (row) { return forecast.group_labels[row.group] || row.group; }),
          xTitle: 'Nhóm đặc trưng',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [
            { name: 'Gain', color: 'series-1', values: pluck(importance, 'gain_share_pct') },
            { name: 'SHAP', color: 'series-2', values: pluck(importance, 'shap_share_pct') }
          ]
        }
      ]
    };
  }

  /* ------------------------------------------------------------------ */
  /* Trang 7 — Phương pháp và tài liệu tham khảo                         */
  /* ------------------------------------------------------------------ */

  var PIPELINE_STEPS = [
    {
      title: 'Kiểm định dữ liệu',
      text: 'Kiểm tra schema, ngày trùng, giá trị thiếu và tính liên tục của chuỗi ngày. Pipeline dừng ngay nếu dữ liệu vi phạm giả định.',
      command: 'validate'
    },
    {
      title: 'Phân tích kinh doanh',
      text: '13 bảng thô được gộp thành các bảng tổng hợp cho năm góc nhìn: doanh thu, khách hàng, sản phẩm, marketing, vận hành.',
      command: 'analytics'
    },
    {
      title: 'Dự báo',
      text: 'Đặc trưng lịch → ba mô hình → kiểm định theo thời gian, so với baseline → trộn và hiệu chỉnh → huấn luyện lại trên toàn bộ lịch sử → khoảng dự báo.',
      command: 'forecast'
    },
    {
      title: 'Trình bày',
      text: 'Bảng tổng hợp, kết quả dự báo và nhận định được đóng gói thành một tệp dữ liệu cho dashboard tĩnh này.',
      command: 'dashboard'
    }
  ];

  var TABLE_NOTES = {
    sales: 'Doanh thu và giá vốn theo ngày — biến mục tiêu',
    orders: 'Đơn hàng: ngày, khách, trạng thái, kênh, thiết bị',
    order_items: 'Dòng sản phẩm của đơn: số lượng, đơn giá, giảm giá',
    payments: 'Thanh toán: phương thức, giá trị, số kỳ',
    products: 'Danh mục sản phẩm: nhóm, kích cỡ, giá, giá vốn',
    customers: 'Khách hàng: ngày đăng ký, nhân khẩu, kênh thu hút',
    geography: 'Mã bưu chính, thành phố, vùng',
    promotions: 'Chương trình khuyến mãi: mức giảm, thời gian',
    shipments: 'Giao hàng: ngày xuất kho, ngày nhận, phí',
    returns: 'Trả hàng: lý do, số lượng, tiền hoàn',
    reviews: 'Đánh giá sản phẩm, 1–5 sao',
    inventory: 'Kiểm kê tồn kho cuối tháng theo sản phẩm',
    web_traffic: 'Lưu lượng truy cập web theo ngày'
  };

  function panel(title, children) {
    return html('section', { className: 'card panel' }, [
      html('h3', { className: 'panel-title', text: title })
    ].concat(children));
  }

  function sectionHead(title, id, note) {
    return html('div', { className: 'section-head' }, [
      html('h2', { className: 'section-title', id: id, text: title }),
      note ? html('p', { className: 'section-note', text: note }) : null
    ]);
  }

  function methodPage(container, data) {
    var forecast = data.forecast;

    container.appendChild(
      html('section', { className: 'section', 'aria-labelledby': 'method-steps' }, [
        sectionHead('Quy trình bốn bước', 'method-steps', 'Mỗi bước chạy được riêng bằng một lệnh'),
        html('ol', { className: 'steps' }, PIPELINE_STEPS.map(function (step) {
          return html('li', { className: 'card step' }, [
            html('h3', { className: 'step-title', text: step.title }),
            html('p', { className: 'step-text', text: step.text }),
            html('p', { className: 'step-text' }, [
              html('code', { text: 'python -m retail_forecasting ' + step.command })
            ])
          ]);
        }))
      ])
    );

    var tables = Object.keys(data.meta.row_counts);
    container.appendChild(
      html('section', { className: 'section', 'aria-labelledby': 'method-data' }, [
        sectionHead('Dữ liệu và mô hình', 'method-data'),
        html('div', { className: 'two-col' }, [
          panel('Dữ liệu đầu vào — ' + tables.length + ' bảng', [
            html('p', {
              className: 'panel-note',
              text: 'Nguồn: dữ liệu vận hành của một doanh nghiệp thời trang thương mại điện tử tại Việt Nam, do đơn vị ra đề cung cấp ' +
                '(đề bài Dự án 2.1 — Retail Analytics & Forecasting), giai đoạn ' + fmt.shortDate(data.meta.history_start) + ' – ' +
                fmt.shortDate(data.meta.history_end) + '. Dữ liệu gốc không bị sửa; mọi bảng được kiểm định trước khi dùng. ' +
                'Dòng "Nguồn" dưới mỗi biểu đồ ghi bảng mà biểu đồ lấy số liệu.'
            }),
            RF.charts.buildTable({
              columns: ['Bảng', 'Nội dung', 'Số dòng'],
              rows: tables.map(function (name) {
                return [name, TABLE_NOTES[name] || '', fmt.number(data.meta.row_counts[name])];
              })
            }, 'Các bảng dữ liệu đầu vào', 'mixed')
          ]),
          // minmax(0, 1fr): cột không nở theo bảng rộng nhất, nên bảng cuộn trong khung thay vì làm
          // trang tràn ngang trên điện thoại.
          html('div', { className: 'stack' }, [
            panel('Baseline, ba mô hình thành phần và ensemble', [
              RF.charts.buildTable({
                columns: ['Mô hình', 'Mô tả'],
                rows: SCORED.map(function (model) { return [model.name, forecast.models[model.key]]; })
              }, 'Các mô hình', 'text')
            ]),
            panel('Ba fold kiểm định theo thời gian', [
              RF.charts.buildTable({
                columns: ['Fold', 'Huấn luyện đến', 'Kiểm định'],
                rows: forecast.folds.map(function (fold) {
                  return [
                    FOLDS[fold.name], fmt.shortDate(fold.train_end),
                    fmt.shortDate(fold.valid_start) + ' → ' + fmt.shortDate(fold.valid_end)
                  ];
                })
              }, 'Các fold kiểm định', 'text'),
              html('p', {
                className: 'chart-note',
                text: 'Không chia ngẫu nhiên: mỗi fold huấn luyện trên quá khứ và dự báo khoảng tương lai liền kề, đúng như điều kiện triển khai.'
              })
            ])
          ])
        ])
      ])
    );

    var references = data.references || [];
    if (references.length) {
      container.appendChild(
        html('section', { className: 'section', 'aria-labelledby': 'method-references' }, [
          sectionHead('Tài liệu tham khảo về phương pháp', 'method-references', 'Mỗi tài liệu kèm chỗ dự án dùng tới'),
          html('ol', { className: 'card reference-list' }, references.map(function (ref) {
            return html('li', { className: 'reference' }, [
              html('p', { className: 'reference-cite' }, [
                ref.authors + ' (' + ref.year + '). ',
                html('a', { href: ref.url, target: '_blank', rel: 'noopener noreferrer' }, [
                  html('cite', { text: ref.title }),
                  RF.icon('external', 13),
                  html('span', { className: 'visually-hidden', text: '(mở trong thẻ mới)' })
                ]),
                '. ' + ref.venue + '.'
              ]),
              html('p', { className: 'reference-use', text: 'Dùng cho: ' + ref.used_for })
            ]);
          }))
        ])
      );
    }

    container.appendChild(
      html('section', { className: 'section', 'aria-labelledby': 'method-principles' }, [
        sectionHead('Nguyên tắc thiết kế và nguồn tham khảo', 'method-principles'),
        html('div', { className: 'principle-list' }, data.principles.map(function (principle) {
          return html('section', { className: 'card principle' }, [
            html('h3', { className: 'principle-name', text: principle.name }),
            html('p', { className: 'principle-applied', text: principle.applied }),
            html('ul', { className: 'source-list' }, principle.sources.map(function (source) {
              return html('li', {}, [
                html('a', { href: source.url, target: '_blank', rel: 'noopener noreferrer' }, [
                  html('span', { text: source.publisher + ' — ' + source.title }),
                  RF.icon('external', 13),
                  html('span', { className: 'visually-hidden', text: '(mở trong thẻ mới)' })
                ])
              ]);
            }))
          ]);
        }))
      ])
    );
  }

  /* ------------------------------------------------------------------ */
  /* Trang Tóm tắt — bức tranh chung trong một trang                     */
  /* ------------------------------------------------------------------ */

  // Mỗi góc nhìn chọn một nhận định làm "tít" trên trang Tóm tắt. Trang Dự báo dùng nhận định dự báo
  // (con số 18 tháng tới) thay cho nhận định mô tả phương pháp.
  var AREAS = [
    { id: 'revenue', level: 'descriptive' },
    { id: 'customers', level: 'descriptive' },
    { id: 'products', level: 'descriptive' },
    { id: 'marketing', level: 'descriptive' },
    { id: 'operations', level: 'descriptive' },
    { id: 'forecast', level: 'predictive' }
  ];

  function findPage(id) {
    return RF.pages.filter(function (page) { return page.id === id; })[0];
  }

  function areaCards(container, data) {
    var cards = AREAS.map(function (area) {
      var page = findPage(area.id);
      var insights = (data.insights && data.insights[area.id]) || [];
      var insight = insights.filter(function (item) { return item.level === area.level; })[0] || insights[0];
      if (!page || !insight) return null;
      return html('article', { className: 'card area-card' }, [
        html('p', { className: 'area-name' }, [RF.icon(page.icon, 16), html('span', { text: page.nav })]),
        html('h3', { className: 'area-title', text: insight.title }),
        html('p', { className: 'area-text', text: insight.text }),
        html('a', { className: 'area-link', href: '#' + page.id }, [
          html('span', { text: 'Xem trang ' + page.nav }),
          RF.icon('right', 16)
        ])
      ]);
    });
    container.appendChild(
      html('section', { className: 'section', 'aria-labelledby': 'summary-areas' }, [
        sectionHead('Theo từng góc nhìn', 'summary-areas', 'Một kết luận chính của mỗi trang'),
        html('div', { className: 'area-grid' }, cards)
      ])
    );
  }

  // Từ dữ liệu đến quyết định: bốn bước, mỗi bước một dòng tóm tắt và đường dẫn tới phần chi tiết.
  function flowSection(container, data) {
    var summary = data.forecast.summary;
    var counts = data.meta.row_counts;
    var tables = Object.keys(counts);
    var rows = sum(tables.map(function (name) { return counts[name]; }));
    var skill = summary.evaluation.Revenue;
    var steps = [
      {
        label: 'Đầu vào',
        title: tables.length + ' bảng dữ liệu vận hành',
        lines: [
          fmt.shortDate(data.meta.history_start) + ' – ' + fmt.shortDate(data.meta.history_end) + ' · ' + fmt.number(rows) + ' dòng',
          'Đơn hàng, sản phẩm, khách, khuyến mãi, giao hàng, tồn kho, lưu lượng web'
        ],
        link: { href: '#method/method-data', text: 'Danh mục bảng' }
      },
      {
        label: 'Xử lý',
        title: 'Kiểm định, phân tích, dự báo',
        lines: [
          'Dữ liệu sai giả định thì pipeline dừng, không ra số sai',
          'Ba mô hình trộn thành ensemble, kiểm định trên ba giai đoạn mô hình chưa thấy'
        ],
        link: { href: '#method/method-steps', text: 'Quy trình' }
      },
      {
        label: 'Đầu ra',
        title: 'Dự báo từng ngày, ' + summary.horizon_days + ' ngày tới',
        lines: [
          'Doanh thu và giá vốn ' + fmt.shortDate(summary.start) + ' → ' + fmt.shortDate(summary.end) + ', kèm khoảng 80% và 95%',
          'Nhận định, đề xuất và bảng số liệu tải CSV cho năm góc nhìn'
        ],
        link: { href: '#forecast', text: 'Trang Dự báo' }
      },
      {
        label: 'Ứng dụng',
        title: 'Kế hoạch của sáu bộ phận',
        lines: [
          'Ngân sách, nhập hàng, khuyến mãi, giữ chân khách, giá sản phẩm, giao hàng',
          'Sai số thấp hơn cách lấy số năm trước ' + fmt.number(skill.skill_min, 0) + '–' + fmt.number(skill.skill_max, 0) + '%'
        ],
        link: { href: '#summary/summary-use', text: 'Cách dùng' }
      }
    ];
    container.appendChild(
      html('section', { className: 'section', 'aria-labelledby': 'summary-flow' }, [
        sectionHead('Từ dữ liệu đến quyết định', 'summary-flow', 'Dữ liệu nào đi vào, kết quả nào đi ra, dùng vào việc gì'),
        html('ol', { className: 'flow' }, steps.map(function (step, index) {
          return html('li', { className: 'card flow-step' }, [
            html('p', { className: 'flow-label' }, [
              html('span', { className: 'flow-number', text: String(index + 1) }),
              html('span', { text: step.label })
            ]),
            html('h3', { className: 'flow-title', text: step.title }),
            html('ul', { className: 'flow-lines' }, step.lines.map(function (line) {
              return html('li', { text: line });
            })),
            html('a', { className: 'area-link', href: step.link.href }, [
              html('span', { text: step.link.text }),
              RF.icon('right', 16)
            ])
          ]);
        }))
      ])
    );
  }

  // Mỗi bộ phận: quyết định cần đưa ra, đầu ra của dashboard dùng cho quyết định đó, việc nên làm
  // (lấy từ nhận định cấp "đề xuất" của trang tương ứng) và trang chứa bằng chứng.
  var USES = [
    {
      decision: 'Ngân sách và dòng tiền',
      who: 'Tài chính',
      uses: 'Doanh thu, giá vốn dự báo theo tháng; khoảng 80% và 95% theo ngày',
      page: 'forecast'
    },
    {
      decision: 'Định hướng lợi nhuận',
      who: 'Ban giám đốc',
      uses: 'Biên lợi nhuận gộp theo năm, theo danh mục, khi có và không khuyến mãi',
      page: 'revenue'
    },
    {
      decision: 'Nhập hàng và tồn kho',
      who: 'Mua hàng, kho',
      uses: 'Giá vốn dự báo theo ngày, số ngày tồn kho, tỷ lệ hết hàng và tồn dư',
      page: 'operations'
    },
    {
      decision: 'Lịch và mức khuyến mãi',
      who: 'Marketing',
      uses: 'Biên lợi nhuận của từng chương trình, số đơn trên 100 phiên truy cập',
      page: 'marketing'
    },
    {
      decision: 'Giữ chân khách hàng',
      who: 'Chăm sóc khách hàng',
      uses: 'Phân khúc RFM, tỷ lệ quay lại theo thế hệ khách',
      page: 'customers'
    },
    {
      decision: 'Giá và danh mục sản phẩm',
      who: 'Ngành hàng',
      uses: 'Lợi nhuận từng mã, tỷ lệ và lý do trả hàng',
      page: 'products'
    }
  ];

  // Trang Dự báo không có nhận định "đề xuất": việc nên làm cho tài chính dựng từ chính các con số
  // dự báo, để luôn khớp với tệp dữ liệu.
  function budgetAdvice(data) {
    var summary = data.forecast.summary;
    var band = summary.intervals.Revenue['80'];
    var year = String(summary.forecast_year);
    var text = 'Lập ngân sách ' + year + ' quanh mức dự báo ' + fmt.compact(summary.revenue_2023) +
      ' doanh thu (' + fmt.percent(summary.revenue_2023_vs_latest_pct, 1, true) + ' so với năm trước), biên gộp ' +
      fmt.percent(summary.margin_2023_pct) + '. Một ngày có thể lệch ' + fmt.percent(band.lower_pct, 0, true) +
      ' đến ' + fmt.percent(band.upper_pct, 0, true) + ' so với dự báo (khoảng 80%), nên giữ dự phòng tiền mặt thay vì chi sát con số dự báo.';
    if (summary.blowout_month) {
      text += ' Tháng ' + summary.blowout_month.label + ' dự báo biên gộp ' + fmt.percent(summary.blowout_month.gross_margin_pct) + '.';
    }
    return { title: 'Lập kế hoạch theo tháng, có dự phòng', text: text };
  }

  function useSection(container, data) {
    var items = USES.map(function (use) {
      var page = findPage(use.page);
      var advice = use.page === 'forecast'
        ? budgetAdvice(data)
        : ((data.insights && data.insights[use.page]) || []).filter(function (item) { return item.level === 'prescriptive'; })[0];
      if (!page || !advice) return null;
      return html('li', { className: 'use' }, [
        html('div', { className: 'use-who' }, [
          html('h3', { className: 'use-decision', text: use.decision }),
          html('p', { className: 'use-team' }, [RF.icon(page.icon, 15), html('span', { text: use.who })]),
          html('a', { className: 'use-link', href: '#' + page.id }, [
            html('span', { text: 'Bằng chứng: ' + page.nav }),
            RF.icon('right', 15)
          ])
        ]),
        html('dl', { className: 'use-body' }, [
          html('div', { className: 'use-row' }, [
            html('dt', { text: 'Dùng số nào' }),
            html('dd', { text: use.uses })
          ]),
          html('div', { className: 'use-row' }, [
            html('dt', { text: 'Nên làm' }),
            html('dd', {}, [
              html('strong', { text: advice.title + '. ' }),
              advice.text
            ])
          ])
        ])
      ]);
    });
    container.appendChild(
      html('section', { className: 'section', 'aria-labelledby': 'summary-use' }, [
        sectionHead('Dùng kết quả cho quyết định nào', 'summary-use', 'Ai dùng, dùng số nào, nên làm gì, bằng chứng ở đâu'),
        html('ol', { className: 'card use-list' }, items)
      ])
    );
  }

  function noteList(lines) {
    return html('ul', { className: 'note-list' }, lines.map(function (line) {
      return html('li', {}, typeof line === 'string' ? [line] : line);
    }));
  }

  // Giới hạn cần biết trước khi dựa vào con số, và cách chạy lại với dữ liệu mới của doanh nghiệp.
  function practiceSection(container) {
    container.appendChild(
      html('section', { className: 'section', 'aria-labelledby': 'summary-practice' }, [
        sectionHead('Trước khi dùng', 'summary-practice'),
        html('div', { className: 'two-col' }, [
          panel('Giới hạn cần biết', [
            noteList([
              'Dự báo chỉ dựa vào lịch và mùa vụ của quá khứ. Khi đổi giá, đổi chính sách khuyến mãi hay đứt nguồn hàng, cần điều chỉnh con số bằng tay.',
              'Doanh thu và giá vốn được dự báo riêng: không lấy biên lợi nhuận suy ra từ hai con số làm chỉ tiêu cứng.',
              'Độ tin cậy của khoảng dự báo mới được kiểm chứng cho 12 tháng đầu.'
            ])
          ]),
          panel('Cập nhật với dữ liệu mới', [
            noteList([
              ['Đặt 14 tệp CSV cùng cấu trúc vào thư mục ', html('code', { text: 'data/raw/' }), ': 13 bảng dữ liệu và danh sách ngày cần dự báo.'],
              ['Chạy một lệnh: ', html('code', { text: 'python -m retail_forecasting run' }), ' (kiểm định → phân tích → dự báo → dashboard).'],
              ['Mở lại ', html('code', { text: 'web/index.html' }), ': mọi trang đọc số liệu mới. Dữ liệu sai giả định thì pipeline dừng và báo lỗi.']
            ])
          ])
        ])
      ])
    );
  }

  function summaryPage(data) {
    var revenue = data.kpis.revenue;
    var customers = data.kpis.customers;
    var forecast = data.forecast;
    var summary = forecast.summary;
    var history = data.revenue.monthly;
    var future = forecast.monthly.filter(function (row) { return row.is_full_month; });
    var months = pluck(history, 'year_month').concat(pluck(future, 'year_month'));
    var blanks = function (count) { return Array.apply(null, Array(count)).map(function () { return null; }); };
    var fullYears = data.revenue.annual.filter(function (year) { return year.is_full_year; });
    var latestYear = String(summary.forecast_year - 1);
    var nextYear = String(summary.forecast_year);
    var inYear = function (rows, year) {
      return sum(rows.filter(function (row) { return row.year_month.slice(0, 4) === year; }).map(function (row) { return row.revenue; }));
    };
    var latestTotal = inYear(history, latestYear);
    var nextTotal = inYear(forecast.monthly, nextYear);

    return {
      kpis: [
        {
          label: 'Doanh thu ' + revenue.latest_year,
          term: 'revenue',
          value: fmt.compact(revenue.revenue),
          delta: delta(revenue.revenue_yoy_pct, 'so với ' + revenue.prior_year, true),
          spark: {
            values: pluck(fullYears, 'revenue'),
            label: 'Xu hướng doanh thu ' + fullYears[0].year + '–' + revenue.latest_year
          }
        },
        {
          label: 'Biên lợi nhuận gộp ' + revenue.latest_year,
          term: 'gross_margin',
          value: fmt.percent(revenue.gross_margin_pct),
          delta: delta(revenue.gross_margin_pp_delta, 'so với ' + revenue.prior_year, true, 'điểm %')
        },
        {
          label: 'Khách đang hoạt động',
          term: 'active',
          value: fmt.percent(customers.active_pct),
          note: fmt.number(customers.active_customers) + ' khách · ' + fmt.percent(customers.churn_rate_pct) + ' đã hoặc sắp rời bỏ'
        },
        {
          label: 'Doanh thu dự báo ' + nextYear,
          term: 'ensemble',
          value: fmt.compact(nextTotal),
          delta: delta((nextTotal / latestTotal - 1) * 100, 'so với thực tế ' + latestYear, true)
        }
      ],
      chartsTitle: 'Xu hướng chính',
      charts: [
        {
          id: 'summary-trend',
          source: ['sales'],
          derived: 'phần dự báo do ensemble tính',
          term: 'revenue',
          type: 'line',
          wide: true,
          height: 300,
          title: 'Doanh thu theo tháng: lịch sử và dự báo',
          subtitle: 'Tổng theo tháng · dự báo của ensemble bắt đầu từ ' + fmt.monthLabel(future[0].year_month).toLowerCase(),
          x: months,
          xKind: 'month',
          xTitle: 'Tháng',
          tooltipTitle: fmt.monthLabel,
          valueFormat: compact,
          marker: { index: history.length, label: 'Bắt đầu dự báo' },
          series: [
            { name: 'Thực tế', color: 'series-1', values: pluck(history, 'revenue').concat(blanks(future.length)) },
            { name: 'Dự báo', color: 'series-2', values: blanks(history.length).concat(pluck(future, 'revenue')) }
          ],
          note: 'Khoảng dự báo, độ chính xác của mô hình và giá vốn dự báo có ở trang Dự báo.'
        }
      ],
      overview: function (container) {
        flowSection(container, data);
      },
      extra: function (container) {
        areaCards(container, data);
        useSection(container, data);
        practiceSection(container);
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Trang Thuật ngữ                                                     */
  /* ------------------------------------------------------------------ */

  function glossaryPage(container) {
    container.appendChild(
      html('div', { className: 'glossary-grid' }, RF.glossary.groups.map(function (group, index) {
        var titleId = 'glossary-group-' + index;
        return html('section', { className: 'card glossary-group', 'aria-labelledby': titleId }, [
          html('h2', { className: 'glossary-group-title', id: titleId, text: group.name }),
          html('dl', {}, group.terms.map(function (term) {
            return html('div', { className: 'glossary-term', id: 'term-' + term.key }, [
              html('dt', { text: term.term }),
              html('dd', { text: term.text })
            ]);
          }))
        ]);
      }))
    );
  }

  /* ------------------------------------------------------------------ */
  /* Danh mục trang (thứ tự ở đây là thứ tự trên thanh điều hướng)       */
  /* ------------------------------------------------------------------ */

  RF.pages = [
    {
      id: 'summary',
      nav: 'Tóm tắt',
      icon: 'summary',
      group: 'Tổng quan',
      title: 'Bức tranh chung trong một trang',
      lead: 'Các con số quan trọng nhất, dữ liệu đi vào và kết quả đi ra, xu hướng doanh thu kèm dự báo, và cách từng bộ phận dùng kết quả.',
      build: summaryPage
    },
    {
      id: 'revenue',
      nav: 'Doanh thu',
      icon: 'revenue',
      group: 'Phân tích',
      title: 'Mười năm kinh doanh ra sao, lợi nhuận có bền vững?',
      lead: 'Doanh thu, giá vốn và lợi nhuận gộp của toàn bộ đơn hàng trong giai đoạn lịch sử, cùng quy luật mùa vụ.',
      build: revenuePage
    },
    {
      id: 'customers',
      nav: 'Khách hàng',
      icon: 'customers',
      group: 'Phân tích',
      title: 'Ai là khách hàng giá trị, ai đang rời đi?',
      lead: 'Phân khúc RFM (độ gần, tần suất, giá trị mua) và tỷ lệ quay lại theo thế hệ khách. Không tính đơn bị huỷ.',
      build: customersPage
    },
    {
      id: 'products',
      nav: 'Sản phẩm',
      icon: 'products',
      group: 'Phân tích',
      title: 'Bán gì hiệu quả, vì sao hàng bị trả?',
      lead: 'Doanh thu và biên lợi nhuận theo danh mục, tỷ lệ và lý do trả hàng, các mã lãi nhất và lỗ nhất.',
      build: productsPage
    },
    {
      id: 'marketing',
      nav: 'Marketing',
      icon: 'marketing',
      group: 'Phân tích',
      title: 'Khuyến mãi có đáng không, kênh nào hiệu quả?',
      lead: 'Tác động của khuyến mãi lên biên lợi nhuận và giá trị đơn, tỷ lệ chuyển đổi và cơ cấu kênh đặt hàng.',
      build: marketingPage
    },
    {
      id: 'operations',
      nav: 'Vận hành',
      icon: 'operations',
      group: 'Phân tích',
      title: 'Giao hàng và tồn kho có vấn đề gì?',
      lead: 'Thời gian giao hàng theo vùng và sức khoẻ tồn kho qua các lượt kiểm kê cuối tháng.',
      build: operationsPage
    },
    {
      id: 'forecast',
      nav: 'Dự báo',
      icon: 'forecast',
      group: 'Dự báo',
      title: 'Doanh thu và giá vốn 18 tháng tới sẽ ra sao?',
      lead: 'Ensemble ba mô hình trên 80 đặc trưng thuần lịch, kiểm định theo thời gian trên ba fold, kèm khoảng dự báo 80% và 95%.',
      defaults: { target: 'Revenue', fold: 'A_2022_primary', interval: '80' },
      filters: forecastFilters,
      build: forecastPage
    },
    {
      id: 'method',
      nav: 'Phương pháp',
      icon: 'method',
      group: 'Tài liệu',
      title: 'Dashboard này được xây dựng như thế nào?',
      lead: 'Nguồn dữ liệu, quy trình xử lý từ dữ liệu thô đến trang web, cách kiểm định mô hình, tài liệu tham khảo và các nguyên tắc thiết kế đã áp dụng.',
      render: methodPage
    },
    {
      id: 'glossary',
      nav: 'Thuật ngữ',
      icon: 'glossary',
      group: 'Tài liệu',
      title: 'Thuật ngữ dùng trong dashboard',
      lead: 'Giải thích ngắn bằng ngôn ngữ thường ngày, bám đúng cách dự án tính các con số. Nút giải thích cạnh mỗi chỉ số và biểu đồ mở nhanh từng mục ở đây.',
      render: glossaryPage
    }
  ];
})(window);
