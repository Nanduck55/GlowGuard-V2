# GlowGuard

GlowGuard is a skincare routine web app. People build their AM and PM routines, track their progress, and get warnings when products have ingredients that clash. A team of beauty consultants curates the safety rules and product recommendations, and admins manage the users.

## Features

**For users**
- **Routine:** plan products for each day, switch between AM and PM, and tick products off. The week strip shows a progress circle for every day: yellow when AM is done, violet when PM is done, and green with a check when both are done.
- **Shelf:** keep your own products, with category, time of day and active ingredients.
- **Tracker:** see a week of check-ins for every product.
- **Safety warnings:** get an alert when a new product's active ingredient clashes with another one in the same routine. Warnings come in three levels: Potential Conflict, Caution and Info.
- **Recommendations (GlowCouncil):** products picked by consultants for your skin type, with an AM/PM toggle. "Add to Routine" puts one in your routine.
- **Account:** edit your profile and skin type, and reset a forgotten password by email.
- **Export:** download your data as an Excel file (one tab per section) or print it as a PDF.

**For beauty consultants**
- Manage **Safety Clash Rules**: two ingredients, a severity, a source reference (links open in a new tab) and the warning message.
- Manage **Curation**: add, edit, hide or delete recommendations, including the best time to use (AM, PM or both).
- View statistics and export the lists.

**For admins**
- Manage users (view, deactivate), approve or reject staff requests, and see usage statistics.

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router, Axios |
| Backend | PHP (PDO), no framework, PHPMailer for email |
| Database | MySQL / MariaDB (`glowguard_db`) |
| Local server | XAMPP (Apache + MySQL) |

## Project structure

```
GlowSem1/
├── glowguard/              # React frontend
│   ├── src/
│   │   ├── api/            # API client, services, export helpers
│   │   ├── components/     # shared UI (Modal, ExportButton, DayProgress, ...)
│   │   ├── context/        # app-wide state
│   │   └── pages/          # user pages, admin/ and consultant/
│   ├── .env.example
│   └── package.json
└── glowguard-backend/      # PHP API
    ├── auth/               # login, register, profile, password reset
    ├── admin/              # users, requests, stats
    ├── config/             # database, mailer, bootstrap
    ├── lib/                # helpers and PHPMailer
    ├── glowguard_db.sql    # database structure (+ sample data)
    └── *.php               # routines, products, tracker, recommendations, ...
```

## Getting started

### Requirements
- [XAMPP](https://www.apachefriends.org/) (Apache and MySQL)
- [Node.js](https://nodejs.org/) 18 or newer

### 1. Backend and database
1. Copy the `glowguard-backend` folder into XAMPP's `htdocs` folder, for example `C:\xampp\htdocs\GlowSem1\glowguard-backend`.
2. Start **Apache** and **MySQL** in the XAMPP control panel.
3. Open phpMyAdmin, create a database named `glowguard_db`, and import `glowguard_db.sql`.
4. Check the backend is reachable. Open `http://localhost/GlowSem1/glowguard-backend/auth/me.php`. Seeing `{"error":"Missing Authorization header."}` means it works.

### 2. Frontend
```bash
cd glowguard
npm install
```

Create a `.env` file next to `package.json` (see `.env.example`):

```
VITE_API_URL=http://localhost/GlowSem1/glowguard-backend
```

Then start the dev server:

```bash
npm run dev
```

Open the address Vite prints (usually `http://localhost:5173`). Restart the dev server after you change `.env`.

### 3. Create staff accounts
Admin and consultant accounts are created from the command line, and the script asks for the password:

```bash
php glowguard-backend/create-admin.php admin@example.com "Admin Name"
php glowguard-backend/create-consultant.php consultant@example.com "Consultant Name"
```

Normal users sign up on the website.

## Configuration

The backend reads its settings from environment variables, and every one has a local default.

| Variable | Purpose | Default |
| --- | --- | --- |
| `DB_HOST`, `DB_PORT` | database server | `localhost`, `3306` |
| `DB_NAME` | database name | `glowguard_db` |
| `DB_USER`, `DB_PASS` | database login | `root`, empty |
| `MAIL_USER`, `MAIL_PASS` | Gmail address and app password used to send password-reset emails | none |
| `MAIL_HOST` | mail server | `smtp.gmail.com` |
| `FRONTEND_URL` | used to build the reset-password link | `http://localhost:5173` |
| `CORS_ORIGIN` | website allowed to call the API | `*` |
| `APP_ENV` | `development` shows detailed errors | none |

**Security notes**
- Never commit passwords. Keep `.env` files and `glowguard_db.sql` (it can hold real user data) out of Git.
- For a live server, use a real database user (not `root`), and set `CORS_ORIGIN` to your site's address.
- Use a Gmail **app password** for `MAIL_PASS`, not your normal password.

## Main pages

| Page | Address | Who |
| --- | --- | --- |
| Routine | `/routine` | users |
| Shelf | `/shelf` | users |
| Tracker | `/tracker` | users |
| Recommendations | `/recommendations` | users |
| Account | `/account` | users |
| Users, Requests, Stats | `/admin/...` | admins |
| Rules, Curation, Stats | `/consultant/...` | consultants |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | start the development server |
| `npm run build` | build the app for production into `dist/` |
| `npm run preview` | preview the production build |

## Author

- Jordan Escaño – Frontend
- Rainan S. Orte – Backend
- Bryan Josef Sarmiento – UI/UX