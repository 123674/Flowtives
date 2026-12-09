from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes.auth import router as auth_router
from routes.events import router as events_router
from routes.feedback import router as feedback_router
from routes.profile import router as profile_router
from dotenv import load_dotenv
from pathlib import Path


load_dotenv(Path(__file__).parent / ".env")



app = FastAPI(title="Flowtives API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/auth", tags=["auth"])
app.include_router(events_router, prefix="/events", tags=["events"])
app.include_router(feedback_router, prefix="/feedback", tags=["feedback"])
app.include_router(profile_router, prefix="/profile", tags=["profile"])

@app.get("/")
def root():
    return {"message": "Flowtives API is running"}