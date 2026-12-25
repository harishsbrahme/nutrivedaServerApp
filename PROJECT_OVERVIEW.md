# Nutriveda Server — Project Overview

Backend REST API for **Nutriveda**, a nutrition app. Built with Node.js, Express 5, TypeScript, and MongoDB (Mongoose). It currently handles user accounts and authentication (JWT access and refresh tokens, password reset by email) and CRUD for food categories.

- **Author:** Harish Brahme
- **Repo:** https://github.com/harishsbrahme/nutrivedaServerApp
- **License:** MIT
- **Status:** Early stage (3 commits: initial setup, food category changes, deployment changes). No tests yet.

---

## Tech Stack

| Area | Library / Tool | Version |
|---|---|---|
| Runtime | Node.js (ES modules, `"type": "module"`) | — |
| Language | TypeScript | ^7.0.2 |
| Web framework | Express | ^5.2.1 |
| Database | MongoDB via Mongoose | ^9.10.2 |
| Auth | jsonwebtoken | ^9.0.3 |
| Password hashing | bcrypt | ^6.0.0 |
| Cookies | cookie-parser | ^1.4.7 |
| Email | nodemailer (Gmail service) | ^10.0.14 |
| Env vars | dotenv | ^18.0.4 |
| Dev runner | tsx (watch mode) | ^4.23.15 |

### Scripts

```bash
npm run dev     # tsx watch src/index.ts
npm run build   # tsc  -> outputs to dist/
npm start       # node dist/index.js
```

### TypeScript config highlights
`module: nodenext`, `target: esnext`, `rootDir: ./src`, `outDir: ./dist`, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax` (so type-only imports must use `import type`), `isolatedModules`, source maps and declarations on. Relative imports use the `.js` extension (e.g. `../services/user.service.js`), as NodeNext requires.

### Environment variables (`.env`, git-ignored)

| Variable | Purpose |
|---|---|
| `PORT` | Server port (default `3000`) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret used to sign every JWT (required: the app throws at startup without it) |
| `EMAIL_USER` | Gmail address used to send emails |
| `EMAIL_PASSWORD` | Gmail app password |

---

## Folder Structure

```
nutrivedaServer/
├── package.json
├── tsconfig.json
├── .env                 (not committed)
└── src/
    ├── index.ts                         # App entry: express, DB connect, middleware, routes, error handler
    ├── config/
    │   ├── database.ts                  # mongoose.connect(MONGODB_URI)
    │   └── jwt.ts                       # dotenv.config(); exports JWT_SECRET
    ├── routes/
    │   ├── index.ts                     # Mounts /api/users and /api/foodCategories, GET /
    │   ├── user.routes.ts
    │   └── foodcategory.routes.ts
    ├── controllers/                     # HTTP layer: read req, call service, send res
    │   ├── user.controller.ts
    │   └── foodcategory.controller.ts
    ├── services/                        # Business logic and validation
    │   ├── user.service.ts
    │   ├── foodcategory.service.ts
    │   └── email.service.ts             # nodemailer Gmail transporter, sendEmail()
    ├── daos/                            # Data access (Mongoose queries)
    │   ├── user.dao.ts
    │   └── foodcategory.dao.ts
    ├── models/
    │   ├── user.model.ts                # TS interfaces: User, JwtPayload
    │   ├── user.schema.ts               # Mongoose UserModel
    │   ├── foodcategory.model.ts        # TS interface: foodcategory
    │   └── foodcategory.schema.ts       # Mongoose FoodCategoryModel
    ├── middleware/
    │   ├── auth.middleware.ts           # Verifies Bearer JWT, sets req.user
    │   ├── authorization.middleware.ts  # Allows only role === 'Admin'
    │   └── error.middleware.ts          # Maps error messages to HTTP status codes
    └── types/
        └── express.d.ts                 # Adds `user: JwtPayload` to Express.Request
```

### Architecture / request flow

```
Route → [authMiddleware] → [authorizationMiddleware] → Controller → Service → DAO → Mongoose Model → MongoDB
                                                                                    ↓ (thrown Error)
                                                                          commonErrorHandler
