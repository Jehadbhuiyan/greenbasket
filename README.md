# 🥬 GreenBasket Backend
### Powering a Smart Grocery Marketplace

GreenBasket Backend is the server-side application of the GreenBasket Smart Grocery Marketplace & Delivery Platform.

Built with Node.js, Express.js, TypeScript, and MongoDB, it provides the APIs and business logic required to power a multi-vendor grocery marketplace.

It handles authentication, role-based access, product management, order processing, payment integration, AI-powered assistance, and marketplace operations.

---

## 🌐 Project Links

- **Frontend:** https://greenbasket-web-gilt.vercel.app
- **Backend API:** https://greenbasket-hw2m.vercel.app
- **GitHub Repository:** https://github.com/Jehadbhuiyan/greenbasket

---

## 🎯 Backend Responsibilities

The backend acts as the central engine of GreenBasket.

Its primary responsibilities include:

- Managing user authentication and sessions.
- Enforcing role-based authorization.
- Managing customers, store managers, and administrators.
- Handling grocery products, categories, and stores.
- Processing shopping carts and orders.
- Managing multi-store order workflows.
- Integrating secure online payments through Stripe.
- Providing AI-powered assistance through Google Gemini.
- Managing application data using MongoDB.

---

## ⭐ Core Backend Features

### 1. Authentication & Authorization
- Better Auth integration.
- Secure session-based authentication.
- Role-based access control.
- Protected API operations.
- Customer, Store Manager, and Admin roles.

### 2. Multi-Vendor Marketplace Management
- Store management.
- Product and category management.
- Store-specific inventory operations.
- Role-based management permissions.

### 3. Order & Checkout Management
- Order creation and processing.
- Multi-store order organization.
- Delivery information management.
- Order status management.

### 4. Secure Payment Integration
- Stripe Checkout integration.
- Payment session creation.
- Payment status verification.
- Success, failure, and cancellation workflows.

### 5. AI-Powered Grocery Assistant
- Google Gemini API integration.
- Backend-powered AI requests.
- Grocery-related intelligent assistance.

---

## 🛠️ Technology Stack

| Category | Technology |
|---|---|
| Runtime | Node.js |
| Framework | Express.js 5 |
| Language | TypeScript |
| Database | MongoDB |
| Database Adapter | Better Auth Mongo Adapter |
| Authentication | Better Auth |
| Validation | Zod |
| Payment | Stripe |
| AI Integration | Google GenAI |
| File Upload | Multer |
| Environment | dotenv |
| Development | tsx |

---

## 📦 Installation & Setup

### Prerequisites
- Node.js
- npm
- MongoDB database
- Stripe account and API credentials
- Google Gemini API key

### 1. Clone the repository

```bash
git clone YOUR_BACKEND_REPOSITORY_URL
```

### 2. Navigate to the project

```bash
cd greenbasket-backend
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env` file in the project root.

Add the environment variables required by the application.

**Never commit your `.env` file or expose secret credentials publicly.**

### 5. Run the development server

```bash
npm run dev
```

The development server runs on:

```text
http://localhost:9000
```

---

## 🚀 Production Build

Build the TypeScript application:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

### Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server with watch mode |
| `npm run build` | Compile TypeScript |
| `npm start` | Start production server |
| `npm run typecheck` | Check TypeScript types |
| `npm run seed:admin` | Run admin seed script |

---

## ☁️ Deployment

The backend can be deployed using Render or another Node.js hosting provider.

**Render Configuration**

| Setting | Value |
|---|---|
| Runtime | Node |
| Build Command | `npm install && npm run build` |
| Start Command | `npm start` |

Configure all required environment variables in the hosting provider's environment settings.

---

## 🔐 Security & Reliability

- Session-based authentication.
- Role-based access control.
- Server-side request validation.
- Environment-based secret management.
- Secure payment processing workflows.
- Protected administrative operations.

---

## 🔮 Future Improvements

- Real-time order and delivery updates.
- Advanced analytics and reporting APIs.
- Smart inventory forecasting.
- Improved AI-powered recommendations.
- Automated notification services.
- Additional payment gateway integrations.

---

## 🌱 Project Vision

GreenBasket Backend aims to provide a scalable and reliable foundation for a modern multi-vendor grocery marketplace.

By combining secure authentication, intelligent automation, payment processing, and centralized marketplace management, it enables local grocery businesses to participate in the growing digital commerce ecosystem.

---

**GreenBasket — Fresh Groceries, Delivered Smartly.** 🥬