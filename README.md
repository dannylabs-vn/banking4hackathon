# 🏦 AI Loan Decision System — Smart Financial Advisor & Deterministic Engine

> **Dự án thuộc Alibaba Cloud & Qoder Hackathon (FSI Track — Financial Services Industry)**
> 
> Hệ thống cố vấn tài chính và ra quyết định vay vốn thông minh dành cho thị trường Việt Nam. Kết hợp sức mạnh của **Alibaba Cloud DashScope Qwen LLM** (hoặc Google Gemini) cho giao tiếp tự nhiên và **Deterministic Decision Engine** cho tính toán tài chính chính xác 100%, tuyệt đối không ảo giác số liệu (Zero Hallucination).

---

## 📌 1. Giới thiệu Sản phẩm (Product Overview)

Trong lĩnh vực Tài chính - Ngân hàng (FSI), sự chính xác của số liệu tính toán lãi suất, hạn mức và khả năng trả nợ là yếu tố sinh tử. **AI Loan Decision System** được thiết kế theo triết lý **"Hybrid Dual-Core"**:

1. **LLM Interaction Layer**: Đóng vai trò là chuyên viên tư vấn tài chính thân thiện, hiểu ngôn ngữ tự nhiên Tiếng Việt, tự động bóc tách nhu cầu (Intent Extraction), giải thích kết quả và trả lời thắc mắc về chính sách vay (RAG).
2. **Deterministic Decision Engine**: Đóng vai trò là lõi tính toán tài chính độc lập. **100% không phụ thuộc LLM**, đảm bảo mọi công thức tính toán DTI, lịch trả nợ (Gốc đều / Dư nợ giảm dần), điểm xếp hạng ngân hàng (MCDA) đều đạt độ chính xác tuyệt đối.

### 🌟 Tính năng Nổi bật (Key Features)

- **💬 Live AI Financial Advisor (`/chat`)**: Trò chuyện tự nhiên bằng Tiếng Việt. AI tự bóc tách nhu cầu vay (mua nhà, mua xe, tiêu dùng), thu nhập và hạn nợ; tự động hỏi dồn (Adaptive Follow-up) nếu thiếu thông tin.
- **⚡ Deterministic Calculator (`/calculate`)**: Tính toán thời gian thực các chỉ số tài chính:
  - Tỷ lệ DTI (Debt-to-Income Ratio).
  - Số tiền trả tháng đầu & lịch trả nợ chi tiết (Dư nợ giảm dần / Gốc cố định).
  - Đánh giá mức độ rủi ro hồ sơ (Low / Medium / High DTI).
- **🏆 Multi-Criteria Decision Analysis (MCDA Ranking)**: Xếp hạng và chấm điểm gợi ý các gói vay từ các ngân hàng lớn (Vietcombank, Techcombank, VPBank, MBBank, BIDV, Agribank, ACB...) dựa theo ưu tiên của người dùng (lãi suất thấp, hạn mức cao, thời hạn dài, phí phạt ít).
- **📚 Policy Query RAG Engine (`/policy-query`)**: Tra cứu điều khoản, phí phạt trả trước hạn, hồ sơ chứng minh thu nhập trực tiếp từ bộ tài liệu chính sách của các ngân hàng.
- **📈 Real-Time Market Data (`/market-rates`)**: Tích hợp dữ liệu kinh tế vĩ mô & tỷ giá thời gian thực từ FRED và Finnhub (USD/VND, Lãi suất FED, Trái phiếu chính phủ).

---

## 🏗️ 2. Kiến trúc Hệ thống (System Architecture)

### 📐 Sơ đồ Kiến trúc Tổng quan (High-Level Architecture)

```mermaid
graph TD
    User([👤 Khách hàng / Frontend App]) <--> |HTTP / SSE Stream| WebApp[📱 Next.js 14 Web App]
    WebApp <--> |REST API / JSON| APIServer[⚙️ Express TypeScript API]

    subgraph "Core API Microservice (apps/api)"
        APIServer --> ChatRoute[/chat Router]
        APIServer --> CalcRoute[/calculate Router]
        APIServer --> PackRoute[/packages Router]
        APIServer --> MarketRoute[/market-rates Router]

        subgraph "AI & RAG Subsystem"
            ChatRoute --> LLMProvider{LLM Provider Interface}
            LLMProvider -->|Option 1| DashScope[Alibaba Cloud DashScope / Qwen]
            LLMProvider -->|Option 2| Gemini[Google Gemini API]
            ChatRoute --> RAG[Policy Vector Search & Context Retrieval]
        end

        subgraph "Deterministic Calculation Subsystem"
            ChatRoute --> DecEngine[🧮 Decision Engine]
            CalcRoute --> DecEngine
            DecEngine --> ScoreLog[MCDA Ranking & DTI Calculation]
        end

        subgraph "Market Data Integration"
            MarketRoute --> FRED[FRED API]
            MarketRoute --> Finnhub[Finnhub API]
        end
    end
```

