# Shaadi Bazaar

A Pakistani wedding marketplace demo for products, services, bookings, and orders.

## Technology

| Area | Technology |
|---|---|
| Frontend | Static HTML, CSS, and vanilla JavaScript |
| API | Node.js and Express |
| Database | Local PostgreSQL |
| Authentication | Backend-issued JWTs and bcrypt password hashes |
| Image uploads | Local `backend/uploads` directory |
| Email | Optional Gmail SMTP for OTP and notifications |
| Payments | Demo-only JazzCash/Easypaisa/Cash on Delivery selection |

## Requirements

- Node.js 20 or newer
- Docker with Docker Compose
- VS Code Live Server (or another static HTTP server) for the frontend

## Run locally

1. Start the local PostgreSQL database from the project root:

   ```sh
   docker compose up -d postgres
   ```

2. Create the backend environment file:

   ```sh
   cp backend/.env.example backend/.env
   ```

   Set `JWT_SECRET` to a long random value. Set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` (at least 12 characters). The example database URL matches the included Compose service.

3. Install backend dependencies and initialize the database:

   ```sh
   cd backend
   npm install
   npm run db:setup
   npm run db:seed
   npm run create-admin
   npm start
   ```

   The API listens on `http://localhost:5001`; its health endpoint is `http://localhost:5001/api/health`.

   `db:seed` is intended for an empty development database. It clears existing product/service data and related records before adding demo products and services.

4. Open the `frontend` folder using VS Code Live Server. The frontend is configured to call `http://localhost:5001/api` in `frontend/js/config.js`. If the static server uses a different origin, set that origin in `FRONTEND_URL` in `backend/.env`.

5. Sign in through `frontend/auth.html`. Use the administrator email and password configured in `backend/.env`; customer accounts can be registered through the signup form.

## Email and OTP

SMTP is optional for local development. If `EMAIL_USER` and `EMAIL_PASS` are not configured, signup OTPs are printed to the backend terminal in development mode. Configure SMTP before using email flows outside development.

## Local images

Admins can upload JPEG, PNG, WebP, or GIF images up to 5 MB from the product/service forms. Files are stored under `backend/uploads` and served by the API. This directory is local application data and is excluded from Git.

## Database scripts

- `npm run db:setup` creates tables, indexes, and default categories.
- `npm run db:seed` loads demo catalogue data and resets catalogue-related records.
- `npm run db:clean` clears development records but keeps administrator accounts.
- `npm run create-admin` creates or updates the admin account from the environment settings.

## Existing data

The local database starts independently; no existing hosted users, orders, bookings, or catalogue data are copied automatically. Existing customer accounts must be recreated, and catalogue data can be loaded with the local seed script or imported separately.

## Project layout

```text
database/                 PostgreSQL schema and demo data
backend/controllers/      API and business logic
backend/middleware/       JWT authentication and admin authorization
backend/routes/           Express routes
backend/scripts/           Database setup, seed, cleanup, and admin tools
frontend/                 Static pages, styles, and browser scripts
docker-compose.yml        Local PostgreSQL service
```

The application is now configured for a local PostgreSQL/API stack. AWS deployment architecture and instructions can be documented separately when requested.
