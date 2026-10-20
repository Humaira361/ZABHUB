"# Varsha and Humaira Workspace" 
# Varsha and Humaira Workspace

Is folder mein ZabHub ka **student side** ka kaam hai. Abhi tak ye ho chuka hai:
signup, login, profile, edit profile (photo ke saath) aur dashboard ka **backend**,
aur signup/login/home ka frontend.

## Folder kaisa hai

```
Varsha-Humaira/
  docker-compose.yml     database chalane ke liye (PostgreSQL)
  backend/               FastAPI (Python)
    app/
      main.py            app shuru karta hai, routes jorta hai, CORS aur photos ka folder
      db.py              database se connection
      limiter.py         ek IP se zyada koshishein rokta hai
      security.py        password hash, token, "kaun login hai"
      auth.py            signup, login, me
      profile.py         profile dekhna, edit karna, photo
      dashboard.py       dashboard ka route
      form_checks.py     form ki ghaltiyan pakadta hai
      user_queries.py    signup/login/profile ka SQL
      dashboard_queries.py  dashboard ke cards ka SQL
    .env.example         .env mein kya likhna hai
    requirements.txt     Python packages
  frontend/              React (Vite)
    src/pages/           Login, Signup, Home
```

Har kaam ki apni file hai: `form_checks.py` galti pakadta hai, `user_queries.py`
database se baat karta hai, aur `auth.py`, `profile.py`, `dashboard.py` sirf routes chalate hain.

## Kaise chalayen (pehli baar)

Zaroorat: Python, Node.js aur Docker Desktop.

### 1. Database
`Varsha-Humaira` folder mein:
```
docker compose up -d
```
Pehli baar chalane par saari tables `database/zabhub_projex_schema_final_v5.sql` se
khud ban jati hain. Database `localhost:5433` par chalta hai
(user `zabhub`, password `zabhub`, database `zabhub`).
Shuru se dobara karne ke liye: `docker compose down -v` phir `docker compose up -d`.

### 2. Backend
```
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```
Ab `.env` kholo aur ye likho:
```
DATABASE_URL=postgresql://zabhub:zabhub@localhost:5433/zabhub
SECRET_KEY=yahan_lambi_random_key
```
Key banane ka command: `python -c "import secrets; print(secrets.token_hex(32))"`

`.env` kabhi GitHub par push nahi hoti (`.gitignore` mein hai).

Phir server chalao:
```
uvicorn app.main:app --reload
```
Browser mein `http://localhost:8000/docs` kholo, wahan saare routes ki list hai
aur wahin se test bhi ho jate hain.

### 3. Frontend
```
cd frontend
npm install
npm run dev
```
`http://localhost:5173` par khulta hai. Backend pehle se chal raha hona chahiye.

## Routes

Token wale routes ke liye pehle login karo, `access_token` copy karo, aur `/docs`
mein upar **Authorize** dabao kar paste karo.

| Route | Kaam | Kaun |
|---|---|---|
| `POST /auth/signup` | Account banana | sab |
| `POST /auth/login` | Login, token milta hai | sab |
| `GET /auth/me` | Apni details | login |
| `GET /profile/options` | Profile ke dropdown ki list (domains, skills, tools) | login |
| `GET /profile/me` | Apni profile aur photo ka address | login |
| `PUT /profile/me` | Profile edit (naam, bio, domains, skills, tools, visibility) | sirf student |
| `POST /profile/photo` | Photo upload (JPG/PNG, max 2 MB) | login |
| `DELETE /profile/photo` | Photo hatana | login |
| `GET /dashboard` | Dashboard ke cards | login |

Photo ka address `http://localhost:8000` + `photo_url` hota hai (jaise `/uploads/photos/...`).

## Rules jo backend check karta hai

**Signup**
- Student: ZAB ID 7 digit ki, e-mail `bscsXXXXXXX@szabist.pk` ya `bsseXXXXXXX@szabist.pk`
  (ZAB ID us mein ho), batch 4 digit saal (jaise 2025).
- Supervisor aur coordinator: wo pehle coordinator ki staff list (`valid_zab_ids` table)
  mein hone chahiye, aur ZAB ID, campus, role aur e-mail us se milne chahiye.
- Password: 8 se 72 characters, ek letter aur ek number.
- Staff ki har galti par ek hi message ("Signup failed..."), taake bahar se koi andaza na laga
  sake ke staff list mein kaun hai.

**Login**
- Galat ID ya galat password dono par ek hi message, taake pata na chale ke ID maujood hai.
- 5 galat passwords ke baad account 15 minute ke liye lock (429).
- Sahi login par token milta hai jo 8 ghante chalta hai.
- Ek IP se signup ya login par minute mein 10 se zyada koshish nahi (429).

**Profile**
- Bio max 160 characters, domains max 3, skills max 10, tools max 10.
- Dropdown ke ilawa apni likhi hui skill bhi save ho sakti hai. "Python" aur "python" ek hi ginte hain.
- Profile "complete" tab hoti hai jab kam az kam 1 domain aur 1 skill ho.
- Supervisor aur coordinator ki profile nahi hoti, un ke liye `GET /profile/me` mein `profile` null aata hai.

## Dashboard mein kya hai
- Student: unread notifications aur latest 5, profile complete hai ya nahi, group card,
  partner requests ginti, agle 5 deadlines (apne batch aur campus ke).
- Supervisor / coordinator: abhi sirf naam, role aur notifications.
- Group, requests aur deadlines ka data tab bharega jab partner finder aur coordinator ka hissa bane ga.

## Supervisor / coordinator ka signup test karne ke liye
Coordinator ki staff list upload ka route abhi nahi bana. Test ke liye ek row haath se daalo
(`Varsha-Humaira` folder mein):
```
docker compose exec db psql -U zabhub -d zabhub -c "INSERT INTO valid_zab_ids (zab_id, full_name, email, role, program, campus) VALUES ('1001', 'Dr Test', 'test@szabist.pk', 'supervisor', 'BSCS', 'Karachi');"
```
Phir signup mein wohi ZAB ID `1001`, e-mail `test@szabist.pk`, role supervisor, program BSCS, campus Karachi daalo.

## Database mein user dekhna
```
docker compose exec db psql -U zabhub -d zabhub -c "SELECT id, zab_id, email, full_name, role, last_login_at FROM users;"
```

## Abhi nahi bana (baad mein)
- Password change
- Coordinator ki staff list upload (CSV)
- Coordinator ki details jis se backend main verify ho and admin woh hoga 
- Profile aur dashboard ke frontend pages
- Notifications ka alag route (list aur "read" mark karna)
- Partner finder, projects archive (FYP-1 final)
- Idea overlap checker, WBS aur Gantt, task tracking, weekly log (FYP-2)