```

- **Controllers** pull data from `req`, call the service, and choose the status code.
- **Services** hold validation and business rules. Imports from the DAO are renamed (e.g. `getAllCategories as GetAllCategories`) so they don't clash with the service's own exports.
- **DAOs** wrap Mongoose calls.
- The two modules handle errors differently:
  - **Users:** services *return string messages* (e.g. `"Email Is Missing"`), and the controller compares the string to decide the status code.
  - **Food categories:** services *throw `Error`s*. Express 5 sends rejected async handlers to `commonErrorHandler`, which maps the message to a status code.

---

## Data Models

Records are looked up by a custom numeric `id` field, not Mongo's `_id`.

### User (`users` collection)

| Field | Type | Notes |
|---|---|---|
| `id` | Number | required, unique |
| `name` | String | required |
| `email` | String | required (no unique index) |
| `password` | String | required, bcrypt hash (10 rounds) |
| `role` | String | required, default `'User'`; `'Admin'` unlocks admin routes |
| `resetToken` | String | password reset JWT |
| `resetTokenExpiry` | String | stores a Date |

TS interfaces (`user.model.ts`):
```ts
interface User { id: number; name: string; email: string; role: string; password: Date } // password typed as Date (likely a mistake)
interface JwtPayload { id: number; name: string; role: string; type: string }          // type: "access" | "refresh"
```

### FoodCategory (`foodcategories` collection)

| Field | Type | Notes |
|---|---|---|
| `id` | Number | required, unique |
| `name` | String | required, unique |
| `description` | String | required |
| `status` | Boolean | default `true` |

Compound index: `{ name: 1, status: 1 }`.

---

## API Endpoints

Base URL: `http://localhost:3000`

`GET /` → `"Hello World"`

### Users — `/api/users`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/getAllUsers` | Bearer + Admin | List users (`id`, `name`, `email` only) |
| GET | `/getUserById/:id` | Signed in | Get your own record, or any record as Admin; never includes password or reset token (404 if not found) |
| GET | `/getUserById` | Signed in | No id; returns "Invalid user id" to an Admin, 403 to others |
| POST | `/createUser` | Public | Register (role is always set to `User`) |
| POST | `/loginUser` | Public | Log in; returns an access token and sets a `refreshToken` cookie |
| POST | `/refreshAccessToken` | `refreshToken` cookie | Returns a new access token |
| POST | `/forgotPassword` | Public | Emails a reset token |
| POST | `/resetPassword` | Public | Sets a new password using the reset token |

**createUser body**
```json
{ "id": 1, "name": "Harish", "email": "harish@example.com", "password": "atLeast8chars" }
```
Validation: `id` must be a positive number; `name` must be a string of at least 3 letters (a–z only, no spaces or digits); `email` must contain `@` and `.`; `password` must be a string of at least 8 characters. Responses: `201` with the user, `400` with a validation message, `409` `{ message: "User ID already exists" }` on duplicate `id`.

**loginUser body** → `{ "email": "...", "password": "..." }`
- `200`: `{ id, name, email, role, token, refreshToken: "" }`, plus the `refreshToken` httpOnly cookie (7 days)
- `400`: validation message; `401`: `"Password Is Wrong"` / `"Email is not available"`

**forgotPassword body** → `{ "email": "..." }`: signs a 15-minute reset JWT (`type: "password-reset"`), saves it and its expiry on the user, and emails it with Gmail.

**resetPassword body** → `{ "token": "...", "newPassword": "..." }`: checks the JWT, that it matches the stored token, and that it hasn't expired; then hashes and saves the new password and clears the token. Returns `{ id, name, email, role }`, or `401 "Invalid reset token"`.

### Food Categories — `/api/foodCategories`

| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| GET | `/getAllCategories` | Public | — | List all |
| GET | `/getCategoryById/:id` | Public | — | Get one (404 if missing) |
| POST | `/createCategory` | Bearer + Admin | `{ "foodcategory": { id, name, description, status? } }` | Create (409 if the id exists) |
| PUT | `/updateCategory/:id` | Bearer + Admin | `{ "foodCategoryDetails": { ...fields } }` | Update (404 if missing) |
| DELETE | `/deleteCategory/:id` | Bearer + Admin | — | Delete (404 if missing) |

Note: create and update wrap the payload under **different keys** (`foodcategory` and `foodCategoryDetails`).

### Error handler mapping (`error.middleware.ts`)

| Error message | Status |
|---|---|
| `Category Not Found` | 404 |
| `Category ID already exists` | 409 |
| `Invalid request data` | 400 |
| anything else | 500 `{ message: "Internal Server Error" }` |

---

## Authentication & Authorization

