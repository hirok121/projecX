# DeepMed

DeepMed is a web platform for trying research machine-learning models that screen for
diseases. A patient picks a disease, picks a model, enters lab values or uploads a scan, and
gets the model's prediction with its probabilities. An AI assistant answers health questions
and can read an attached lab report or image.

Live site: https://deepmed.up.railway.app

> DeepMed is a research and teaching project. Its predictions are not a diagnosis and must
> not replace a doctor.

## What it does

| For | Feature |
|---|---|
| Patients | Choose a disease, compare its models side by side, enter lab values or upload an MRI, CT or X-ray image, and read a printable result |
| Patients | Ask the AI assistant (Google Gemini) questions, and attach a lab report or image |
| Admins | Add diseases and models. Every uploaded model is test-predicted and only switched on if that test passes |
| Everyone | Sign in with email or Google, and read and write blog posts |

## How it is built

| Part | Technology |
|---|---|
| Frontend | React 18, Vite, Material UI |
| Backend | FastAPI, SQLAlchemy, PostgreSQL |
| Tabular models | scikit-learn pipelines |
| Image models | TensorFlow / Keras |
| AI assistant | Google Gemini API |
| Uploaded files | the backend's own storage volume |
| Email | Brevo |
| Hosting | Railway |

```
backend/            FastAPI app
  app/routers/      API routes
  app/services/     business logic
  app/engines/      loads models and runs predictions
  app/test/         backend tests
frontend/           React app
model_templates/    templates and a guide for building a model to upload
```

## Run it locally

You need **Python 3.13**, **Node.js 18 or newer**, and a **PostgreSQL** database.
SQLite does not work, because the blog table uses a PostgreSQL-only column type.

### 1. Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS / Linux
pip install -r requirements.txt
cp .env.example .env           # then fill in .env (see below)
uvicorn app.main:app --reload
```

The API runs at http://localhost:8000, with interactive documentation at
http://localhost:8000/docs. Tables are created on the first start.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env           # points the app at http://127.0.0.1:8000
npm run dev
```

Open http://localhost:5173.

### 3. Make yourself an admin

Set `SUPERUSER_EMAIL` in `backend/.env` to your email **before** you register. That account
becomes an admin when it signs up, and sees the **Admin** menu.

## Settings

Backend settings live in `backend/.env`. Never commit that file.

| Variable | Needed for | Example |
|---|---|---|
| `DATABASE_URL` | everything | `postgresql://user:password@localhost:5432/deepmed` |
| `SECRET_KEY` | sign-in tokens | a long random string |
| `FRONTEND_URL` | links in emails, CORS | `http://localhost:5173` |
| `SUPERUSER_EMAIL` | your admin account | `you@example.com` |
| `GEMINI_API_KEY` | the AI assistant | from [Google AI Studio](https://aistudio.google.com/apikey) |
| `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME` | verification and password-reset emails | from Brevo |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google sign-in | redirect: `http://localhost:5173/auth/google/callback` |
| `ML_MODELS_PATH` | where uploaded models and images are stored | `classifiers` (default) |
| `UPLOADS_MIN_FREE_MB` | image uploads stop below this much free space | `100` (default) |

The frontend reads `frontend/.env`. The two that matter are `VITE_API_BASE_URL` (the
backend address) and `VITE_FRONTEND_URL`.

## Add a model

Each model is uploaded as two files: a model file and a `config.json`. The
[model_templates](model_templates/README.md) folder has a tabular and an image template that
run on demo data, a script that runs the server's upload test on your computer, and the
library versions the server uses.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt   # pytest and hypothesis, once
python -m pytest app/test -q
```

The tests use a temporary SQLite database and do not touch your real data or call Gemini.
The image-model tests are skipped if TensorFlow is not installed.

## Deploy on Railway

The live site runs as three Railway services:

| Service | Root directory | Start command |
|---|---|---|
| Backend | `/backend` | `uvicorn app.main:app --host 0.0.0.0 --port 8000` |
| Frontend | `/frontend` | build `npm install && npm run build`, start `node node_modules/vite/bin/vite.js preview --host 0.0.0.0 --port 5173` |
| PostgreSQL | Railway template | |

- Both app services deploy automatically when `master` changes.
- Mount a volume on the backend at `/app/classifiers`, or uploaded models and images are lost
  on every deploy. Images go in its `uploads/` folder. Blog and example images are public;
  patient scans can only be opened by their owner and admins.
- Set the backend variables above in Railway, and set `VITE_API_BASE_URL` on the frontend to
  the backend's public address.
- There is no migration tool. New tables are created on start, but a new column on an
  existing table needs a script. The backend's pre-deploy command runs
  `python scripts/add_origin_column.py`, which is safe to run repeatedly.
