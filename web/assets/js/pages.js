/**
 * Định nghĩa nội dung từng trang của dashboard.
 *
 * Mỗi trang là một đối tượng thuần dữ liệu:
 *   { id, nav, icon, group, title, defaults?, filters?(state), caveats?(data),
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
          }]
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
          cellHeight: 38
        },
        {
          id: 'products-return-reasons',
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
          }
        },
        {
          id: 'marketing-promo-aov',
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
            ' số lượt kiểm kê, nhưng tỷ lệ đáp ứng tụt mạnh ở các nhóm này.'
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
        legend: 'Chỉ tiêu',
        value: state.target,
        options: Object.keys(TARGETS).map(function (key) {
          return { value: key, label: TARGETS[key].name };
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

    var coverage = summary.intervals.coverage;
    var daily = forecast.daily;
    var intervalTitle = state.interval === 'both' ? 'khoảng dự báo 80% và 95%' : 'khoảng dự báo ' + (state.interval === '95' ? '95%' : '80%');
    var yearRows = future.filter(function (row) { return row.year_month.slice(0, 4) === nextYear; });
    var pick = function (direction) {
      return yearRows.reduce(function (best, row) { return !best || (row[key] - best[key]) * direction > 0 ? row : best; }, null);
    };
    var peak = pick(1);
    var trough = pick(-1);

    // Thử dự báo lại 2021–2022: dự báo làm khi chưa biết số các năm đó, cộng theo tháng để đặt cạnh thực tế.
    var errors = RF.core.monthlyErrors(forecast.oof, TRIED_FOLDS, state.target);
    var tried = monthlyTried(forecast.oof, state.target);

    return {
      kpis: [
        {
          label: target.name + ' dự báo năm ' + nextYear,
          value: fmt.compact(nextTotal),
          delta: delta((nextTotal / latestTotal - 1) * 100, 'so với thực tế ' + latestYear, state.target === 'Revenue' ? true : null)
        },
        {
          label: 'Tháng cao điểm năm ' + nextYear,
          value: fmt.monthLabel(peak.year_month),
          note: fmt.compact(peak[key]) + ' · gấp ' + fmt.number(peak[key] / trough[key], 1) + ' lần tháng thấp điểm'
        },
        {
          label: 'Tháng thấp điểm năm ' + nextYear,
          value: fmt.monthLabel(trough.year_month),
          note: fmt.compact(trough[key])
        },
        {
          label: 'Lệch trung bình mỗi tháng',
          value: '±' + fmt.percent(errors.mape * 100),
          note: 'Khi thử dự báo lại ' + errors.months.length + ' tháng của 2021–2022'
        }
      ],
      charts: [
        {
          id: 'forecast-monthly',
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
          bands: intervalBands(daily, key, state.interval)
        },
        {
          id: 'forecast-backtest',
          type: 'line',
          wide: true,
          title: 'Thử dự báo lại 2021–2022',
          subtitle: target.name + ' theo tháng: dự báo làm như chưa biết trước, đặt cạnh số thực tế',
          x: pluck(tried, 'month'),
          xKind: 'month',
          xTitle: 'Tháng',
          tooltipTitle: fmt.monthLabel,
          valueFormat: compact,
          series: [
            { name: 'Thực tế', color: 'series-1', values: pluck(tried, 'actual') },
            { name: 'Dự báo thử', color: 'series-2', values: pluck(tried, 'predicted') }
          ],
          note: 'Tổng mỗi tháng lệch thực tế trung bình ' + fmt.percent(errors.mape * 100) + '; ' +
            (errors.below(1.1) - errors.below(0.9)) + '/' + errors.months.length + ' tháng lệch không quá 10%.'
        }
      ]
    };
  }

  // Hai năm dự báo thử liền nhau (2021 và 2022): không năm nào được dùng để dựng dự báo cho chính nó.
  var TRIED_FOLDS = ['B_2021_stability', 'A_2022_primary'];

  /** Dự báo thử và thực tế, cộng theo tháng, nối hai năm thử lại theo thứ tự thời gian. */
  function monthlyTried(oof, targetKey) {
    var rows = [];
    TRIED_FOLDS.forEach(function (fold) {
      var part = oof[fold];
      var byMonth = {};
      part.date.forEach(function (date, index) {
        var month = date.slice(0, 7);
        if (!byMonth[month]) {
          byMonth[month] = { month: month, actual: 0, predicted: 0 };
          rows.push(byMonth[month]);
        }
        byMonth[month].actual += part[targetKey].actual[index];
        byMonth[month].predicted += part[targetKey].ensemble_calibrated[index];
      });
    });
    return rows;
  }

  function sectionHead(title, id, note) {
    return html('div', { className: 'section-head' }, [
      html('h2', { className: 'section-title', id: id, text: title }),
      note ? html('p', { className: 'section-note', text: note }) : null
    ]);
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
        sectionHead('Theo từng góc nhìn', 'summary-areas'),
        html('div', { className: 'area-grid' }, cards)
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
          term: 'calendar_features',
          value: fmt.compact(nextTotal),
          delta: delta((nextTotal / latestTotal - 1) * 100, 'so với thực tế ' + latestYear, true)
        }
      ],
      chartsTitle: 'Xu hướng chính',
      charts: [
        {
          id: 'summary-trend',
          term: 'revenue',
          type: 'line',
          wide: true,
          height: 300,
          title: 'Doanh thu theo tháng: lịch sử và dự báo',
          subtitle: 'Tổng theo tháng · dự báo bắt đầu từ ' + fmt.monthLabel(future[0].year_month).toLowerCase(),
          x: months,
          xKind: 'month',
          xTitle: 'Tháng',
          tooltipTitle: fmt.monthLabel,
          valueFormat: compact,
          marker: { index: history.length, label: 'Bắt đầu dự báo' },
          series: [
            { name: 'Thực tế', color: 'series-1', values: pluck(history, 'revenue').concat(blanks(future.length)) },
            { name: 'Dự báo', color: 'series-2', values: blanks(history.length).concat(pluck(future, 'revenue')) }
          ]
        }
      ],
      extra: function (container) {
        areaCards(container, data);
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Danh mục trang (thứ tự ở đây là thứ tự trên thanh điều hướng)       */
  /* ------------------------------------------------------------------ */
  /* Ứng dụng 1 — Khách ưu tiên                                          */
  /* ------------------------------------------------------------------ */

  var CUSTOMER_ACTIONS = {
    keep: 'Giữ chân, ưu đãi riêng',
    nurture: 'Chăm sóc định kỳ',
    reactivate: 'Kích hoạt có chọn lọc',
    low_cost: 'Kênh chi phí thấp'
  };
  RF.customerActions = CUSTOMER_ACTIONS; // dùng lại ở công cụ Xếp hạng khách (tools.js)

  function groupName(decile) { return 'Nhóm ' + decile; }

  function signedPercent(value) { return fmt.percent(value, 1, true); }

  function priorityPage(data) {
    var p = data.priority;
    var backtest = p.backtest;
    var latest = backtest[backtest.length - 1];
    var plan = p.plan;
    var check = p.check;
    var nextYear = latest.year + 1;
    var groups = plan.map(function (row) { return groupName(row.decile); });
    var years = pluck(backtest, 'year').map(String);
    var expected = sum(pluck(plan, 'expected_revenue'));

    return {
      kpis: [
        {
          label: '10% khách đầu bảng',
          term: 'customer_rank',
          value: fmt.percent(latest.rfm_10 * 100),
          note: 'doanh thu khách cũ năm ' + latest.year + ', xếp hạng bằng dữ liệu đến ' + (latest.year - 1)
        },
        {
          label: '30% khách đầu bảng',
          term: 'customer_rank',
          value: fmt.percent(latest.rfm_30 * 100),
          note: 'doanh thu khách cũ năm ' + latest.year
        },
        {
          label: 'Mua lại ở nhóm 1',
          value: fmt.percent(latest.top_buyer_rate * 100),
          note: 'Nhóm 10: ' + fmt.percent(latest.bottom_buyer_rate * 100) + ' · năm ' + latest.year
        },
        {
          label: 'Dự kiến ' + nextYear + ' từ khách cũ',
          value: fmt.compact(expected),
          note: fmt.number(sum(pluck(plan, 'expected_buyers'))) + ' khách mua lại · năm ' + latest.year +
            ' cách tính này lệch ' + signedPercent(latest.rule_revenue_error * 100)
        }
      ],
      charts: [
        {
          id: 'priority-backtest',
          term: 'customer_rank',
          type: 'bar',
          wide: true,
          title: 'Kiểm chứng ' + backtest.length + ' năm: phần doanh thu năm sau từ 10% khách được chọn',
          subtitle: 'Chọn khách bằng dữ liệu trước năm đó, đo bằng doanh thu thực tế của năm đó',
          categories: years,
          xTitle: 'Năm',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [
            { name: 'Xếp hạng của dashboard', color: 'series-1', values: backtest.map(function (row) { return row.rfm_10 * 100; }) },
            { name: 'Chỉ theo lần mua gần nhất', color: 'series-2', values: backtest.map(function (row) { return row.recency_10 * 100; }) },
            { name: 'Chọn ngẫu nhiên', color: 'ink-2', values: backtest.map(function () { return 10; }) }
          ]
        },
        {
          id: 'priority-check',
          type: 'bar',
          title: 'Dự kiến so với thực tế năm ' + latest.year,
          subtitle: 'Doanh thu theo nhóm; dự kiến lấy kết quả năm ' + (latest.year - 1) + ' của từng nhóm',
          categories: check.map(function (row) { return String(row.decile); }),
          xTitle: 'Nhóm',
          tooltipTitle: function (value) { return 'Nhóm ' + value; },
          valueFormat: compact,
          series: [
            { name: 'Dự kiến', color: 'series-2', values: pluck(check, 'predicted_revenue') },
            { name: 'Thực tế', color: 'series-1', values: pluck(check, 'revenue') }
          ]
        },
        {
          id: 'priority-buyers',
          type: 'bar',
          valueLabels: true,
          title: 'Tỷ lệ mua lại năm ' + latest.year + ' theo nhóm',
          subtitle: 'Phần khách của nhóm có ít nhất một đơn trong năm',
          categories: check.map(function (row) { return String(row.decile); }),
          xTitle: 'Nhóm',
          tooltipTitle: function (value) { return 'Nhóm ' + value; },
          valueFormat: percent,
          tickFormat: percentTick,
          series: [{ name: 'Tỷ lệ mua lại', color: 'series-1', values: check.map(function (row) { return row.buyer_rate * 100; }) }]
        },
        {
          id: 'priority-plan',
          type: 'bar',
          wide: true,
          valueLabels: true,
          title: 'Kế hoạch ' + nextYear + ': doanh thu dự kiến từ khách cũ theo nhóm',
          subtitle: 'Xếp hạng bằng dữ liệu đến ' + fmt.shortDate(data.meta.history_end),
          categories: groups,
          xTitle: 'Nhóm',
          valueFormat: compact,
          series: [{ name: 'Doanh thu dự kiến', color: 'series-1', values: pluck(plan, 'expected_revenue') }],
          table: {
            columns: ['Nhóm', 'Số khách', 'Khả năng mua lại', 'Khách mua lại dự kiến', 'Doanh thu dự kiến', 'Tỷ trọng', 'Việc nên làm'],
            rows: plan.map(function (row) {
              return [
                groupName(row.decile), fmt.number(row.customers), fmt.percent(row.buy_probability * 100),
                fmt.number(row.expected_buyers), fmt.compact(row.expected_revenue, 1),
                fmt.percent(row.revenue_share * 100), CUSTOMER_ACTIONS[row.action] || row.action
              ];
            })
          }
        }
      ],
      extra: function (container) {
        container.appendChild(RF.tools.section('Áp dụng cho dữ liệu của bạn', 'priority-apply', null, [
          html('div', { className: 'card panel apply-panel' }, [
            html('p', { className: 'apply-text', text: 'Lập danh sách khách theo 10 nhóm từ tệp đơn hàng của doanh nghiệp, kèm kiểm chứng trên chính dữ liệu đó.' }),
            html('a', { className: 'button', href: '#customer-tool', text: 'Mở công cụ Xếp hạng khách' })
          ])
        ]));
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Ứng dụng 2 — Mã hàng ưu tiên                                        */
  /* ------------------------------------------------------------------ */

  var PATTERNS = ['smooth', 'erratic', 'intermittent', 'lumpy'];
  var PATTERN_LABELS = {
    smooth: 'Bán đều',
    erratic: 'Dao động mạnh',
    intermittent: 'Ngắt quãng',
    lumpy: 'Ngắt quãng, dao động mạnh'
  };
  var PATTERN_SHORT = { smooth: 'Đều', erratic: 'Dao động', intermittent: 'Ngắt quãng', lumpy: 'Ngắt quãng + dao động' };

  function skuAction(abc, pattern) {
    if (abc === 'A') return pattern === 'smooth' || pattern === 'erratic' ? 'Giữ đủ hàng, đặt định kỳ theo dự báo' : 'Giữ tồn nhỏ, đặt theo đơn thực tế';
    if (abc === 'B') return 'Theo dõi hằng tháng';
    return 'Hạn chế nhập thêm';
  }

  function skuRows(skus) {
    return skus.rank.map(function (rank, i) {
      return {
        rank: rank, id: skus.product_id[i], name: skus.product_name[i], category: skus.category[i],
        size: skus.size[i], color: skus.color[i], abc: skus.abc[i], pattern: skus.pattern[i],
        revenue: skus.revenue[i], share: skus.revenue_share[i], weeks: skus.selling_weeks[i],
        stockout: skus.stockout_days[i]
      };
    });
  }

  function skuList(container, rows, year) {
    var state = { abc: 'A' };
    var body = html('div', { className: 'sku-list' });
    var columns = ['Hạng', 'Sản phẩm', 'Nhóm', 'Nhịp bán', 'Doanh thu ' + year, 'Tỷ trọng', 'Ngày hết hàng', 'Việc nên làm'];
    function picked() {
      return rows.filter(function (row) { return state.abc === 'all' || row.abc === state.abc; });
    }
    function draw() {
      var list = picked();
      var shown = list.slice(0, 50);
      body.replaceChildren(
        RF.tools.dataTable('Danh sách mã', columns, shown.map(function (row) {
          return [
            String(row.rank), row.name + ' · ' + row.size + ' · ' + row.color, row.abc,
            PATTERN_LABELS[row.pattern] || row.pattern, fmt.compact(row.revenue, 1), fmt.percent(row.share, 2),
            row.stockout === null ? '–' : fmt.number(row.stockout), skuAction(row.abc, row.pattern)
          ];
        })),
        html('p', { className: 'panel-note', text: list.length > shown.length ? 'Hiện ' + shown.length + '/' + list.length + ' mã · tải CSV để có đủ' : list.length + ' mã' })
      );
    }
    var filter = RF.tools.segmented('Nhóm', 'sku-abc', [
      { value: 'A', label: 'Nhóm A' },
      { value: 'B', label: 'Nhóm B' },
      { value: 'C', label: 'Nhóm C' },
      { value: 'all', label: 'Tất cả' }
    ], state.abc, function (value) { state.abc = value; draw(); });
    var download = RF.tools.button('Tải danh sách (CSV)', 'download', function () {
      var list = picked();
      RF.tools.downloadCsv('ma-hang-uu-tien-' + (year + 1) + (state.abc === 'all' ? '' : '-nhom-' + state.abc.toLowerCase()) + '.csv',
        ['Hạng', 'Mã', 'Sản phẩm', 'Cỡ', 'Màu', 'Danh mục', 'Nhóm', 'Nhịp bán', 'Doanh thu ' + year, 'Tỷ trọng (%)', 'Số tuần có bán', 'Ngày hết hàng ' + year, 'Việc nên làm'],
        list.map(function (row) {
          return [row.rank, row.id, row.name, row.size, row.color, row.category, row.abc, PATTERN_LABELS[row.pattern] || row.pattern,
            RF.tools.rawNumber(row.revenue), RF.tools.rawNumber(row.share), row.weeks, row.stockout === null ? '' : row.stockout,
            skuAction(row.abc, row.pattern)];
        }));
    });
    container.appendChild(RF.tools.section('Danh sách mã cho năm ' + (year + 1), 'assortment-list', null, [
      html('div', { className: 'card panel' }, [
        html('div', { className: 'list-toolbar' }, [filter, download]),
        body
      ])
    ]));
    draw();
  }

  function assortmentPage(data) {
    var a = data.assortment;
    var rows = skuRows(a.skus);
    var persistence = a.persistence;
    var latest = persistence[persistence.length - 1];
    var year = latest.next_year;
    var stock = {};
    a.stockouts.forEach(function (row) { stock[row.abc] = row; });
    var byPattern = {};
    a.forecastability.filter(function (row) { return row.by === 'pattern'; }).forEach(function (row) { byPattern[row.group] = row; });
    var aRows = rows.filter(function (row) { return row.abc === 'A'; });
    var top = rows.slice(0, 15);
    var classes = ['A', 'B', 'C'];
    var counts = classes.map(function (abc) {
      return PATTERNS.map(function (pattern) {
        return rows.filter(function (row) { return row.abc === abc && row.pattern === pattern; }).length;
      });
    });
    var others = PATTERNS.slice(1).map(function (key) { return byPattern[key] ? byPattern[key].wape * 100 : null; })
      .filter(function (value) { return value !== null; });

    return {
      kpis: [
        {
          label: 'Mã nhóm A năm ' + year,
          term: 'abc',
          value: fmt.number(aRows.length),
          note: fmt.percent(aRows.length / rows.length * 100) + ' số mã có bán · 80% doanh thu'
        },
        {
          label: 'Nhóm A năm trước giữ được',
          value: fmt.percent(latest.next_year_share * 100),
          note: 'doanh thu ' + year + ' · ' + persistence.length + ' năm thử: ' +
            fmt.percent(Math.min.apply(null, pluck(persistence, 'next_year_share')) * 100) + '–' +
            fmt.percent(Math.max.apply(null, pluck(persistence, 'next_year_share')) * 100)
        },
        {
          label: 'Ngày hết hàng mỗi mã nhóm A',
          term: 'stockout',
          value: fmt.number(stock.A.stockout_days, 1) + ' ngày',
          note: 'Nhóm C: ' + fmt.number(stock.C.stockout_days, 1) + ' ngày · năm ' + year
        },
        {
          label: 'Lệch dự báo mã bán đều',
          term: 'demand_pattern',
          value: fmt.percent(byPattern.smooth.wape * 100),
          note: 'Mã ngắt quãng, dao động: ' + fmt.percent(Math.min.apply(null, others)) + '–' + fmt.percent(Math.max.apply(null, others))
        }
      ],
      charts: [
        {
          id: 'assortment-persistence',
          term: 'abc',
          type: 'bar',
          wide: true,
          title: 'Kiểm chứng ' + persistence.length + ' năm: nhóm A năm trước tạo bao nhiêu doanh thu năm sau',
          subtitle: 'Nhóm A chọn theo doanh thu năm trước; so với phần số mã của nhóm đó',
          categories: persistence.map(function (row) { return row.year + '→' + row.next_year; }),
          xTitle: 'Năm',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [
            { name: '% doanh thu năm sau', color: 'series-1', values: persistence.map(function (row) { return row.next_year_share * 100; }) },
            { name: '% số mã', color: 'series-2', values: persistence.map(function (row) { return row.a_sku_share * 100; }) }
          ]
        },
        {
          id: 'assortment-stockouts',
          term: 'stockout',
          type: 'bar',
          valueLabels: true,
          title: 'Số ngày hết hàng năm ' + year + ' theo nhóm',
          subtitle: 'Trung bình mỗi mã, cộng 12 lần kiểm kê cuối tháng',
          categories: a.stockouts.map(function (row) { return 'Nhóm ' + row.abc; }),
          xTitle: 'Nhóm',
          valueFormat: function (value) { return fmt.number(value, 1) + ' ngày'; },
          series: [{ name: 'Ngày hết hàng', color: 'series-1', values: pluck(a.stockouts, 'stockout_days') }]
        },
        {
          id: 'assortment-forecastability',
          term: 'demand_pattern',
          type: 'bar',
          horizontal: true,
          valueLabels: true,
          title: 'Sai lệch dự báo năm ' + year + ' theo nhịp bán',
          subtitle: 'Dự báo = trung bình tháng năm trước; |thực tế − dự báo| / thực tế',
          categories: PATTERNS.filter(function (key) { return byPattern[key]; }).map(function (key) { return PATTERN_LABELS[key]; }),
          xTitle: 'Nhịp bán',
          valueFormat: percent,
          tickFormat: percentTick,
          series: [{ name: 'Sai lệch', color: 'series-1', values: PATTERNS.filter(function (key) { return byPattern[key]; }).map(function (key) { return byPattern[key].wape * 100; }) }]
        },
        {
          id: 'assortment-matrix',
          term: 'demand_pattern',
          type: 'heatmap',
          wide: true,
          title: 'Số mã theo nhóm và nhịp bán, năm ' + year,
          subtitle: 'Nhịp bán đo theo tuần',
          rows: classes.map(function (abc) { return 'Nhóm ' + abc; }),
          cols: PATTERNS.map(function (key) { return PATTERN_SHORT[key]; }),
          values: counts,
          rowTitle: 'Nhóm',
          colTitle: 'nhịp bán',
          valueName: 'số mã',
          valueFormat: whole,
          showValues: true,
          cellHeight: 44
        },
        {
          id: 'assortment-top',
          term: 'abc',
          type: 'bar',
          horizontal: true,
          wide: true,
          valueLabels: true,
          title: top.length + ' mã tạo doanh thu cao nhất năm ' + year,
          subtitle: 'Kèm nhịp bán và số ngày hết hàng trong bảng số liệu',
          categories: top.map(function (row) { return row.name + ' · ' + row.size + ' · ' + row.color; }),
          valueFormat: compact1,
          series: [{ name: 'Doanh thu', color: 'series-1', values: pluck(top, 'revenue') }],
          table: {
            columns: ['Sản phẩm', 'Danh mục', 'Nhịp bán', 'Doanh thu', 'Tỷ trọng', 'Ngày hết hàng'],
            rows: top.map(function (row) {
              return [row.name + ' · ' + row.size + ' · ' + row.color, row.category, PATTERN_LABELS[row.pattern],
                fmt.compact(row.revenue, 1), fmt.percent(row.share, 2), row.stockout === null ? '–' : fmt.number(row.stockout)];
            })
          }
        }
      ],
      extra: function (container) { skuList(container, rows, year); }
    };
  }

  /* ------------------------------------------------------------------ */

  RF.pages = [
    {
      id: 'summary',
      nav: 'Tóm tắt',
      icon: 'summary',
      group: 'Tổng quan',
      title: 'Bức tranh chung trong một trang',
      build: summaryPage
    },
    {
      id: 'revenue',
      nav: 'Doanh thu',
      icon: 'revenue',
      group: 'Phân tích',
      title: 'Mười năm kinh doanh ra sao, lợi nhuận có bền vững?',
      build: revenuePage,
      caveats: function () {
        return [
          'Doanh thu tính theo ngày đặt hàng, gồm cả đơn sau đó bị huỷ hoặc bị trả lại, và chưa trừ khoản giảm thêm trên đơn. Số tiền thực thu về thấp hơn con số trên trang.',
          'Lợi nhuận gộp mới chỉ trừ giá vốn, chưa trừ quảng cáo, lương, kho bãi hay phí giao hàng, nên chưa phải tiền lãi thật của doanh nghiệp.',
          'Năm 2012 chỉ có nửa cuối năm, nên các so sánh giữa các năm bắt đầu từ 2013.'
        ];
      }
    },
    {
      id: 'customers',
      nav: 'Khách hàng',
      icon: 'customers',
      group: 'Phân tích',
      title: 'Ai là khách hàng giá trị, ai đang rời đi?',
      build: customersPage,
      caveats: function (data) {
        return [
          'Phân khúc xếp khách theo thứ hạng so với những khách khác trong dữ liệu, không theo một ngưỡng cố định. Khi thêm dữ liệu mới, một khách có thể đổi nhóm dù cách mua không đổi.',
          '"Đã rời bỏ" nghĩa là lâu không mua tính đến ngày cuối của dữ liệu (' + fmt.shortDate(data.meta.history_end) + '). Một phần trong số này vẫn có thể quay lại.',
          'Thế hệ khách của những năm gần đây chưa được theo dõi đủ lâu (ô xám): đừng so tỷ lệ quay lại của họ với các năm cũ.'
        ];
      }
    },
    {
      id: 'products',
      nav: 'Sản phẩm',
      icon: 'products',
      group: 'Phân tích',
      title: 'Bán gì hiệu quả, vì sao hàng bị trả?',
      build: productsPage,
      caveats: function () {
        return [
          'Lãi lỗ của mỗi mã dùng một giá vốn duy nhất cho cả giai đoạn (giá vốn trong danh mục sản phẩm). Nếu giá nhập từng thay đổi, lãi lỗ của những năm cũ có thể khác.',
          'Lãi lỗ theo mã gồm mọi đơn, kể cả đơn bị huỷ, và chưa trừ khoản giảm thêm trên đơn, nên lãi thật của mã hay có khuyến mãi còn thấp hơn.',
          'Tỷ lệ trả hàng giữa các danh mục và kích cỡ chênh nhau rất ít. Điều đáng xem là lý do trả hàng, không phải danh mục nào trả nhiều hơn một chút.'
        ];
      }
    },
    {
      id: 'marketing',
      nav: 'Marketing',
      icon: 'marketing',
      group: 'Phân tích',
      title: 'Khuyến mãi có đáng không, kênh nào hiệu quả?',
      build: marketingPage,
      caveats: function () {
        return [
          'Biên lợi nhuận thấp ở hàng có khuyến mãi là điều nhìn thấy trong dữ liệu, chưa chứng minh khuyến mãi gây lỗ: dữ liệu không cho biết nếu không giảm giá thì bán được bao nhiêu. Muốn biết chắc, hãy thử tắt khuyến mãi ở một nhóm hàng một thời gian rồi so sánh.',
          'Tỷ lệ chuyển đổi là số ước tính cho toàn trang (tổng số đơn chia tổng số phiên truy cập), vì dữ liệu không cho biết đơn nào đến từ phiên nào. Dữ liệu truy cập bắt đầu từ 2013.',
          'Dữ liệu không có chi phí quảng cáo theo kênh, nên trang chưa trả lời được kênh nào đem về đơn hàng rẻ hơn.'
        ];
      }
    },
    {
      id: 'operations',
      nav: 'Vận hành',
      icon: 'operations',
      group: 'Phân tích',
      title: 'Giao hàng và tồn kho có vấn đề gì?',
      build: operationsPage,
      caveats: function () {
        return [
          'Tồn kho chỉ có số kiểm kê cuối mỗi tháng cho từng mã (kèm số ngày hết hàng trong tháng), không có số theo ngày, nên trang không thấy được hàng hết vào ngày nào.',
          'Cờ hết hàng và cờ tồn dư do dữ liệu gốc gắn sẵn. Một mã có thể dính cả hai trong cùng tháng: hết hàng vài ngày, cuối tháng lại tồn nhiều.',
          'Thời gian giao hàng gần như bằng nhau ở mọi vùng, nên dữ liệu không chỉ ra vùng nào giao chậm hơn.'
        ];
      }
    },
    {
      id: 'forecast',
      nav: 'Dự báo',
      icon: 'forecast',
      group: 'Dự báo',
      title: 'Doanh thu và giá vốn 18 tháng tới sẽ ra sao?',
      defaults: { target: 'Revenue', interval: '80' },
      filters: forecastFilters,
      build: forecastPage
    },
    {
      id: 'priority',
      nav: 'Khách ưu tiên',
      icon: 'target',
      group: 'Ứng dụng',
      title: 'Năm tới nên chăm sóc khách nào trước?',
      build: priorityPage,
      caveats: function (data) {
        var backtest = data.priority.backtest;
        var worst = backtest.reduce(function (a, b) { return (b.rule_revenue_error || 0) > (a.rule_revenue_error || 0) ? b : a; });
        return [
          'Số dự kiến lấy kết quả năm vừa qua của từng nhóm. Năm có biến động lớn thì lệch nhiều: năm ' + worst.year + ' lệch ' + fmt.percent(worst.rule_revenue_error * 100, 1, true) + '.',
          'Trang chỉ tính khách đã từng mua. Khách mới thường tạo ' + fmt.percent((1 - backtest[backtest.length - 1].existing_share) * 100) + ' doanh thu mỗi năm và không nằm trong các nhóm.',
          'Khả năng mua lại là tỷ lệ của cả nhóm, không phải của từng người. Dùng để chia việc và ngân sách, không dùng để đánh giá riêng một khách.'
        ];
      }
    },
    {
      id: 'assortment',
      nav: 'Mã hàng ưu tiên',
      icon: 'tag',
      group: 'Ứng dụng',
      title: 'Năm tới nên giữ hàng cho mã nào trước?',
      build: assortmentPage,
      caveats: function () {
        return [
          'Nhóm A, B, C xếp theo doanh thu, chưa tính lãi gộp hay chi phí giữ hàng. Một mã doanh thu cao vẫn có thể lỗ.',
          'Ngày hết hàng lấy từ kiểm kê cuối tháng của dữ liệu gốc, không có số theo ngày.',
          'Sai lệch dự báo đo bằng cách dự báo đơn giản nhất (trung bình tháng năm trước), để so các nhịp bán với nhau; dự báo của trang Dự báo là cho tổng doanh thu, không cho từng mã.'
        ];
      }
    }
  ];
})(window);
