from datetime import datetime, date
from typing import Literal
from pydantic import BaseModel, ConfigDict,EmailStr, Field, HttpUrl, field_validator,model_validator

# User table schemas
class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)
    role: Literal["participant", "organizer"] = "participant"

    @field_validator("name", mode="before")
    @classmethod
    def validate_name(cls, value):
        if isinstance(value, str):
            value =value.strip()
            if not value:
                raise ValueError("Name cannot be empty or whitespace")
        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str):
        if not value.strip():
            raise ValueError("Password cannot contain only spaces")

        if len(value.encode("utf-8")) > 72: #Bcrypt has a maximum password length of 72 bytes. If the password exceeds this length, it will be truncated, which can lead to security issues. Therefore, it's important to enforce this limit in the validation step.
            raise ValueError("Password cannot exceed 72 bytes")

        return value

class UserOut(BaseModel):
    id : int
    email : EmailStr
    name : str
    role: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

class ParticipantOut(BaseModel):
    user_id: int
    name: str
    email: EmailStr
    registered_at: datetime

    model_config = ConfigDict(from_attributes=True)

# Login schema
class UserLogin(BaseModel):
    email : EmailStr
    password : str

# JWT authentication schemas
class Token(BaseModel):
    access_token: str
    token_type: str
    role: Literal["participant", "organizer"]

class TokenData(BaseModel):
    user_id: int

# Hackathon table schemas
class HackathonOut(BaseModel):
    id: int
    title: str
    description: str
    location: str
    team_size: int
    start_date: date
    end_date: date
    registration_deadline: date
    created_by: int
    created_at: datetime
    leaderboard_published: bool
    model_config = ConfigDict(from_attributes=True) 

class HackathonCreate(BaseModel):
    title: str
    description: str
    location: str
    team_size: int = Field(ge=1)
    registration_deadline: date
    start_date: date
    end_date: date  
    @model_validator(mode="after")
    def validate_dates(self):
        if self.registration_deadline >= self.start_date:
            raise ValueError("Registration deadline must be before the start date")

        if self.end_date < self.start_date:
            raise ValueError("End date cannot be before start date")

        return self
    @field_validator("title", "location")
    @classmethod
    def validate_non_empty_fields(cls, value: str):
        value = value.strip()

        if not value:
            raise ValueError("This field cannot be empty")

        return value

class HackathonUpdate(HackathonCreate):
    pass

class HackathonRegistration(BaseModel):
    user_id: int
    hackathon_id: int
    registered_at: datetime

    model_config = ConfigDict(from_attributes=True)

# Team table schemas
class TeamCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    hackathon_id: int = Field(gt=0)

    @field_validator("name", mode="before")
    @classmethod
    def validate_team_name(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value  

class TeamOut(BaseModel):
    id: int
    name: str
    hackathon_id : int
    capacity: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

class TeamJoin(BaseModel):
    invite_code: str = Field(
        min_length=4,
        max_length=4,
        pattern=r"^[A-Z0-9]{4}$"
    )

    @field_validator("invite_code", mode="before")
    @classmethod
    def normalize_invite_code(cls, value):
        if isinstance(value, str):
            return value.strip().upper()
        return value


class TeamPrivateOut(TeamOut):
    created_by: int
    invite_code: str | None = None

# Submission table schemas
class Submission(BaseModel):
    project_name: str = Field(min_length=2, max_length=150)
    demo_link: str

    @field_validator("project_name", mode="before")
    @classmethod
    def validate_project_name(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("demo_link")
    @classmethod
    def validate_demo_link(cls, value: str):
        value = value.strip()

        try:
            HttpUrl(value)
        except ValueError:
            raise ValueError("Enter a valid HTTP or HTTPS URL")

        return value

class SubmissionOut(BaseModel):
    id:int
    project_name: str
    team_id: int
    demo_link : str | None
    created_at: datetime
    score: int | None = None
    model_config = ConfigDict(from_attributes=True)

# Leaderboard schema
class LeaderboardOut(BaseModel):
    team_id: int
    team_name: str
    project_name: str
    score: int

    model_config = ConfigDict(from_attributes=True)

#Evalutation Schema
class EvaluationCreate(BaseModel):
    score: int = Field(ge=1, le=10, strict=True)