import os  
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse    
from fastapi.staticfiles import StaticFiles 
from slowapi.errors import RateLimitExceeded

from app.auth import router as auth_router
from app.profile import PHOTO_FOLDER, UPLOADS_FOLDER, router as profile_router 
from app.dashboard import router as dashboard_router
from app.limiter import limiter

app = FastAPI(title="ZabHub API")

# Rate limiting: too many requests from one IP get a 429 answer
app.state.limiter = limiter


@app.exception_handler(RateLimitExceeded)
def too_many_requests(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"detail": "Too many requests. Please wait a minute and try again"},
    )


# The React frontend runs on another port, so the browser needs this permission
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/auth", tags=["auth"])
app.include_router(dashboard_router, prefix="/dashboard", tags=["dashboard"])
app.include_router(profile_router, prefix="/profile", tags=["profile"])
# photos: make the folder if it is not there, and let the browser open /uploads/photos/<file>
os.makedirs(PHOTO_FOLDER, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_FOLDER), name="uploads")

@app.get("/health")
def health():
    return {"status": "ok"}