### ⚙️ Nguyên lý Hoạt động của Lõi Dual-Core

| Thành phần | Vai trò | Công nghệ | Đảm bảo tính chính xác |
| :--- | :--- | :--- | :--- |
| **LLM Layer** | Bóc tách tham số vay từ câu hội thoại & Diễn giải kết quả bằng văn phong tự nhiên. | Alibaba DashScope Qwen / Google Gemini | Không tham gia tính toán toán học. |
| **Decision Engine** | Tính lịch trả nợ, tính tỷ lệ DTI, chấm điểm và xếp hạng gói vay. | Pure TypeScript / Zero Dependencies | 100% Toán học định tính, unit test độc lập. |
| **RAG Policy Engine** | Tra cứu điều khoản văn bản chính sách ngân hàng. | Vector Embeddings & Context Retrieval | Trích dẫn nguồn (Citations) từ tài liệu thực tế. |

---

## 📂 3. Cấu trúc Dự án (Repository Structure)

Monorepo được quản lý sạch sẽ theo kiến trúc Apps / Packages:

```
Alibaba-Hackathon/
├── apps/
│   ├── api/                    # Backend API Microservice (Node.js + Express + TypeScript)
│   │   ├── src/
│   │   │   ├── decision-engine/# Lõi tính toán tài chính định tính (Pure Math)
│   │   │   ├── llm/            # LLM Provider Abstraction (DashScope Qwen & Gemini)
│   │   │   ├── market-data/    # Tích hợp API tỷ giá & thị trường tài chính
│   │   │   ├── routes/         # Express API Routes (/chat, /calculate, /packages, v.v.)
│   │   │   ├── services/       # Business Logic & RAG Policy Search
│   │   │   └── server.ts       # Main Entrypoint Server
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── web/                    # Frontend Web App (Next.js 14 App Router + Tailwind/CSS)
│       ├── app/                # Pages (/advisor, /browse, /compare)
│       ├── components/         # Interactive UI Components & Estimator Cards
│       ├── lib/                # API Client Utilities & Types
│       └── package.json
│
├── docker-compose.yml          # Containerization Orchestration
└── README.md                   # Tài liệu hướng dẫn hệ thống
```

---

## 🚀 4. Hướng dẫn Chạy ứng dụng (Quickstart Guide)

### 📋 Yêu cầu môi trường
- **Node.js**: `>= v18.0.0`
- **npm**: `>= 9.0.0`

### 🔧 1. Khởi động Backend API (`apps/api`)

```bash
cd apps/api
npm install

# Tạo file môi trường (nếu chưa có)
cp .env.example .env
```

Cấu hình file `apps/api/.env`:
```env
LLM_PROVIDER=dashscope
DASHSCOPE_API_KEY=your_alibaba_dashscope_key_here
DASHSCOPE_MODEL=qwen-plus
PORT=4000
FRONTEND_ORIGIN=http://localhost:3000
```

Chạy API server:
```bash
npm run dev     # Server lắng nghe tại http://localhost:4000
```

Chạy Unit Tests độc lập cho Decision Engine:
```bash
npm test        # 55/55 unit tests pass hoàn toàn không cần mạng hay API Key
```

### 📱 2. Khởi động Frontend Web (`apps/web`)

```bash
cd apps/web
npm install
npm run dev     # Giao diện web chạy tại http://localhost:3000
```

---

## 🧪 5. Kiểm chứng Độ tin cậy (Proof of Determinism)

Điểm cốt lõi giúp hệ thống đáp ứng các tiêu chuẩn khắt khe của ngành Tài chính - Ngân hàng:

1. **Khả năng chạy Standalone không cần LLM Key**: Các API `/calculate`, `/packages`, `/market-rates` hoạt động độc lập 100% ngay cả khi không có kết nối Internet hoặc không có LLM Key.
2. **Kiểm thử tự động (Automated Testing)**: Bộ 55 Unit Tests trong `apps/api` đảm bảo mọi trường hợp biên (Biên thu nhập 0, DTI cao, khoản vay vượt hạn mức ngân hàng, ưu tiên lãi suất vs. phí phạt) đều được xử lý đúng cam kết.

---

## 🏆 Đóng góp cho Hackathon

Dự án được xây dựng với mục tiêu định hình tiêu chuẩn mới cho ứng dụng **AI trong ngành FSI**:
- **Tin cậy**: Số liệu chính xác đến từng đồng.
- **Minh bạch**: Diễn giải nguyên nhân vì sao ngân hàng A được chọn trước ngân hàng B dựa trên thuật toán MCDA.
- **Trải nghiệm mượt mà**: Giao diện Modern Glassmorphism phản hồi tức thì dưới 50ms cho các phép tính tài chính phức tạp.
