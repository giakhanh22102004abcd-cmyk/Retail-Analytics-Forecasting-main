/**
 * Thuật ngữ dùng trong dashboard, giải thích bằng ngôn ngữ thường ngày.
 *
 * Mỗi thuật ngữ có một khoá (`key`) để các thẻ KPI, biểu đồ và bộ lọc gắn nút giải thích (ⓘ).
 * Định nghĩa bám đúng cách dự án tính các con số.
 */
(function (global) {
  'use strict';

  var RF = (global.RF = global.RF || {});

  var GROUPS = [
    {
      name: 'Kinh doanh',
      terms: [
        {
          key: 'revenue', term: 'Doanh thu',
          text: 'Tổng tiền bán hàng ghi nhận trong kỳ, trước khi trừ giá vốn hay bất kỳ chi phí nào.'
        },
        {
          key: 'cogs', term: 'Giá vốn (COGS)',
          text: 'Chi phí của chính lượng hàng đã bán, tức tiền nhập hoặc sản xuất số hàng đó.'
        },
        {
          key: 'gross_profit', term: 'Lợi nhuận gộp',
          text: 'Doanh thu trừ giá vốn. Chưa trừ các chi phí vận hành như quảng cáo, lương hay kho bãi.'
        },
        {
          key: 'gross_margin', term: 'Biên lợi nhuận gộp',
          text: 'Lợi nhuận gộp chia cho doanh thu. Biên 12% nghĩa là cứ 100 đồng bán ra thì còn 12 đồng sau khi trừ giá vốn.'
        },
        {
          key: 'pp', term: 'Điểm phần trăm (điểm %)',
          text: 'Chênh lệch giữa hai tỷ lệ. Biên tăng từ 10% lên 13% là tăng 3 điểm %, không phải tăng 3%.'
        },
        {
          key: 'cagr', term: 'Tăng trưởng kép (CAGR)',
          text: 'Tốc độ tăng đều mỗi năm cho ra đúng kết quả từ năm đầu đến năm cuối. Số âm nghĩa là bình quân mỗi năm giảm.'
        },
        {
          key: 'aov', term: 'Giá trị đơn trung bình (AOV)',
          text: 'Tổng tiền thanh toán chia cho số đơn hàng, chỉ tính đơn không bị huỷ.'
        },
        {
          key: 'promo', term: 'Khuyến mãi và giá niêm yết',
          text: 'Giá niêm yết là giá gốc của sản phẩm. Đơn có khuyến mãi được bán thấp hơn giá này; dữ liệu gốc còn ghi thêm một khoản giảm trừ trên đơn, nên khách thực trả thấp hơn nữa.'
        },
        {
          key: 'seasonality', term: 'Mùa vụ',
          text: 'Quy luật lặp lại theo thời gian: tháng cao điểm, ngày trong tuần, dịp lễ Tết. Doanh thu trung bình ngày giúp so sánh các tháng có số ngày khác nhau.'
        }
      ]
    },
    {
      name: 'Khách hàng',
      terms: [
        {
          key: 'rfm', term: 'Phân khúc RFM',
          text: 'Chia khách theo ba tiêu chí: mua gần đây đến mức nào (Recency), mua thường xuyên ra sao (Frequency) và chi bao nhiêu (Monetary). Champions là nhóm mua gần, mua nhiều và chi nhiều nhất.'
        },
        {
          key: 'active', term: 'Khách đang hoạt động',
          text: 'Khách thuộc bốn phân khúc Champions, Loyal, New và Potential, tức còn mua hàng gần đây.'
        },
        {
          key: 'churn', term: 'Tỷ lệ rời bỏ',
          text: 'Phần khách đã lâu không quay lại mua. Ở đây là hai phân khúc At Risk (sắp mất) và Lost (đã mất).'
        },
        {
          key: 'cohort', term: 'Cohort (thế hệ khách)',
          text: 'Nhóm khách có đơn đầu tiên trong cùng một năm. Theo dõi cohort cho biết sau N tháng còn bao nhiêu phần trăm khách quay lại mua.'
        },
        {
          key: 'ltv', term: 'Giá trị vòng đời (LTV)',
          text: 'Tổng số tiền một khách đã chi trong suốt thời gian mua hàng, tính trên những khách đã từng mua.'
        },
        {
          key: 'customer_rank', term: 'Nhóm khách 1–10',
          text: 'Khách được xếp theo ba điều: mua gần đây đến mức nào, đã mua bao nhiêu lần và đã chi bao nhiêu, rồi chia thành 10 nhóm bằng nhau. Nhóm 1 là 10% khách đứng đầu.'
        },
        {
          key: 'conversion', term: 'Tỷ lệ chuyển đổi',
          text: 'Phần lượt truy cập dẫn tới mua hàng. Dashboard đo bằng số đơn trên 100 phiên truy cập web, nên đây là con số xấp xỉ cho toàn trang.'
        }
      ]
    },
    {
      name: 'Vận hành',
      terms: [
        {
          key: 'lead_time', term: 'Thời gian xử lý và giao hàng',
          text: 'Xử lý là số ngày từ lúc đặt hàng đến khi xuất kho; giao hàng là số ngày từ khi xuất kho đến khi khách nhận.'
        },
        {
          key: 'stockout', term: 'Hết hàng (stockout)',
          text: 'Trong tháng có ít nhất một ngày mã hàng không còn tồn kho để bán. Mỗi mã được kiểm kê một lần cuối mỗi tháng.'
        },
        {
          key: 'overstock', term: 'Tồn dư',
          text: 'Lượt kiểm kê bị dữ liệu gốc gắn cờ tồn kho vượt nhu cầu. Một mã có thể vừa hết hàng vừa tồn dư trong cùng tháng.'
        },
        {
          key: 'fill_rate', term: 'Tỷ lệ đáp ứng (fill rate)',
          text: 'Phần nhu cầu được giao ngay từ hàng có sẵn trong kho. 100% nghĩa là không đơn nào phải chờ vì thiếu hàng.'
        },
        {
          key: 'days_of_supply', term: 'Số ngày tồn kho',
          text: 'Số ngày cần để bán hết lượng hàng đang tồn nếu giữ nguyên tốc độ bán hiện tại.'
        },
        {
          key: 'abc', term: 'Nhóm A, B, C',
          text: 'Xếp mã theo doanh thu trong năm. Nhóm A là các mã đứng đầu cộng lại đủ 80% doanh thu, nhóm B tới 95%, nhóm C là phần còn lại.'
        },
        {
          key: 'demand_pattern', term: 'Nhịp bán',
          text: 'Mã bán đều tuần nào cũng có đơn với lượng gần nhau; dao động mạnh là tuần nào cũng bán nhưng lượng chênh lớn; ngắt quãng là nhiều tuần không bán được cái nào.'
        },
        {
          key: 'sell_through', term: 'Tỷ lệ bán hết (sell-through)',
          text: 'Phần hàng bán được trong tháng so với tổng số hàng bán được cộng số còn tồn cuối tháng. Tỷ lệ thấp nghĩa là hàng bán chậm, nằm kho lâu.'
        }
      ]
    },
    {
      name: 'Dự báo',
      terms: [
        {
          key: 'calendar_features', term: 'Yếu tố lịch',
          text: 'Những gì biết trước được từ ngày tháng: thứ trong tuần, tháng, Tết, ngày lễ, lịch khuyến mãi, xu hướng. Dự báo chỉ dựa vào các yếu tố này, không dùng doanh thu của những ngày ngay trước đó.'
        },
        {
          key: 'interval', term: 'Khoảng dự báo 80% / 95%',
          text: 'Vùng mà giá trị thực tế được kỳ vọng rơi vào với xác suất 80% (hoặc 95%). Vùng càng rộng, dự báo càng bất định.'
        }
      ]
    },
    {
      name: 'Lập kế hoạch',
      terms: [
        {
          key: 'scenario', term: 'Kịch bản kế hoạch',
          text: 'Ba mức doanh thu để lập kế hoạch. Cơ sở: đúng bằng dự báo. Thận trọng và tích cực: thấp hơn hoặc cao hơn dự báo theo mức lệch mà chỉ khoảng 1/10 số tháng thử dự báo lại vượt qua.'
        },
        {
          key: 'purchase_budget', term: 'Ngân sách nhập hàng',
          text: 'Tiền hàng phải nhập thêm để bán hết doanh thu kế hoạch: giá vốn của lượng hàng đó cộng phần dự phòng mua thêm để không hết hàng khi bán tốt hơn kế hoạch, trừ phần lấy từ hàng đang có trong kho (nếu có nhập).'
        },
        {
          key: 'order_ahead', term: 'Đặt hàng trước',
          text: 'Khoảng thời gian từ lúc chi tiền nhập hàng đến lúc bán số hàng đó. Đặt trước 1 tháng thì hàng bán tháng 3 phải chi tiền từ tháng 2.'
        }
      ]
    }
  ];

  var byKey = {};
  GROUPS.forEach(function (group) {
    group.terms.forEach(function (term) {
      term.group = group.name;
      byKey[term.key] = term;
    });
  });

  RF.glossary = { groups: GROUPS, get: function (key) { return byKey[key] || null; } };
})(window);
