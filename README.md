# ZabHub - AI-Enhanced FYP Management System

### 📂 Repository Structure (Folders Guide)
* **`database/`** -> Is folder mein project ka shared database schema aur SQL files mojood hain.
* **`Laiba-Vandna/`** -> Yeh Laiba aur Vandna ka dedicated workspace hai (iska andar wala `frontend` aur `backend` folder use karein).
* **`Varsha-Humaira/`** -> Yeh Varsha aur Humaira ka dedicated workspace hai (iska andar wala `frontend` aur `backend` folder use karein).

---

### 🛠️ Team Members ke liye Instructions (Kaam kaise karna hai?)

1. **Repository Clone Karein:**
Sabse pehle apne computer par terminal khol kar repo clone karein:

 Jab baqi team members (jaise Vandna, Varsha ya Humaira) isko apne computer par clone karein gi, toh woh apna khud ka terminal kholen gi aur yahi command chalayengi
   git clone https://github.com/Laibajabbareng/zabhub.git
   cd zabhub

IMPORTANT BAAT
Apne Team Folder mein Kaam Karein:
Koi bhi direct root folder ya doosri team ke folder mein changes nahi karega.
Laiba aur Vandna sirf Laiba-Vandna/ wale folder ke andar (frontend ya backend) apna code likhengi.
Varsha aur Humaira sirf Varsha-Humaira/ wale folder ke andar apna code likhengi.

Code Push Karne ka Sahi Tareeqa:
Jab aap apne hissay ka code likh lein, toh terminal par yeh commands chala kar GitHub par push karein:
git add .
git commit -m "Apne kaam ke mutabiq chota sa message likhein (e.g. Added login UI)"
git pull origin main
git push origin main



EXAMPLEE
Varsha jab apna code Varsha-Humaira ke andar push karegi, toh uska tareeqa bilkul wahi hoga jo tumne upar likha hai! Bas farq yeh hoga ke woh apne computer par us folder ke andar kaam karegi.

Yeh raha poora step-by-step tareeqa jo Varsha follow karegi:

Terminal Kholegi:
Varsha apne computer par terminal khol kar project ki main directory mein jayegi (jahan usne clone kiya hoga):

Bash
cd zabhub
Apne Folder ke Andar Kaam Karegi:
Woh apne hissay ki files ko Varsha-Humaira/frontend ya Varsha-Humaira/backend ke andar banayegi ya paste karegi.

Commands Chalayegi:
Jab uska kaam mukammal ho jaye ga, toh woh terminal par yeh commands chalayegi:

Bash
git add .
git commit -m "Varsha ne frontend ka login page add kiya"
git pull origin main
git push origin main
Iska Faida Kya Hoga?
Jab Varsha git add . karegi, toh Git sirf usi folder ko uthayega jahan usne changes kiye hain (yaani Varsha-Humaira/).

Tumhara ya Laiba aur Vandna ka folder bilkul safe rahega, usmein koi change nahi hoga.
git pull origin main pehle chalane se yeh faida hoga ke agar tumne ya Vandna ne pehle koi code push kiya hoga, toh Varsha ka system update ho jayega aur koi conflict nahi aayega.



