from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints
from typing_extensions import Annotated


Password = Annotated[str, StringConstraints(min_length=12, max_length=256)]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: Password
    display_name: str = Field(min_length=1, max_length=160)
    workspace_name: str = Field(min_length=1, max_length=160)
    initial_database: dict[str, Any] | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=32, max_length=128)


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str = Field(min_length=32, max_length=128)
    password: Password


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)


class WorkspaceInvitationCreate(BaseModel):
    email: EmailStr
    role: Literal["admin", "editor", "viewer"]


class WorkspaceInvitationAccept(BaseModel):
    token: str = Field(min_length=32, max_length=128)


class WorkspaceDatabaseWrite(BaseModel):
    expected_revision: int = Field(ge=0)
    data: dict[str, Any]

    model_config = ConfigDict(extra="forbid")
