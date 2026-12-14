import type { QuestionInputDto } from '../quiz/dto';

export const CAPITALISM_QUIZ_TITLE = 'Chủ nghĩa tư bản';

export const CAPITALISM_QUIZ_DESCRIPTION =
  '20 câu về vai trò, giới hạn và độc quyền của chủ nghĩa tư bản. Bấm chuông để xếp hàng, admin chấm đáp án.';

function question(content: string, duration: number, choices: string[], correctIndex: number): QuestionInputDto {
  return {
    content,
    duration,
    explanation: choices[correctIndex],
    answers: choices.map((choice, index) => ({ content: choice, isCorrect: index === correctIndex })),
  };
}

const easy = 20;
const medium = 18;
const hard = 15;

export const CAPITALISM_QUESTIONS: QuestionInputDto[] = [
  question(
    'Vai trò tích cực hàng đầu của chủ nghĩa tư bản là gì?',
    easy,
    [
      'Xóa bỏ phân hóa giàu nghèo',
      'Thúc đẩy lực lượng sản xuất phát triển nhanh',
      'Chấm dứt mọi cuộc chiến tranh',
      'Xóa bỏ chế độ tư hữu tư bản',
    ],
    1,
  ),
  question(
    'Cách mạng công nghiệp lần thứ tư đưa kinh tế nhân loại vào thời đại nào?',
    easy,
    ['Kinh tế hàng hóa giản đơn', 'Kinh tế tự cung tự cấp', 'Kinh tế tri thức', 'Kỹ thuật lao động thủ công'],
    2,
  ),
  question(
    'Sự ra đời của chủ nghĩa tư bản chuyển nền sản xuất nhỏ thành gì?',
    easy,
    [
      'Sản xuất tập trung quy mô lớn, hiện đại',
      'Sản xuất thủ công phân tán',
      'Sản xuất tự cấp tự túc',
      'Sản xuất bao cấp tập trung',
    ],
    0,
  ),
  question(
    'Mục đích chủ yếu của nền sản xuất tư bản chủ nghĩa phục vụ ai?',
    easy,
    [
      'Đông đảo quần chúng lao động',
      'Toàn thể giai cấp công nhân',
      'Các nước đang phát triển',
      'Thiểu số giai cấp tư sản',
    ],
    3,
  ),
  question(
    'Cơ sở kinh tế của chủ nghĩa tư bản dựa trên chế độ sở hữu nào?',
    easy,
    [
      'Sở hữu toàn dân',
      'Chiếm hữu tư nhân tư bản chủ nghĩa',
      'Sở hữu tập thể',
      'Sở hữu cộng đồng nguyên thủy',
    ],
    1,
  ),
  question(
    'Theo V.I. Lênin, độc quyền trong chủ nghĩa tư bản có mấy đặc điểm kinh tế cơ bản?',
    easy,
    ['Ba đặc điểm', 'Bốn đặc điểm', 'Năm đặc điểm', 'Sáu đặc điểm'],
    2,
  ),
  question(
    'Chương 5 của giáo trình nghiên cứu mô hình kinh tế nào của Việt Nam?',
    easy,
    [
      'Kinh tế thị trường tự do',
      'Kinh tế kế hoạch hóa tập trung',
      'Kinh tế hàng hóa giản đơn',
      'Kinh tế thị trường định hướng xã hội chủ nghĩa',
    ],
    3,
  ),
  question(
    'Xã hội hóa sản xuất dưới chủ nghĩa tư bản biểu hiện rõ nhất qua yếu tố nào?',
    medium,
    [
      'Phân công lao động và chuyên môn hóa sâu sắc',
      'Thu hẹp quy mô các ngành kinh tế',
      'Tách rời các đơn vị sản xuất độc lập',
      'Duy trì kỹ thuật sản xuất thủ công',
    ],
    0,
  ),
  question(
    'Để thu lợi nhuận độc quyền cao, các tập đoàn độc quyền thường làm gì?',
    medium,
    [
      'Hạ giá bán và tăng tối đa sản lượng',
      'Áp đặt giá bán cao và giá mua thấp',
      'Giữ giá cân bằng để hỗ trợ người tiêu dùng',
      'Nâng giá mua nguyên liệu đầu vào',
    ],
    1,
  ),
  question(
    'Các tập đoàn độc quyền chỉ đẩy mạnh nghiên cứu, phát minh khi nào?',
    medium,
    [
      'Khi có nhiều đối thủ cạnh tranh mới',
      'Khi lợi nhuận giảm xuống mức thấp nhất',
      'Khi vị thế độc quyền được đảm bảo vững chắc',
      'Khi nhà nước ngừng bảo hộ sáng chế',
    ],
    2,
  ),
  question(
    'Nguyên nhân sâu xa dẫn đến chiến tranh phân chia lại thị trường thế giới là gì?',
    medium,
    [
      'Nhu cầu tiêu dùng toàn cầu suy giảm',
      'Hệ thống tài chính quốc tế sụp đổ',
      'Các cường quốc thống nhất lợi ích kinh tế',
      'Sự phát triển không đều về kinh tế và chính trị',
    ],
    3,
  ),
  question(
    'Sự phân hóa giàu nghèo khi chủ nghĩa tư bản mới ra đời bắt nguồn từ đâu?',
    medium,
    [
      'Tích lũy nguyên thủy bằng bạo lực tước đoạt',
      'Chính sách thuế thu nhập lũy tiến',
      'Cổ phần hóa doanh nghiệp nhà nước',
      'Viện trợ công nghệ cho nông dân cá thể',
    ],
    0,
  ),
  question(
    'Sau khi thuộc địa kiểu cũ tan rã, các cường quốc duy trì lệ thuộc bằng cách nào?',
    medium,
    [
      'Cai trị trực tiếp bằng bộ máy quân sự',
      'Thực dân mới qua viện trợ kinh tế, kỹ thuật, quân sự',
      'Xóa nợ và mở cửa thị trường bình đẳng',
      'Trao quyền sở hữu tập đoàn cho nước sở tại',
    ],
    1,
  ),
  question(
    'Khi tích tụ tư bản tăng và giá trị thặng dư lớn lên, thu nhập công nhân ra sao?',
    medium,
    [
      'Tăng nhanh hơn thu nhập giai cấp tư sản',
      'Luôn bằng lợi nhuận của tư bản độc quyền',
      'Giảm tương đối so với thu nhập giai cấp tư sản',
      'Chiếm phần lớn tổng sản phẩm xã hội',
    ],
    2,
  ),
  question(
    'Mọi giới hạn lịch sử của chủ nghĩa tư bản đều bắt nguồn từ mâu thuẫn nào?',
    hard,
    [
      'Giữa cung và cầu trên thị trường thế giới',
      'Giữa độc quyền trong nước và doanh nghiệp nhỏ',
      'Giữa tăng dân số và nguồn lương thực',
      'Giữa lực lượng sản xuất xã hội hóa cao với chiếm hữu tư nhân TBCN',
    ],
    3,
  ),
  question(
    'Quan hệ sở hữu tư bản chủ nghĩa vận động theo trình tự lịch sử nào?',
    hard,
    [
      'Sở hữu tư nhân → Sở hữu tập thể tư bản → Sở hữu nhà nước tư sản',
      'Sở hữu tập thể → Sở hữu tư nhân → Sở hữu nhà nước tư sản',
      'Sở hữu nhà nước tư sản → Sở hữu tập thể → Sở hữu tư nhân',
      'Sở hữu tư nhân → Sở hữu nhà nước tư sản → Sở hữu toàn dân',
    ],
    0,
  ),
  question(
    'Việc chuyển sang sở hữu tập thể và sở hữu nhà nước tư sản phản ánh điều gì?',
    hard,
    [
      'Mâu thuẫn cơ bản đã được giải quyết triệt để',
      'Khả năng tự điều chỉnh để thích ứng nhất định của CNTB',
      'Công nhân đã làm chủ tư liệu sản xuất',
      'Quy luật giá trị thặng dư không còn tác dụng',
    ],
    1,
  ),
  question(
    'Dưới sự thống trị của độc quyền, kinh tế tư bản thế giới có hai xu thế nào?',
    hard,
    [
      'Tự do hóa hoàn toàn và bảo hộ tuyệt đối',
      'Giảm giá liên tục và sản xuất không giới hạn',
      'Phát triển nhanh hiếm thấy và trì trệ, kìm hãm',
      'Xóa bỏ phân hóa và bình quân hóa thu nhập',
    ],
    2,
  ),
  question(
    'Trong nền kinh tế thị trường tư bản chủ nghĩa, độc quyền nhà nước có vai trò gì?',
    hard,
    [
      'Thay thế hoàn toàn độc quyền tư nhân',
      'Chấm dứt mọi cạnh tranh trên thị trường',
      'Xóa bỏ chế độ chiếm hữu tư nhân TBCN',
      'Giữ vai trò quan trọng ổn định nhà nước tư sản',
    ],
    3,
  ),
  question(
    'Quy luật nào quyết định quan hệ sản xuất tư bản chủ nghĩa tất yếu bị thay thế?',
    hard,
    [
      'Quan hệ sản xuất phải phù hợp trình độ lực lượng sản xuất',
      'Lưu thông tiền tệ trong kinh tế thị trường',
      'Cạnh tranh và độc quyền trong chủ nghĩa tư bản',
      'Cung - cầu và điều tiết giá cả quốc tế',
    ],
    0,
  ),
];
