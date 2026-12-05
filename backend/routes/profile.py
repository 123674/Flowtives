from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from db import get_supabase
from dependencies.auth import get_current_user

from routes.events import ensure_user_exists

router = APIRouter()


class ProfileUpdate(BaseModel):
    userProfileLoc: Optional[str] = None


@router.get("")
def get_profile(user: dict = Depends(get_current_user)):
    """Fetch the authenticated user's profile from UserDB."""
    supabase = get_supabase()
    res = (
        supabase.table("UserDB")
        .select("userID, userProfileLoc")
        .eq("userID", user["uid"])
        .execute()
    )
    if not res.data:
        return {"userID": user["uid"], "userProfileLoc": None}
    return res.data[0]


@router.put("")
def update_profile(payload: ProfileUpdate, user: dict = Depends(get_current_user)):
    """Create or update the authenticated user's profile in UserDB."""
    supabase = get_supabase()
    ensure_user_exists(supabase, user)
    res = (
        supabase.table("UserDB")
        .update({"userProfileLoc": payload.userProfileLoc})
        .eq("userID", user["uid"])
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=400, detail="Could not update profile")
    return res.data[0]
