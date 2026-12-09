import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from db import get_supabase
from dependencies.auth import get_current_user

router = APIRouter()


class EventCreate(BaseModel):
    title: str
    description: Optional[str] = None
    color: str = "lavender"
    startTime: str
    endTime: str


class EventUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    color: Optional[str] = None
    startTime: Optional[str] = None
    endTime: Optional[str] = None


class EventsBulkCreate(BaseModel):
    events: list[EventCreate] = Field(min_length=1, max_length=500)


class EventsBulkDelete(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=500)


def ensure_user_exists(supabase, user: dict):
    """Ensure a UserDB row exists for this Firebase uid before inserting into EventsDB."""
    uid = user["uid"]
    existing = supabase.table("UserDB").select("userID").eq("userID", uid).execute()
    if not existing.data:
        supabase.table("UserDB").insert({
            "userID": uid,
            "userNameEncrypted": user.get("name") or "",
            "userNameEncryptedIv": "",
            "userNameEncryptedAuthTag": "",
            "userNameEncryptedKeyVersion": 1,
            "emailEncrypted": user.get("email") or "",
            "emailEncryptedIv": "",
            "emailEncryptedAuthTag": "",
            "emailEncryptedKeyVersion": 1,
            "emailBlindIndex": uid,
            "passwordHashed": "firebase-auth",
        }).execute()


@router.get("")
def list_events(user: dict = Depends(get_current_user)):
    """Return only the authenticated user's events."""
    supabase = get_supabase()
    res = (
        supabase.table("EventsDB")
        .select("*")
        .eq("userId", user["uid"])
        .order("startTime")
        .execute()
    )
    return res.data


@router.post("", status_code=201)
def create_event(payload: EventCreate, user: dict = Depends(get_current_user)):
    """Create a new event owned by the authenticated user."""
    supabase = get_supabase()
    ensure_user_exists(supabase, user)

    row = {
        "id": str(uuid.uuid4()),
        "title": payload.title,
        "description": payload.description,
        "color": payload.color,
        "userId": user["uid"],
        "startTime": payload.startTime,
        "endTime": payload.endTime,
    }
    res = supabase.table("EventsDB").insert(row).execute()
    if not res.data:
        raise HTTPException(status_code=400, detail="Could not create event")
    return res.data[0]


@router.post("/bulk", status_code=201)
def create_events(payload: EventsBulkCreate, user: dict = Depends(get_current_user)):
    """Create a timetable-sized batch of events in one database request."""
    supabase = get_supabase()
    ensure_user_exists(supabase, user)

    rows = [
        {
            "id": str(uuid.uuid4()),
            "title": event.title,
            "description": event.description,
            "color": event.color,
            "userId": user["uid"],
            "startTime": event.startTime,
            "endTime": event.endTime,
        }
        for event in payload.events
    ]
    res = supabase.table("EventsDB").insert(rows).execute()
    if len(res.data or []) != len(rows):
        raise HTTPException(status_code=400, detail="Could not create all events")
    return res.data


@router.delete("/bulk")
def delete_events(payload: EventsBulkDelete, user: dict = Depends(get_current_user)):
    """Delete an imported event group using one owner-scoped database request."""
    if len(set(payload.ids)) != len(payload.ids):
        raise HTTPException(status_code=400, detail="Event IDs must be unique")

    supabase = get_supabase()
    res = (
        supabase.table("EventsDB")
        .delete()
        .in_("id", payload.ids)
        .eq("userId", user["uid"])
        .execute()
    )
    deleted = [row["id"] for row in (res.data or [])]
    return {"deleted": deleted}


@router.put("/{event_id}")
def update_event(
    event_id: str,
    payload: EventUpdate,
    user: dict = Depends(get_current_user),
):
    """Update an event only if it belongs to the authenticated user."""
    supabase = get_supabase()
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")

    res = (
        supabase.table("EventsDB")
        .update(updates)
        .eq("id", event_id)
        .eq("userId", user["uid"])
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Event not found")
    return res.data[0]


@router.delete("/{event_id}")
def delete_event(event_id: str, user: dict = Depends(get_current_user)):
    """Delete an event only if it belongs to the authenticated user."""
    supabase = get_supabase()
    res = (
        supabase.table("EventsDB")
        .delete()
        .eq("id", event_id)
        .eq("userId", user["uid"])
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Event not found")
    return {"deleted": event_id}
