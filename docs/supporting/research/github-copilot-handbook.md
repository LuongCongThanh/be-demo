**Trạng thái: Nháp — tài liệu học và tham khảo, không thay thế quy định của repository.**

# Handbook sử dụng GitHub Copilot hiệu quả

Ngày đối chiếu nguồn: **08/12/2026**. Đối tượng: lập trình viên đã biết viết code, muốn dùng Copilot để hiểu dự án, xây tính năng, sửa lỗi, kiểm thử và review.

Tài liệu tổng hợp các khóa GitHub Skills, Microsoft Learn đã giới thiệu, rồi bổ sung tài liệu sản phẩm hiện hành của GitHub và Microsoft. Đây là bản biên soạn tiếng Việt, không phải bản dịch hoặc giáo trình được hai hãng chứng nhận. Các **mẫu prompt, tình huống, bài tập và cách đo hiệu quả** là đề xuất thực hành của handbook.

Phạm vi là **GitHub Copilot cho lập trình**, tập trung vào VS Code và CLI; không phải Microsoft 365 Copilot. Khả năng sử dụng phụ thuộc phiên bản, gói tài khoản và chính sách tổ chức. Xem [bảng tính năng VS Code](https://code.visualstudio.com/docs/agents/reference/ai-features-cheat-sheet) khi giao diện khác bài học.

## Mục lục

1. [Hiểu Copilot trước khi giao việc](#1-hiểu-copilot-trước-khi-giao-việc)
2. [Chọn cách tương tác](#2-chọn-cách-tương-tác)
3. [Viết yêu cầu có thể kiểm chứng](#3-viết-yêu-cầu-có-thể-kiểm-chứng)
4. [Cung cấp context đúng việc](#4-cung-cấp-context-đúng-việc)
5. [Quy trình làm việc hằng ngày](#5-quy-trình-làm-việc-hằng-ngày)
6. [Mẫu prompt theo tình huống](#6-mẫu-prompt-theo-tình-huống)
7. [Instructions, skills, custom agents và MCP](#7-instructions-skills-custom-agents-và-mcp)
8. [Dùng Copilot CLI](#8-dùng-copilot-cli)
9. [Chọn model và kiểm soát mức sử dụng](#9-chọn-model-và-kiểm-soát-mức-sử-dụng)
10. [Kiểm soát quyền và dữ liệu](#10-kiểm-soát-quyền-và-dữ-liệu)
11. [Khi Copilot làm sai](#11-khi-copilot-làm-sai)
12. [Bài tập và đánh giá hiệu quả](#12-bài-tập-và-đánh-giá-hiệu-quả)
13. [Checklist dùng nhanh](#13-checklist-dùng-nhanh)
14. [Nguồn chính thức và thứ tự học](#14-nguồn-chính-thức-và-thứ-tự-học)

## 1. Hiểu Copilot trước khi giao việc

**Prompt** là yêu cầu bạn gửi. **Context** là thông tin Copilot có để xử lý yêu cầu, như code, lịch sử trò chuyện, tài liệu và kết quả công cụ. **Model** tạo câu trả lời; **agent** phối hợp model với công cụ để thực hiện nhiều bước. Trong VS Code, **harness** là môi trường điều phối agent, công cụ và quyền thực thi. Đổi model không đồng nghĩa đổi môi trường này. Nguồn: [Prompt engineering](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering), [VS Code cheat sheet](https://code.visualstudio.com/docs/agents/reference/ai-features-cheat-sheet).

Copilot phù hợp với việc gợi ý code, giải thích, tạo kiểm thử và hỗ trợ sửa lỗi. Bạn vẫn cần hiểu và đánh giá kết quả trước khi sử dụng. Nguồn: [GitHub Copilot best practices](https://docs.github.com/en/copilot/get-started/best-practices).

**Nguyên tắc thực hành của handbook:** với mỗi nhiệm vụ, xác định ba điều trước: kết quả cần đạt, thông tin cần đọc và bằng chứng chứng minh đã đạt. Ví dụ, “thêm lọc sản phẩm” chưa đủ; cần biết lọc theo gì, kết hợp điều kiện thế nào và trường hợp không có kết quả.

## 2. Chọn cách tương tác

| Nhu cầu                          | Cách dùng           | Kết quả bạn cần kiểm tra                        |
| -------------------------------- | ------------------- | ----------------------------------------------- |
| Viết tiếp một đoạn code ngắn     | Inline suggestions  | Đoạn được gợi ý có đúng ý định không            |
| Sửa đoạn đang chọn               | Inline chat         | Diff có giới hạn trong thay đổi mong muốn không |
| Hiểu code, hỏi về dự án          | Ask                 | Giải thích có trỏ tới code thực tế không        |
| Khảo sát phương án trước khi sửa | Plan                | Phạm vi, file liên quan và cách xác minh        |
| Thực hiện thay đổi nhiều bước    | Agent               | Diff, lệnh đã chạy và hành vi sau thay đổi      |
| Làm việc trong terminal          | Copilot CLI         | Đúng thư mục, context và quyền công cụ          |
| Giao công việc chạy trên GitHub  | Copilot cloud agent | Đúng repository, nhánh gốc và kết quả thay đổi  |

Nguồn: [VS Code cheat sheet](https://code.visualstudio.com/docs/agents/reference/ai-features-cheat-sheet), [GitHub prompting theo từng môi trường](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering).

Trong tài liệu VS Code hiện hành, bạn có thể dùng `/plan` để lập kế hoạch trong phiên Copilot. Một số bài học cũ dùng menu Ask/Edit/Agent hoặc Plan riêng. Hãy theo giao diện và harness đang chạy, không áp dụng nguyên xi thao tác của phiên bản khác. Nguồn: [Plan work with agents](https://code.visualstudio.com/docs/agents/run/planning).

**Gợi ý áp dụng:** việc nhỏ, đã rõ thì giao trực tiếp; việc nhiều file hoặc chưa rõ cách làm thì khảo sát và xem kế hoạch trước. Không cần một vòng lập kế hoạch dài cho thay đổi một câu chữ.

## 3. Viết yêu cầu có thể kiểm chứng

GitHub hướng dẫn mô tả mục tiêu rồi cụ thể hóa yêu cầu, đưa ví dụ, tránh từ mơ hồ và chia nhỏ nhiệm vụ phức tạp. Nguồn: [Prompt engineering](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering).

Mẫu sau là cách handbook chuyển các nguyên tắc đó thành một yêu cầu làm việc:

```text
Mục tiêu: [hành vi người dùng cần].
Bối cảnh: [repo/module và tài liệu liên quan].
Phạm vi: [phần được sửa và phần cần giữ nguyên].
Yêu cầu: [quy tắc, đầu vào/đầu ra, trường hợp biên].
Ràng buộc: [tương thích, dependency, conventions].
Xác minh: [kết quả quan sát hoặc kiểm thử phải đạt].
Bàn giao: [tóm tắt diff, lệnh đã chạy, giới hạn còn lại].
```

Ví dụ minh họa; các quy tắc dưới đây là yêu cầu giả định cho bài tập, không khẳng định hành vi hiện tại của dự án:

```text
Thêm bộ lọc khoảng giá cho danh sách sản phẩm.
Đọc contract và phần lọc hiện có trước khi sửa.

Yêu cầu:
- minPrice và maxPrice là tùy chọn, nhận giá trị không âm.
- Hai đầu khoảng đều được bao gồm.
- Không truyền khoảng giá thì giữ hành vi hiện tại.
- minPrice lớn hơn maxPrice phải trả lỗi theo convention API của repo.
- Kết hợp khoảng giá với bộ lọc danh mục bằng AND.

Ví dụ: khoảng 100–200 nhận sản phẩm giá 100, 150, 200; loại 99 và 201.
Giữ nguyên cấu trúc response và cách phân trang; không thêm dependency.
Kiểm thử các trường hợp trên và báo lệnh/kết quả thực tế.
```

Vai trò như “senior developer” có thể bổ sung góc nhìn, nhưng không thay thế yêu cầu cụ thể. Khi nhận câu trả lời chưa đúng, chỉ rõ điều kiện bị vi phạm và ví dụ cần sửa.

## 4. Cung cấp context đúng việc

Copilot không mặc nhiên có toàn bộ tri thức dự án. GitHub khuyến nghị cung cấp thông tin liên quan và giữ lịch sử trò chuyện phù hợp. Nguồn: [Prompt engineering — context và history](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering).

**Cách chọn context do handbook đề xuất:**

| Loại thông tin   | Nên cung cấp                                                         |
| ---------------- | -------------------------------------------------------------------- |
| Mục tiêu         | Task, acceptance criteria, nghiệp vụ đã chốt                         |
| Hành vi hiện tại | Hàm/endpoint liên quan và test hiện có                               |
| Ràng buộc        | Contract, conventions, phiên bản dependency khi cần                  |
| Triệu chứng      | Bước tái hiện, lỗi đã che dữ liệu nhạy cảm, kết quả mong đợi/thực tế |
| Cách xác minh    | Script test, môi trường local và dữ liệu giả lập                     |

Trong VS Code hiện hành, dùng **Add Context** hoặc `#` để chọn context được hỗ trợ. Với CLI, có thể gắn file bằng `@path`; `#number` có thể tham chiếu issue/PR GitHub. Cú pháp khác nhau theo môi trường. Nguồn: [VS Code cheat sheet](https://code.visualstudio.com/docs/agents/reference/ai-features-cheat-sheet), [GitHub prompting](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering).

Không cần dán toàn bộ repo vào chat. Hãy bắt đầu từ điểm vào và yêu cầu agent tìm phần liên quan. Khi chuyển nhiệm vụ, mở cuộc trò chuyện mới; nếu cần chuyển tiếp, dùng bản bàn giao ngắn:

```text
Mục tiêu đang làm: ...
Quyết định đã chốt: ...
File và tài liệu cần đọc: ...
Phần đã hoàn thành, bằng chứng: ...
Phần chưa xong hoặc đang lỗi: ...
Bước tiếp theo: ...
```

Trong workspace nhiều repo, ghi rõ repo sở hữu thay đổi. Ví dụ: backend đổi API, CMS và storefront là bên sử dụng contract. Yêu cầu sửa một repo không nên được hiểu thành quyền sửa cả workspace.

## 5. Quy trình làm việc hằng ngày

Microsoft có hướng dẫn lập kế hoạch, thực hiện, xem diff, xác minh hành vi và chuẩn bị review. Nguồn: [Add a feature to an existing project](https://code.visualstudio.com/docs/agents/guides/add-a-feature). Quy trình dưới đây là bản thực hành được điều chỉnh cho công việc hằng ngày:

1. **Xác định kết quả.** Viết một ví dụ thành công và trường hợp biên quan trọng.
2. **Khảo sát.** Cho Copilot đọc phần liên quan, chỉ ra đường đi của dữ liệu và test sẵn có.
3. **Chọn cách làm.** Với việc lớn, xem kế hoạch và quyết định nghiệp vụ còn thiếu trước khi sửa.
4. **Thực hiện từng phần.** Mỗi phần có kết quả quan sát được; sửa lệch phạm vi ngay khi phát hiện.
5. **Xác minh.** Xem diff, đọc kết quả kiểm thử và chạy thử luồng bị ảnh hưởng.
6. **Bàn giao.** Ghi thay đổi, bằng chứng đã chạy và kiểm tra còn thiếu. Thực hiện Git theo quy định repo.

Một câu “đã xong” không chứng minh tính năng hoạt động. Khi đọc kết quả, tìm xem test có thật sự kiểm tra yêu cầu hay chỉ chạy qua code. Nguồn: [Review AI-generated code](https://docs.github.com/en/copilot/tutorials/review-ai-generated-code).

## 6. Mẫu prompt theo tình huống

Các mẫu trong mục này do handbook biên soạn. Thay phần trong ngoặc bằng thông tin thật và chọn chế độ/quyền phù hợp trước khi gửi.

### 6.1. Tìm hiểu code trước khi thay đổi

```text
Chỉ phân tích, chưa sửa file.
Giải thích luồng [tên chức năng] từ điểm vào đến nơi lưu dữ liệu.
Đọc code hiện tại; dẫn file và symbol cho từng bước.
Chỉ ra test liên quan, quy tắc nghiệp vụ và điều chưa xác minh.
Phân biệt hành vi đang có với thiết kế chỉ được mô tả trong tài liệu.
```

### 6.2. Lập kế hoạch tính năng

```text
Lập kế hoạch cho [tính năng] theo [task/spec]. Chưa sửa code.
Xác định nơi cần thay đổi, contract bị ảnh hưởng và cách giữ tương thích.
Chia thành các phần có thể kiểm tra độc lập.
Nêu quyết định nghiệp vụ cần tôi trả lời; không tự chọn thay.
Đề xuất kiểm thử cho từng acceptance criterion.
```

### 6.3. Triển khai phần đã rõ

```text
Thực hiện [phần đã chọn] theo yêu cầu đã chốt ở trên.
Đọc conventions và test liên quan trước khi sửa.
Giữ nguyên thay đổi có sẵn của người khác; giới hạn diff trong nhiệm vụ.
Dùng script của repo để xác minh hành vi và hồi quy liên quan.
Báo file đổi, lệnh đã chạy, kết quả và kiểm tra chưa thực hiện.
```

### 6.4. Chẩn đoán lỗi

```text
Triệu chứng: [mong đợi] nhưng thực tế [kết quả].
Bước tái hiện: [...]. Log đã che thông tin nhạy cảm: [...].
Chưa sửa ngay. Đọc phần liên quan và đưa giả thuyết kèm bằng chứng.
Tìm cách tái hiện tối thiểu để phân biệt lỗi dữ liệu, cấu hình và code.
Khi xác định nguyên nhân, đề xuất bản sửa nhỏ nhất và test hồi quy.
```

### 6.5. Refactor giữ hành vi

```text
Refactor [hàm/module] để [mục tiêu cụ thể].
Giữ API công khai, kết quả trả về và tác dụng phụ hiện có.
Đọc test trước; xác định hành vi chưa có bằng chứng bảo vệ.
Không gộp thêm thay đổi nghiệp vụ vào lần refactor này.
Giải thích vì sao diff vẫn giữ được các hành vi quan trọng.
```

### 6.6. Thiết kế kiểm thử

```text
Từ [yêu cầu], liệt kê các tình huống cần kiểm thử trước khi viết test.
Ưu tiên nhánh nghiệp vụ, trường hợp biên và hồi quy có khả năng xảy ra.
Chọn tầng test phù hợp với rủi ro; kiểm tra hành vi quan sát được.
Không làm yếu assertion hoặc bỏ test chỉ để có kết quả xanh.
Khi sửa lỗi, chứng minh test tái hiện được lỗi trước khi xác nhận bản sửa.
```

### 6.7. Review chỉ đọc

Copilot review có thể bỏ sót lỗi hoặc đưa ra finding sai; bản sửa được gợi ý cũng cần kiểm tra lại. Nguồn: [Responsible use of GitHub Copilot agents — code review](https://docs.github.com/en/copilot/responsible-use/agents).

```text
Review diff so với [commit/nhánh gốc] theo [task và acceptance criteria].
Chỉ đọc; không sửa file hoặc thực hiện thao tác Git ghi dữ liệu.
Ưu tiên correctness, bảo mật, toàn vẹn dữ liệu và tương thích.
Mỗi finding cần file/dòng, điều kiện gây lỗi, tác động và bằng chứng.
Tách lỗi đã xác nhận khỏi phần chưa đủ dữ liệu để kiểm chứng.
Nếu không có finding có căn cứ, nói rõ phạm vi và giới hạn đã review.
```

### 6.8. Bàn giao sau khi làm

```text
Đối chiếu diff cuối cùng với từng acceptance criterion.
Tóm tắt hành vi đã đổi và lý do.
Liệt kê lệnh kiểm tra thực sự đã chạy cùng kết quả.
Nêu phần chưa kiểm tra, blocker và rủi ro còn lại.
Không coi kế hoạch ban đầu là bằng chứng công việc đã hoàn thành.
```

## 7. Instructions, skills, custom agents và MCP

Các cơ chế này giải quyết những nhu cầu khác nhau; không cần cài đủ để bắt đầu.

| Cơ chế              | Dùng cho                                  | Ví dụ                                              |
| ------------------- | ----------------------------------------- | -------------------------------------------------- |
| Prompt hiện tại     | Yêu cầu riêng của một nhiệm vụ            | Thêm khoảng giá theo spec                          |
| Custom instructions | Hướng dẫn dự án áp dụng theo phạm vi      | Conventions và lệnh test                           |
| Agent skill         | Quy trình và tài nguyên nạp khi phù hợp   | Quy trình điều tra lỗi hoặc kiểm tra contract      |
| Custom agent        | Vai trò chuyên biệt và cấu hình công cụ   | Reviewer hoặc người lập kế hoạch                   |
| MCP                 | Kết nối công cụ/dịch vụ bên ngoài         | Đọc tài liệu hoặc truy vấn hệ thống được cấp quyền |
| Hook                | Hành động chạy theo sự kiện được cấu hình | Kiểm tra chính sách tại điểm thực thi              |

Nguồn: [Understand agent customization](https://code.visualstudio.com/docs/agents/concepts/customization), [Customize agents for your workflow](https://code.visualstudio.com/docs/copilot/customization/overview).

GitHub mô tả instructions toàn repo tại `.github/copilot-instructions.md`, instructions theo đường dẫn trong `.github/instructions/`, và agent instructions như `AGENTS.md`. Mức hỗ trợ khác nhau theo tính năng; `AGENTS.md` không phải file định nghĩa custom agent. Nguồn: [Repository custom instructions](https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions), [bảng hỗ trợ](https://docs.github.com/en/copilot/reference/custom-instructions-support).

**Lưu ý về bài học cũ:** prompt files `.prompt.md` là mẫu prompt dùng lại. Tài liệu VS Code hiện hành xếp chúng vào nhóm legacy, hỗ trợ Local harness và hướng dẫn dùng skills cho quy trình mới trên Copilot harness. Điều này không có nghĩa mọi sản phẩm Copilot đều đã bỏ prompt files. Nguồn: [VS Code prompt files](https://code.visualstudio.com/docs/agent-customization/prompt-files), [GitHub prompt files](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-files).

**Cách bổ sung cấu hình do handbook đề xuất:** bắt đầu với prompt rõ ràng. Chỉ đưa vào instructions những quy tắc ổn định hay phải nhắc lại; khi có quy trình nhiều bước lặp lại mới cân nhắc skill. Thêm custom agent khi cần vai trò/công cụ riêng; thêm MCP khi thiếu khả năng truy cập một nguồn cụ thể.

Ví dụ nội dung hướng dẫn ngắn, cần điều chỉnh theo repo:

```text
Đọc hướng dẫn dự án và tài liệu liên quan trước khi thay đổi.
Dùng script trong package.json để chạy kiểm tra.
Giữ contract công khai trừ khi nhiệm vụ yêu cầu thay đổi.
Báo lệnh đã chạy và kiểm tra còn thiếu.
```

Trong repo đã có cơ chế đồng bộ, sửa nguồn quy định chung và dùng adapter sẵn có. Không tự tạo nhiều bản hướng dẫn khác nhau cho cùng một quy tắc. Instructions bằng văn bản cũng không thay thế kiểm soát quyền thực thi.

## 8. Dùng Copilot CLI

CLI phù hợp khi bạn làm việc chủ yếu trong terminal. Trước mỗi nhiệm vụ, kiểm tra thư mục hiện tại, thay đổi đang có và quyền mà phiên đã được cấp. Gắn file bằng `@path` khi cần context cụ thể. Nguồn: [GitHub prompting — CLI](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering).

Từ thư mục repository, chạy `copilot` để vào phiên tương tác. Bảng sau là lệnh **bên trong phiên CLI**, không phải lệnh shell:

| Lệnh                | Dùng khi                          |
| ------------------- | --------------------------------- |
| `/plan [nhiệm vụ]`  | Lập kế hoạch trước khi triển khai |
| `/model`            | Xem và chọn model đang có         |
| `/context`          | Xem mức sử dụng cửa sổ context    |
| `/usage`            | Xem thống kê sử dụng              |
| `/compact`          | Tóm tắt lịch sử để giảm context   |
| `/resume`           | Chọn phiên đã lưu để tiếp tục     |
| `/permissions`      | Xem lựa chọn chế độ quyền         |
| `/permissions show` | Kiểm tra chế độ quyền hiện tại    |

Nguồn: [Using Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/overview), [CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference). Sau khi compact, kiểm tra lại các yêu cầu và quyết định quan trọng trong bản tóm tắt.

Ví dụ thực hành trong repo này:

```text
Đọc @AGENTS.md và @package.json.
Tôi muốn hiểu cách chạy kiểm tra cho một thay đổi tài liệu.
Chỉ phân tích và đề xuất lệnh phù hợp; chưa chạy hoặc sửa file.
```

Với nhiệm vụ triển khai, bổ sung mục tiêu, phạm vi sửa và cách xác minh như ở mục 3. Không đưa nguyên cú pháp context của VS Code sang CLI nếu chưa kiểm tra hỗ trợ.

Skills có thể giúp CLI nạp quy trình chuyên biệt khi cần. Tuy nhiên, GitHub lưu ý việc bỏ một công cụ khỏi `allowed-tools` trong skill **không bảo đảm** CLI sẽ hỏi lại: quyền hoặc phê duyệt đã có vẫn có thể cho phép chạy. Nguồn: [Adding agent skills for GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills).

Quyền đã lưu có thể ảnh hưởng các phiên sau. Kiểm tra phạm vi cho phép thay vì giả định mỗi lần mở CLI đều bắt đầu lại từ đầu. Nguồn: [Allowing tools](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/allowing-tools).

## 9. Chọn model và kiểm soát mức sử dụng

Không có một model tối ưu cho mọi nhiệm vụ. Microsoft khuyên so sánh độ đúng, độ ổn định, thời gian và mức sử dụng, bao gồm các lần phải làm lại. Một model có giá thấp hơn chưa chắc cho tổng chi phí thấp hơn. Nguồn: [Optimize AI credit usage](https://code.visualstudio.com/docs/agents/guides/optimize-usage).

**Cách thử do handbook đề xuất:** lấy cùng một nhiệm vụ nhỏ, cùng yêu cầu và context; thử các lựa chọn sẵn có. Ghi số lần chỉnh lại và kết quả kiểm thử. Với việc đơn giản, thử model nhanh hoặc lựa chọn tự động; với bài toán cần suy luận nhiều, đánh giá model mạnh hơn bằng kết quả thực tế.

Để giảm công việc thừa:

- Chỉ rõ điểm vào trước khi yêu cầu agent tìm rộng toàn repo.
- Dùng cuộc trò chuyện mới cho nhiệm vụ mới.
- Chỉ bật công cụ/MCP cần cho công việc.
- Chốt yêu cầu trước một chuỗi chỉnh sửa lớn.

Các hướng tối ưu này được nêu trong [hướng dẫn mức sử dụng VS Code](https://code.visualstudio.com/docs/agents/guides/optimize-usage). Tại ngày đối chiếu, tài liệu hiện hành dùng **AI credits**; không dùng các con số premium requests trong bài cũ để suy ra hạn mức tài khoản hiện tại. Kiểm tra bảng sử dụng của tài khoản trước khi quyết định chi phí.

## 10. Kiểm soát quyền và dữ liệu

Agent có thể sửa file và chạy công cụ trong phạm vi quyền được cấp. Trong VS Code, chế độ Manual không có nghĩa mọi lần sửa file đều phải được duyệt. Dừng phiên cũng không tự hoàn tác tác động đã xảy ra; checkpoint không khôi phục mọi thao tác terminal hay dịch vụ bên ngoài. Nguồn: [VS Code cheat sheet — Stay in control](https://code.visualstudio.com/docs/agents/reference/ai-features-cheat-sheet).

Khi bắt đầu dùng agent trên dự án, đọc lệnh trước khi phê duyệt và xác định môi trường mà lệnh tác động. Với tài liệu hoặc kết quả từ nguồn bên ngoài, xem nội dung đó là dữ liệu cần đánh giá. Nguồn: [Secure development with AI](https://code.visualstudio.com/docs/agents/run/security).

**Quy tắc thực hành của handbook:** dùng dữ liệu giả lập hoặc log đã che thông tin nhạy cảm; không đưa mật khẩu, token, khóa riêng hay dữ liệu khách hàng vào prompt. Giới hạn quyền theo nhiệm vụ và theo chính sách tổ chức. Không suy ra quyền truy cập an toàn chỉ từ câu “không làm gì nguy hiểm” trong instructions.

Với tài khoản cá nhân, kiểm tra tùy chọn **Allow GitHub to use my data for AI model training** trong Copilot settings. GitHub phân biệt chính sách này với Business/Enterprise. Tắt dùng dữ liệu để huấn luyện không đồng nghĩa xử lý hoàn toàn trên máy bạn. Nguồn: [Managing Copilot policies — Model training and improvements](https://docs.github.com/en/copilot/how-tos/manage-your-account/manage-policies#model-training-and-improvements).

## 11. Khi Copilot làm sai

Bảng dưới là cách xử lý đề xuất, dựa trên nguyên tắc sửa prompt, bổ sung context và kiểm chứng đầu ra của [GitHub](https://docs.github.com/en/copilot/get-started/best-practices).

| Triệu chứng                        | Điều cần kiểm tra                      | Cách điều chỉnh                                          |
| ---------------------------------- | -------------------------------------- | -------------------------------------------------------- |
| Dùng hàm hoặc thư viện không có    | Phiên bản và dependency thật           | Gắn manifest; yêu cầu đối chiếu API chính thức           |
| Sửa lan sang phần khác             | Phạm vi nhiệm vụ và diff               | Dừng, chỉ rõ phần vượt phạm vi; bảo toàn thay đổi có sẵn |
| Lặp lại bản sửa không hiệu quả     | Giả thuyết chưa được kiểm chứng        | Quay lại bước tái hiện; yêu cầu bằng chứng nguyên nhân   |
| Kết quả sai nghiệp vụ              | Acceptance criteria còn mơ hồ          | Thêm ví dụ, trường hợp biên và quyết định đã chốt        |
| Trả lời nhầm repo                  | Context workspace nhiều repo           | Nêu repo sở hữu, đường dẫn và contract liên quan         |
| Test xanh nhưng tính năng lỗi      | Assertion hoặc tầng test không phù hợp | Kiểm tra hành vi thật và tình huống test bỏ sót          |
| Review nhiều nhận xét thiếu căn cứ | Thiếu chuẩn và phạm vi so sánh         | Yêu cầu finding có điều kiện gây lỗi và vị trí chính xác |
| Phiên chat mất trọng tâm           | Lịch sử trộn nhiều nhiệm vụ            | Tạo bản bàn giao ngắn rồi mở phiên mới                   |

Mẫu sửa hướng:

```text
Kết quả hiện tại vi phạm yêu cầu [X]: với đầu vào [A] phải ra [B],
nhưng đang ra [C]. Chưa mở rộng phạm vi.
Đọc lại [file/test], giải thích nguyên nhân và sửa đúng trường hợp này.
Chạy kiểm tra liên quan; không thay expected output để che lỗi.
```

## 12. Bài tập và đánh giá hiệu quả

Lộ trình dưới đây do handbook đề xuất. Học khái niệm trước, sau đó thực hành trên repo bài học hoặc môi trường local với dữ liệu giả.

| Buổi | Khái niệm                       | Bài tập                                           | Dấu hiệu đạt                                  |
| ---- | ------------------------------- | ------------------------------------------------- | --------------------------------------------- |
| 1    | Prompt, context, inline và chat | Giải thích một hàm rồi dùng inline viết đoạn ngắn | Bạn giải thích lại được code                  |
| 2    | Yêu cầu và ví dụ                | Viết prompt cho bộ lọc có trường hợp biên         | Hành vi mong đợi rõ trước khi sinh code       |
| 3    | Khảo sát và lập kế hoạch        | Yêu cầu Plan cho tính năng nhỏ                    | File, phạm vi và cách kiểm tra hợp lý         |
| 4    | Agent và kiểm chứng             | Triển khai một phần của kế hoạch                  | Diff đúng phạm vi, có bằng chứng chạy         |
| 5    | Debug và hồi quy                | Tái hiện rồi sửa một lỗi đã biết                  | Test chỉ ra lỗi và xác nhận bản sửa           |
| 6    | Instructions và skill           | Tìm một hướng dẫn bạn hay phải nhắc lại           | Chọn được cơ chế phù hợp, không cấu hình thừa |
| 7    | Đánh giá hiệu quả               | So sánh hai cách giao cùng loại nhiệm vụ          | Biết cách nào giảm thời gian và sửa lại       |

Theo dõi bốn chỉ số đơn giản: **thời gian đến kết quả đã xác minh, số lượt phải chỉnh lại, lỗi phát hiện sau bàn giao và mức sử dụng**. So sánh những việc có độ khó tương đương; một bài tập không đủ để kết luận model hoặc cách dùng nào tốt nhất.

## 13. Checklist dùng nhanh

Checklist do handbook tổng hợp để áp dụng trước và sau mỗi nhiệm vụ.

**Trước khi gửi:**

- [ ] Đúng repo và chế độ tương tác.
- [ ] Mục tiêu cùng tiêu chí đạt đã rõ.
- [ ] Có context cần thiết và ví dụ quan trọng.
- [ ] Phạm vi sửa cùng quyền công cụ phù hợp.
- [ ] Dữ liệu đính kèm đã được kiểm tra.

**Trước khi nhận kết quả:**

- [ ] Đã đọc diff và hiểu phần code quan trọng.
- [ ] Đã đối chiếu từng yêu cầu với hành vi thực tế.
- [ ] Có kết quả kiểm tra gắn với phiên bản code cuối.
- [ ] Không làm yếu test hoặc vô tình sửa phần ngoài nhiệm vụ.
- [ ] Phần chưa kiểm chứng được ghi rõ.

## 14. Nguồn chính thức và thứ tự học

### Các khóa học làm nền

| Nguồn                                                                                                                                                     | Dùng để học                                              | Phần handbook liên quan |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------- |
| [GitHub Skills — Getting Started with GitHub Copilot](https://github.com/skills/getting-started-with-github-copilot)                                      | Thực hành các cách tương tác trên một dự án nhỏ          | 1–5, 12                 |
| [Microsoft Learn — Fundamentals Part 1](https://learn.microsoft.com/en-us/training/paths/copilot/)                                                        | Kiến thức nền về Copilot và cách sử dụng                 | 1–4                     |
| [Microsoft Learn — Fundamentals Part 2](https://learn.microsoft.com/en-us/training/paths/gh-copilot-2/)                                                   | Review và sử dụng với ngôn ngữ lập trình                 | 5–6                     |
| [Microsoft Learn — Perform Code Maintenance Tasks](https://learn.microsoft.com/en-us/training/paths/perform-code-maintenance-tasks-github-copilot-agent/) | Refactor và xử lý vấn đề trong code với agent            | 5–6, 11                 |
| [Microsoft Learn — Develop Agents and Applications](https://learn.microsoft.com/en-us/training/paths/create-embed-custom-code-agents/)                    | Instructions, custom agents, phát triển theo spec và SDK | 7                       |

Các khóa bảo trì và agentic programming có bài tập thiên về C#/VS Code. Có thể học cách làm rồi áp dụng cho stack khác; handbook không chuyển các ví dụ đó thành khẳng định về NestJS, Vue hoặc Next.js. Phần SDK dành cho xây ứng dụng tích hợp agent, có thể học sau nếu mục tiêu hiện tại chỉ là sử dụng Copilot.

### Tài liệu sản phẩm dùng để đối chiếu

- [GitHub — Best practices](https://docs.github.com/en/copilot/get-started/best-practices): cách sử dụng và kiểm tra đầu ra.
- [GitHub — Prompt engineering](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering): yêu cầu, ví dụ và context.
- [Microsoft — AI features cheat sheet](https://code.visualstudio.com/docs/agents/reference/ai-features-cheat-sheet): thao tác VS Code hiện hành.
- [Microsoft — Plan work with agents](https://code.visualstudio.com/docs/agents/run/planning): lập và điều chỉnh kế hoạch.
- [Microsoft — Add a feature](https://code.visualstudio.com/docs/agents/guides/add-a-feature): quy trình từ yêu cầu đến xác minh.
- [GitHub — Review AI-generated code](https://docs.github.com/en/copilot/tutorials/review-ai-generated-code): kiểm tra code do AI tạo.
- [Microsoft — Agent customization concepts](https://code.visualstudio.com/docs/agents/concepts/customization): phân biệt cơ chế tùy chỉnh.
- [Microsoft — Customization overview](https://code.visualstudio.com/docs/copilot/customization/overview): chọn cơ chế theo nhu cầu.
- [GitHub — Custom instructions](https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions) và [bảng hỗ trợ](https://docs.github.com/en/copilot/reference/custom-instructions-support): phạm vi áp dụng.
- [Microsoft — Prompt files](https://code.visualstudio.com/docs/agent-customization/prompt-files) và [GitHub — Prompt files](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-files): khác biệt hỗ trợ giữa môi trường.
- [GitHub — CLI skills](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills): skill và giới hạn liên quan đến quyền.
- [GitHub — Using Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/overview), [command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) và [allowing tools](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/allowing-tools): thao tác, lệnh và quyền CLI.
- [GitHub — Responsible use of agents](https://docs.github.com/en/copilot/responsible-use/agents): giới hạn của agent và code review.
- [GitHub — Managing policies](https://docs.github.com/en/copilot/how-tos/manage-your-account/manage-policies#model-training-and-improvements): kiểm soát việc dùng dữ liệu cho huấn luyện.
- [Microsoft — Optimize AI credit usage](https://code.visualstudio.com/docs/agents/guides/optimize-usage): model, context và mức sử dụng.
- [Microsoft — Secure development with AI](https://code.visualstudio.com/docs/agents/run/security): công cụ, quyền và nguồn dữ liệu.

Học theo thứ tự bảng khóa học, dùng các liên kết trong từng mục để đào sâu. Khi thao tác hoặc tính năng trong khóa học khác phiên bản đang dùng, đối chiếu tài liệu sản phẩm hiện hành trước khi áp dụng.
