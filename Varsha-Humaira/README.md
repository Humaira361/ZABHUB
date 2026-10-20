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
| `GET /auth/me` | Apni details (`can_supervise` bhi: supervisor aur coordinator ke liye true) | login |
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

## Coordinator

**Verification (ban chuki hai):** pehla coordinator ZabHub team khud `valid_zab_ids` table
mein daalti hai (role `coordinator`, naam, e-mail, campus). Wo phir normal signup karta hai, aur
backend check karta hai ke ZAB ID, campus, role aur e-mail us row se milte hain. Koi aur
coordinator ban kar signup kare to "Signup failed" aata hai. Naam aur program list se copy hote hain.

**Coordinator badalna (abhi nahi bana, plan hai):** ek campus ka ek hi coordinator hota hai.
Database mein iske liye `coordinator_transfers` table aur 2 functions pehle se maujood hain
(`request_coordinator_transfer`, `confirm_coordinator_transfer`). Flow:
1. Purana coordinator apne campus ke ek supervisor ko chunta hai (naya coordinator pehle supervisor hona chahiye).
2. Backend ek random token banata hai, database mein sirf uska hash save hota hai (2 din mein expire).
3. Naye banday ko invite jata hai aur wo token se accept karta hai.
4. Accept ke baad hi roles badalte hain: purana coordinator **supervisor** ban jata hai aur naya **coordinator**.
   Saare access naye ke paas aa jate hain, kyunki access `role` se chalta hai.
5. Naya invite bhejne par purana pending invite khud cancel ho jata hai.

Banne wale routes:

| Route | Kaun | Kaam |
|---|---|---|
| `GET /coordinator/supervisors` | coordinator | Apne campus ke supervisors ki list |
| `POST /coordinator/transfer` | coordinator | Invite banana |
| `POST /coordinator/transfer/accept` | naya banda | Token se accept karna |

Faisla baqi hai: invite kaise pahunche (asli e-mail, ya token coordinator ko dikhaya jaye
aur wo khud bheje).

**Coordinator bhi supervisor hota hai:** hamari university mein coordinator baqi supervisors ki
tarah groups ko supervise bhi karta hai, lekin wo **panel mein nahi hota**. Original schema mein
har user ka ek hi role hota hai, is liye coordinator group ka supervisor nahi ban sakta tha.
Isko `database/alter_coordinator_can_supervise.sql` file se theek kiya hai (schema ko dobara
chalaye bina, ek baar run karni hai):
- Group mein supervisor ke taur par coordinator aa sakta hai.
- Student apni supervisor request coordinator ko bhej sakte hain, aur wo accept kar sakta hai.
- Panel ke triggers nahi chhue, to coordinator panel head ya panel member nahi ban sakta.
- Student phir bhi kabhi supervisor nahi ban sakta.

**Login/signup mein coordinator:** coordinator ka ek hi account hota hai, ek hi login. Alag se
"supervisor ki tarah login" nahi hota. Login aur `GET /auth/me` ke jawab mein `role` `coordinator`
aata hai aur saath `can_supervise: true` bhi (supervisor ke liye bhi true, student ke liye false).
Frontend `can_supervise` dekh kar coordinator ko supervisor wale pages (apne groups, weekly tasks)
bhi dikha sakta hai, aur coordinator wale pages `role === "coordinator"` se. Supervisor wale
routes mein `require_role("supervisor", "coordinator")` likhna hai.

Backend mein jab supervisors ki list banegi (student 3 supervisors chunte hain) to query mein
`role IN ('supervisor', 'coordinator')` likhna hoga, sirf `'supervisor'` nahi.

## Database aur schema ka update

Schema ki files `database/` folder mein hain:
- `zabhub_projex_schema_final_v5.sql`: poori database (saari tables, triggers, functions).
- `alter_coordinator_can_supervise.sql`: **humne schema update kiya hai**, original file ko nahi chheda,
  ye chhoti file upar se lagti hai.

**Update kyun kiya:** hamari university mein coordinator bhi baqi supervisors ki tarah groups ko
supervise karta hai, lekin wo panel mein nahi hota. Original schema mein har user ka ek hi role hota
hai aur database khud rokta tha ke coordinator group ka supervisor ban sake.

**Is mein kya hai:**
1. `check_group_member` (trigger function): group mein supervisor ke taur par coordinator aa sakta hai.
2. `require_can_supervise` (nayi trigger function) aur 2 triggers (`trg_sreq_accepted`,
   `trg_spref_role`): supervisor request coordinator ko bheji ja sakti hai aur wo accept kar sakta hai.
3. `notify_document`: jab coordinator apne group ko document de to students ko notification jati hai.
4. Panel ke triggers nahi chhue, to coordinator panel head ya panel member nahi ban sakta. Student
   kabhi supervisor nahi ban sakta.

Ye file do baar chalane par bhi koi nuksan nahi. Is ke baad koi bhi team (Laiba-Vandna samet) jo is
database ko use kare, use ye file ek baar chalani hai.

### Docker se chalana
`Varsha-Humaira` folder mein. `docker-compose.yml` ab dono files khud chalati hai (pehle schema, phir ye update).

Bilkul naya database (purana data **mit jayega**):
```
docker compose down -v
docker compose up -d
```
Agar database pehle se chal raha hai aur data rakhna hai, to sirf update lagao:
```
Get-Content ..\database\alter_coordinator_can_supervise.sql | docker compose exec -T db psql -U zabhub -d zabhub
```
Aakhir mein `COMMIT` print hona chahiye.

### pgAdmin se chalana
1. Left side mein **Servers** par right click → **Register** → **Server**.
   - General mein Name: `ZabHub`
   - Connection mein Host: `localhost`, Port: `5433`, Maintenance database: `zabhub`,
     Username: `zabhub`, Password: `zabhub`. **Save** karo.
2. `ZabHub` → **Databases** → `zabhub` par right click → **Query Tool**.
3. Query Tool ke upar folder wale icon (Open File) se `database/alter_coordinator_can_supervise.sql`
   kholo aur **Execute** (play button ya F5) dabao. Neeche Messages mein `COMMIT` aana chahiye.
4. Check karne ke liye ye query chalao, ek row aani chahiye:
   ```sql
   SELECT proname FROM pg_proc WHERE proname = 'require_can_supervise';
   ```
5. Tables dekhne ke liye: `zabhub` → **Schemas** → **public** → **Tables** → `users` par right click →
   **View/Edit Data** → **All Rows**.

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
- Coordinator badalna (invite aur accept, upar "Coordinator" mein plan likha hai)
- Coordinator ki details jis se backend main verify ho and admin woh hoga 
- Coordinator ki staff list upload (CSV)
- Profile aur dashboard ke frontend pages
- Notifications ka alag route (list aur "read" mark karna)
- Partner finder, projects archive (FYP-1 final)
- Idea overlap checker, WBS aur Gantt, task tracking, weekly log (FYP-2)
- coordinator signup as supervisor hoga or coordinator?? yeh finalized nahi abhi  ( mere according as coordinator as coordinator signup login ho bcz uske bad use sbh dekhe ge screens-meeans supervisor wala bhi coordinator wala bhi and student side jo hoga woh toh hoga )