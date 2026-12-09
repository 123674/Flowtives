import base64
import os
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from db import get_supabase

router = APIRouter()
optional_bearer = HTTPBearer(auto_error=False)
MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024  # 2 MB


def get_optional_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(optional_bearer),
) -> Optional[dict]:
    """Return Firebase user claims if a valid Bearer token is present, else None."""
    if not creds:
        return None
    project_id = os.environ.get("FIREBASE_PROJECT_ID") or "flowtives-20f5d"
    try:
        decoded = id_token.verify_firebase_token(
            creds.credentials,
            google_requests.Request(),
            audience=project_id,
        )
        return {"uid": decoded["sub"], "email": decoded.get("email")}
    except Exception:
        return None


@router.post("", status_code=201)
async def submit_feedback(
    kind: str = Form(...),
    message: str = Form(...),
    email: str = Form(""),
    canContact: bool = Form(False),
    file: Optional[UploadFile] = File(None),
    user: Optional[dict] = Depends(get_optional_user),
):
    """Store user feedback (and optional screenshot) in Supabase FeedbackDB."""
    cleaned = message.strip()
    if not cleaned or len(cleaned) > 2000:
        raise HTTPException(status_code=400, detail="Feedback message must be 1-2000 characters.")

    attachment_name: Optional[str] = None
    attachment_data: Optional[str] = None
    if file and file.filename:
        raw = await file.read()
        if len(raw) > MAX_ATTACHMENT_BYTES:
            raise HTTPException(status_code=400, detail="Screenshot must be 2 MB or smaller.")
        attachment_name = file.filename
        mime = file.content_type or "image/png"
        attachment_data = f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"

    row = {
        "userId": user["uid"] if user else None,
        "kind": kind,
        "message": cleaned,
        "email": email.strip() or (user.get("email") if user else None),
        "canContact": canContact,
        "attachmentName": attachment_name,
        "attachmentData": attachment_data,
    }

    supabase = get_supabase()
    res = supabase.table("FeedbackDB").insert(row).execute()
    if not res.data:
        raise HTTPException(status_code=500, detail="Could not save feedback.")
    return {"ok": True, "id": res.data[0].get("id")}
