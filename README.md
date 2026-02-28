<h1 align="center">🖥️ TRYBUY — Frontend</h1>

<p align="center">
  <em>The React frontend for <strong>TRYBUY</strong> — a niche product review social platform built <strong>by developers, for developers</strong>.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
</p>

<hr />

## ✨ Features

- 🔐 **Authentication** — Login, registration with OTP verification, and protected routes via JWT.
- 📝 **Review System** — Create, browse, and interact with structured product reviews.
- 💬 **Comments & Replies** — Multi-level threaded comments with OP badges.
- 👍👎 **Voting** — Upvote / Downvote on reviews and comments.
- 🔖 **Bookmarks** — Save your favorite reviews for later.
- 📱 **Responsive Design** — Mobile-first layout powered by Tailwind CSS.
- 🎨 **Component Architecture** — Clean, reusable components with separation of concerns.

## 🏗️ Tech Stack

| Technology          | Purpose                                            |
| ------------------- | -------------------------------------------------- |
| ⚛️ **React 19**     | UI library with modern hooks & concurrent features |
| 🔷 **TypeScript**   | Type-safe development experience                   |
| ⚡ **Vite**         | Lightning-fast dev server & build tool             |
| 🎨 **Tailwind CSS** | Utility-first CSS framework                        |
| 🧭 **React Router** | Client-side routing & navigation                   |
| 🔑 **Context API**  | Authentication state management                    |

## 📁 Project Structure

```
src/
├── assets/          # Static assets (images, icons)
├── components/      # Reusable UI components
│   ├── auth/        #   Auth-related components (ProtectedRoute)
│   ├── layout/      #   Layout components (AppLayout)
│   └── ui/          #   Generic UI primitives
├── context/         # React Context providers (AuthContext)
├── lib/             # Utilities & mock data
└── pages/           # Route-level page components
    ├── HomePage
    ├── LoginPage
    ├── RegisterPage
    ├── CreateReviewPage
    └── ReviewDetailPage
```

## 🚀 Getting Started

### Prerequisites

- **Node.js** ≥ 18
- **npm** or **yarn**

### Installation

```bash
# Clone the repository
git clone https://github.com/your-org/trybuy.com.git
cd trybuy.com/trybuy-fe

# Install dependencies
npm install

# Start the development server
npm run dev
```

The app will be available at `http://localhost:5173` by default.

### 📦 Available Scripts

| Command           | Description                         |
| ----------------- | ----------------------------------- |
| `npm run dev`     | 🔥 Start dev server with HMR        |
| `npm run build`   | 📦 Build for production             |
| `npm run preview` | 👀 Preview production build locally |
| `npm run lint`    | 🔍 Run ESLint checks                |

## 🔗 Related

- 🔙 [Backend (NestJS)](../trybuy-be/) — API server & business logic
- 🌐 [Live Site](https://trybuy.com/) — Visit TRYBUY
- 💬 [Discord Community](https://youtu.be/hcz1-Srwh6k) — Join the discussion
