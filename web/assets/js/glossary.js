/**
 * Thuật ngữ dùng trong dashboard, giải thích bằng ngôn ngữ thường ngày.
 *
 * Mỗi thuật ngữ có một khoá (`key`) để các thẻ KPI, biểu đồ và bộ lọc gắn nút giải thích (ⓘ), và
 * được liệt kê đầy đủ ở trang "Thuật ngữ". Định nghĩa bám đúng cách dự án tính các con số.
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
        }
      ]
    },
    {
      name: 'Dự báo',
      terms: [
        {
          key: 'calendar_features', term: 'Đặc trưng lịch',
          text: 'Thông tin suy ra hoàn toàn từ ngày tháng: thứ trong tuần, tháng, Tết, ngày lễ, lịch khuyến mãi, xu hướng. Mô hình không dùng doanh thu của những ngày trước đó.'
        },
        {
          key: 'baseline', term: 'Baseline (mốc so sánh)',
          text: 'Cách dự báo đơn giản nhất, không cần mô hình: lấy lại giá trị của cùng ngày năm trước. Mô hình chỉ đáng dùng khi sai số thấp hơn mốc này.'
        },
        {
          key: 'mae', term: 'MAE (sai số tuyệt đối trung bình)',
          text: 'Trung bình mỗi ngày dự báo lệch bao nhiêu so với thực tế, cùng đơn vị với doanh thu. Càng thấp càng tốt.'
        },
        {
          key: 'skill', term: 'MAE so với baseline',
          text: 'Sai số của mô hình thấp hơn (số âm) hay cao hơn (số dương) sai số của baseline bao nhiêu phần trăm. −23% nghĩa là mô hình sai ít hơn 23%.'
        },
        {
          key: 'rmse', term: 'RMSE',
          text: 'Giống MAE nhưng phạt nặng hơn những ngày dự báo lệch nhiều. Càng thấp càng tốt.'
        },
        {
          key: 'r2', term: 'R² (hệ số xác định)',
          text: 'Mô hình giải thích được bao nhiêu phần dao động của dữ liệu thực tế: 1 là hoàn hảo, 0 là không hơn việc luôn đoán bằng giá trị trung bình.'
        },
        {
          key: 'fold', term: 'Fold kiểm định',
          text: 'Một giai đoạn dữ liệu được giấu khỏi mô hình khi huấn luyện để chấm điểm. Mô hình học từ quá khứ rồi dự báo giai đoạn liền sau, đúng như khi dùng thật.'
        },
        {
          key: 'ensemble', term: 'Ensemble (trộn mô hình)',
          text: 'Dự báo cuối cùng là trung bình có trọng số của ba mô hình, nhân thêm một hệ số hiệu chỉnh mức. Trộn thường ổn định hơn dùng một mô hình riêng lẻ.'
        },
        {
          key: 'interval', term: 'Khoảng dự báo 80% / 95%',
          text: 'Vùng mà giá trị thực tế được kỳ vọng rơi vào với xác suất 80% (hoặc 95%). Vùng càng rộng, dự báo càng bất định.'
        },
        {
          key: 'shap', term: 'Gain và SHAP',
          text: 'Hai cách đo mô hình dựa vào nhóm đặc trưng nào nhiều nhất: gain đo trong lúc huấn luyện, SHAP đo trên chính các dự báo đã đưa ra.'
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
