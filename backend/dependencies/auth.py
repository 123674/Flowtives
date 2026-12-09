import os
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

security = HTTPBearer()


def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    """Verify a Firebase ID token and return the authenticated user's claims."""
    project_id = os.environ.get("FIREBASE_PROJECT_ID") or "flowtives-20f5d"

    try:
        decoded = id_token.verify_firebase_token(
            creds.credentials,
            google_requests.Request(),
            audience=project_id,
        )
        return {
            "uid": decoded["sub"],
            "email": decoded.get("email"),
            "name": decoded.get("name"),
        }
    except Exception as e:
        print("Firebase token verification error:", repr(e))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired authentication token: {e}",
        )