- **Access token:** JWT signed with `JWT_SECRET`, expires in 1h, payload `{ id, name, role, type: "access" }`. Sent as `Authorization: Bearer <token>`.
- **Refresh token:** JWT, expires in 7d, `type: "refresh"`, stored in an httpOnly cookie named `refreshToken`.
- **Reset token:** JWT, expires in 15m, `type: "password-reset"`, also stored on the user document.
- `authMiddleware` checks the `Bearer` format, verifies the JWT, sets `req.user`, and confirms the user still exists in the DB. Errors are 401 (`token is missing`, `token is wrong`, `Token Expired`, ...).
- `authorizationMiddleware` allows only `req.user.role === 'Admin'` (otherwise 403). There is no endpoint to make an admin; change `role` in the DB directly.

---

## Known Issues / TODOs (found while reading the code)

1. **Hardcoded DB credentials:** `src/config/database.ts` has a fallback MongoDB connection string with a username and password, and it is committed to git. It should be removed and the password rotated.
2. **`.env` loads after the DB URL is read:** `dotenv.config()` only runs in `config/jwt.ts`, but `index.ts` imports `database.ts` first. So `process.env.MONGODB_URI` is still undefined when `DBURL` is computed, and the hardcoded fallback is always used. Fix: `import "dotenv/config"` as the first line of `index.ts`.
3. **Fixed: `getUserById` leaked sensitive fields.** It was public and returned the `password` hash and `resetToken`, which allowed account takeover. It now needs a login and strips both.
4. **Refresh and reset tokens work as access tokens:** `authMiddleware` never checks `payload.type === "access"`.
5. **`authMiddleware` can hang:** if the token has no `id`, the middleware never calls `next()` or sends a response.
6. **Email sender typo:** `email.service.ts` uses `process.env.EMAI_USER` for `from`.
7. **`forgotPassword`** throws `"User not found"`, which becomes a 500 and reveals which emails are registered (the success message suggests it was meant to hide that).
8. **`resetPassword`** doesn't handle `getUserById` returning the string `"User Not Found"`, and doesn't validate `newPassword` length.
9. **The user controller misses some validation strings** (`"Name Is Too Short"`, `"Email Is Not Valid"`, `"Id Is Not A Valid Number"`, `"Id is Not A Positive Number"`), so those inputs get a **201** with the error text. Also, `id: 0` is treated as missing.
10. **Two error-handling styles:** users return strings, categories throw errors. Moving users to thrown errors and the shared error middleware would be cleaner.
11. **`email` has no unique index**, so duplicate emails are possible and login picks the first match.
12. **`express.d.ts`** uses `JwtPayload` without importing it.
13. **Typing:** `User.password` is typed as `Date`; `resetTokenExpiry` is a `String` in the schema; `any` is used in many places.
14. The **`mongoose.connect` promise isn't awaited or caught** in `index.ts`, and there are no tests, request validation library, CORS, rate limiting, or logging.
15. **Misc:** the `"typescript"` package is listed under `dependencies` instead of `devDependencies`, and `user.service.ts` has an unused `import { error } from "console"`.

---

## Chef module (added for the NutrivedaChef mobile app)

Kitchen owners register, publish weekly menus, deliver tiffins and see earnings. New role `Chef`
(users created through `registerKitchen`). New files follow the existing layers
(routes → controllers → services → daos → models) and the "services throw, shared error handler
responds" style of the food category module.

| Area | Files |
|---|---|
| Models | `kitchen`, `menu` (weekly menu), `order` (tiffin orders), `earning` (payouts, reported issues) |
| Helpers | `utils/http-error.ts` (`HttpError` with status), `utils/validators.ts`, `utils/date.ts`, `utils/token.ts` (shared JWT signing, also used by login) |
| Middleware | `role.middleware.ts` (`requireRole`), `upload.middleware.ts` (multer, images ≤ 5 MB, saved in `uploads/`) |
| Script | `npm run seed:orders -- <chef email>` creates sample orders and a payout for testing |

All Chef routes need `Authorization: Bearer <access token>` and role `Chef`.
Errors are `{ "message": "...", "details"?: ... }`.

