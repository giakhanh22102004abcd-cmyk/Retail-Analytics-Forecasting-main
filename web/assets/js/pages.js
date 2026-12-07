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
    }
  ];
})(window);
