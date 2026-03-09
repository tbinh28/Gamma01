# EnglishQuiz — Thi Trắc Nghiệm Tiếng Anh

## Cấu trúc thư mục
```
quiz-app/
├── index.html       ← Mở file này trong trình duyệt
└── js/
    ├── app.js       ← State, event handlers, timer
    ├── parser.js    ← Bóc tách đề thi từ .docx / .pdf
    └── ui.js        ← Render giao diện
```

## Cách chạy (bắt buộc dùng local server)
Do dùng ES6 Modules, bạn cần chạy qua server — KHÔNG mở file:// trực tiếp.

### Cách 1 — Python (có sẵn trên Mac/Linux/iPad terminal)
```bash
cd quiz-app
python3 -m http.server 8080
# Mở trình duyệt: http://localhost:8080
```

### Cách 2 — Node.js
```bash
cd quiz-app
npx serve .
```

### Cách 3 — VS Code Live Server
Cài extension "Live Server" → chuột phải `index.html` → "Open with Live Server"

---

## Format đề thi hỗ trợ

### Câu hỏi
```
Câu 1: Which word has a different stress pattern?
A. beautiful     B. necessary
C. comfortable   D. impossible

Question 2: Choose the best answer.
A. go    B. goes    C. going    D. gone
```

### Đáp án (nhập vào ô "Đáp Án Tùy Chọn")
```
1A 2B 3C 4D 5A 6B 7C 8D
```
hoặc
```
1. A   2. B   3. C
```

### Bài đọc hiểu
Đoạn văn nằm trước nhóm câu hỏi sẽ tự động được nhận diện và ghim (sticky) khi scroll.

---

## Thiết bị đích
- Tối ưu hoá cho **Tablet / iPad** (nút bấm lớn, touch-friendly)
- Desktop & mobile cũng dùng được