### `/api/kitchens`
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/registerKitchen` | Public | Body `{ owner: {name,email,password}, kitchen: {mobile, location{latitude,longitude,address?}, fssaiNumber, foodType: veg\|both, meals: lunch\|dinner\|both, maxTiffinsPerMeal, deliveryRadiusKm, deliveryTime, vegPrice, nonVegPrice?, upiId} }`. Creates the Chef user and a `pending` kitchen; returns `{ user, kitchen, token, refreshToken }` and sets the refresh cookie |
| GET | `/getMyKitchen` | Chef | The signed-in chef's kitchen |
| PUT | `/updateMyKitchen` | Chef | Replace kitchen details (same shape as `kitchen` above) |
| POST | `/uploadCertificate` | Chef | multipart field `certificate` (JPEG/PNG/WebP); served at `/uploads/<file>` |
| POST | `/setLeave` | Chef | `{ date: "YYYY-MM-DD", onLeave }`; skips (or restores) that day's scheduled tiffins |
| GET | `/getAllKitchens?status=` | Admin | List kitchens |
| PUT | `/updateKitchenStatus/:id` | Admin | `{ status: pending\|approved\|rejected }` |

### `/api/menus` (Chef)
| Method | Path | Description |
|---|---|---|
| GET | `/getWeekMenu?weekStart=YYYY-MM-DD` | The 7 days (Mon–Sun) starting at that week's Monday; empty days if none saved |
| PUT | `/saveMenuSlot` | `{ weekStart, dayIndexes[], meal, dishType: veg\|nonVeg, dishes[] }` |
| PUT | `/replaceWeekMenu` | `{ weekStart, days[7] }`, used by Undo |
| POST | `/deleteMenu` | `{ weekStart, dayIndex, scope: type\|meal\|day, meal, dishType }` |
| POST | `/fillFromLastWeek` | `{ weekStart }`, fills empty meals from the previous week |
| POST | `/publishMenu` | `{ weekStart }`; kitchen must be `approved`. Returns `{ menu, customersNotified }` |

### `/api/orders` and `/api/earnings` (Chef)
| Method | Path | Description |
|---|---|---|
| GET | `/api/orders/getTodayOrders?date=&meal=` | Orders plus counts (to cook, delivered, skipped, veg, non-veg) |
| PUT | `/api/orders/markDelivered/:id` | `{ delivered: boolean }` |
| GET | `/api/earnings/getEarningSummary?month=YYYY-MM` | earned / paid / due and recent days. Due = earned − payouts |
| POST | `/api/earnings/reportIssue` | `{ month?, message? }` |

`GET /health` returns `{ status: "OK" }` (used by the app's Settings › Server check).

Customer ordering does not exist yet, so `tiffinorders` are only created by the seed script for now.
The server now listens on `0.0.0.0` so a phone on the same Wi-Fi can reach it.

---

## GharSe flow (chef onboarding and customer app)

`routes/app.routes.ts` holds these routes. Uploaded identity and bank documents go to
Cloudinary as `authenticated` assets with random ids.

| Path | Auth | Purpose |
|---|---|---|
| `POST /api/auth/register`, `/login` | Public | Mobile + password; role `Chef` or `Customer`. A chef gets a `draft` kitchen |
| `GET /api/catalog` / `PUT` | Public / Admin | Choices shown in the apps (seeded from `models/catalog.model.ts`) |
| `/api/onboarding` (`personal`, `document/:slot`, `kitchen`, `speciality`, `payment`, `submit`) | Chef | Step-by-step application; `submit` moves `draft` to `pending` |
| `GET /api/marketplace/kitchens[/:id]` | Public | Approved kitchens and their published menus (no personal data) |
| `GET/POST /api/marketplace/orders`, `PUT /orders/:id/cancel` | Customer | Order and cancel tiffins |
| `GET /api/admin/summary` | Admin | Dashboard numbers |

Changes to earlier behaviour: kitchens may now be `draft`; a menu can be published before
approval (customers still only see approved kitchens); orders can be `cancelled`.

## Caching (Redis)

Set `REDIS_URL` (for example the Render Key Value URL) to turn the cache on. Without it the server reads straight from MongoDB, and if Redis stops the server falls back to MongoDB by itself. `GET /health` shows `"cache": "ready"` when it is working and `"off"` when it is not set.

| What | Key | Kept for | Cleared when |
|---|---|---|---|
| App settings (catalog) | `catalog` | 5 min | admin saves settings |
| Master menu for the apps | `master-menu` | 5 min | admin adds, edits or deletes a section, item or package |
| Approved kitchens list and each kitchen page | `kitchen:*` | 1 min | admin approves, rejects or deletes a kitchen, or changes the master menu |
| App animations | `lotties` | 5 min | admin adds, edits or deletes one |

Orders, accounts and anything private are never cached. Chef changes such as leave days show to customers within a minute; orders are always checked against fresh data.
