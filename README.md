# GlowGuard v2 🌿✨

> **Cloud-Native Skincare Routine Tracking, AI Ingredient Lookup & Chemical Safety System**

GlowGuard v2 (`v2.x.y`) is the upgraded release of **GlowGuard: Skincare Routine & Chemical Safety Application**, evolving from the v1 PHP/MySQL/React prototype (`v1.0.0`) toward a **March 2027** system defense. It pairs a **Kotlin Android mobile client** with a **web portal** backed by **Cloud Firestore**, **Firebase Authentication**, **Firebase App Check**, and **Firebase AI Logic (Gemini API)** using a **cache-first** architecture designed to protect free-tier quotas and keep AI-retrieved records behind **Beauty Consultant verification**.

---

## 🛡️ Tech Stack & Architecture

## 🛡️ Tech Stack & Badges

### Project & Status
![Version](https://img.shields.io/badge/Version-2.0.0--alpha.0-2E7D32?style=flat-square)
![Target Defense](https://img.shields.io/badge/Defense-March%202027-blue?style=flat-square)
![Architecture](https://img.shields.io/badge/Architecture-Cache--First-00897B?style=flat-square)

### Android (`android/`)
![Kotlin](https://img.shields.io/badge/Kotlin-7F52FF?style=flat-square&logo=kotlin&logoColor=white)
![Android Studio](https://img.shields.io/badge/Android%20Studio-3DDC84?style=flat-square&logo=androidstudio&logoColor=white)

### Web (`web/`)
![React](https://img.shields.io/badge/React-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

### Backend, Database & AI (`firebase/`)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=flat-square&logo=firebase&logoColor=black)
![Cloud Firestore](https://img.shields.io/badge/Cloud%20Firestore-NoSQL-FF6F00?style=flat-square&logo=firebase&logoColor=white)
![Gemini API](https://img.shields.io/badge/Firebase%20AI%20Logic-Gemini-4285F4?style=flat-square&logo=googlegemini&logoColor=white)
---

## 📁 Monorepo Structure

```text
GlowGuard-v2/
├── .github/
│   └── pull_request_template.md
├── android/                  # Kotlin Android client (user workflows, scan/search, routines)
├── web/                      # Web portal (consultant review, clash rules, admin controls)
├── firebase/                 # firebase.json, firestore.rules, indexes, seed data
├── docs/
│   ├── proposal/             # GlowGuard BSIT02-05 GRP 3.pdf
│   └── schema-notes.md       # v1 SQL -> Firestore mapping notes
├── .gitignore
├── AGENTS.md                 # Shared AI agent rules (Android Studio & VS Code)
└── README.md
```

---

## 📌 Problem Statement & v2 Design Principles

Skincare regimens involving actives such as **Retinoids**, **Direct Acids (AHA/BHA)**, and **Vitamin C** can cause barrier damage or ineffective layering if combined improperly. Users also struggle to parse ingredient labels, organize AM/PM routines, and separate verified records from unverified AI output.

### How GlowGuard v2 Solves This
1. **Cache-First Lookup Pipeline:** Reads Cloud Firestore before calling Firebase AI Logic (Gemini) for text queries or label photos, reducing RPM/RPD pressure and latency.
2. **Human-in-the-Loop Verification:** AI-generated product records are stored with a pending/unverified status until reviewed by a Beauty Consultant.
3. **Deterministic Clash Rules First:** Evaluates structured compatibility rules before optional plain-language AI explanations, preserving frequency-aware AM/PM scheduling.
4. **Role-Enforced Access Boundaries:** Protects reads, writes, and role elevation through Firebase Authentication and Firestore Security Rules rather than client-side UI hiding alone.

---

## 🌟 Features & Role Responsibilities

### 👤 Skincare Users (Primary: Android Client)
* Account sign-in, skin profile, and routine preferences.
* Product search and ingredient label photo lookup (cache-first).
* Digital product shelf and AM/PM routine builder/tracker with clash alerts.
* Skin-type-based product suggestions (rule-filtered / catalog-backed; informational only).

### 👩‍⚕️ Beauty Consultants (Primary: Web Portal)
* Review, edit, and verify/reject AI-retrieved product entries and ingredient lists.
* Manage ingredient compatibility rules and safety notes.

### 👑 System Administrators (Primary: Web Portal / Firebase Console)
* Manage user accounts, role assignments, and baseline catalog/rule records.
* Monitor basic system health, quota usage, and audit trails.

---

## 🗄️ Migration Notes: v1 SQL → v2 Firestore

The v1 prototype (`glowguard_db`) established the core domain concepts—`users`, `products`, `user_products`, `routines`, `routine_products`, `routine_logs`, `active_ingredients`, `product_ingredients`, `ingredient_clash_rules`, and catalog ownership/audit semantics (`user_id = NULL` global guard, `ON DELETE SET NULL` authorship).

In **v2**, those entities map to document collections and subcollections tuned for mobile queries and role rules (documented in `docs/schema-notes.md`), replacing local PHP/MySQL session & PDO endpoints with Firebase Auth, Firestore documents, and App Check-protected AI calls.

---

## 🚀 Setup & Workflow

### 1. Repository & Secrets Hygiene
* Keep `local.properties`, `google-services.json`, `serviceAccountKey*.json`, `web/.env`, and `web/node_modules/` out of Git (see `.gitignore`).
* Tag the archived v1 prototype as `v1.0.0` in its original repo; track v2 milestones with SemVer tags (`v2.0.0-alpha.x`, `v2.0.0-beta.x`, `v2.0.0`).

### 2. Firebase Setup (`firebase/`)
1. Create the Firebase project and enable **Authentication**, **Cloud Firestore**, and **App Check** (with debug tokens for local testing).
2. Configure **Firebase AI Logic** with pre-seeded demo products and clash rules in Firestore.
3. Deploy rules and indexes from `firebase/` after local emulator/rule checks.

### 3. Client Workspaces
* **Android (`android/`):** Open `android/` directly in Android Studio; wire `google-services.json` and Firebase BOM/SDKs; verify builds with `./gradlew assembleDebug`.
* **Web (`web/`):** Open `web/` in VS Code; configure Firebase JS SDK env vars from `.env.example`; run `npm install` and `npm run dev`.

---

## ⚠️ Scope & Limitations

* **Non-medical disclaimer:** GlowGuard is an informational guidance tool and does not provide medical diagnoses or replace dermatological care.
* **AI accuracy:** Model outputs can contain errors and must not be treated as authoritative until consultant-verified.
* **Quota & MVP bounds:** Free-tier/Spark limits and the March 2027 defense schedule prioritize core Android + Web verification flows over heavy recommendation engines or full cross-platform parity.

---

## 👥 Project Team (v2 Proposal Roster)

| Name | Assigned Role |
| :--- | :--- |
| **Bryan Josef E. Sarmiento** | UI/UX Designer and Mobile Frontend Developer |
| **Rainan Orte** | Backend and Database Developer |
| **Phillip Jerome D. Oiguel** | Main Web Developer & System Analyst |
| **John Dwayne F. Santiago** | Asst. Web Developer & Quality Assurance Tester |
| **Ghester B. Dupagan** | Asst. Web Developer |

> *Legacy v1 contributors:* Jordan Escano, Bryan Josef Sarmiento, Rainan Orte, Chirelou Quinto, Markrain Rodolfo, and John Jefferson.