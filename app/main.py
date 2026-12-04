from fastapi import FastAPI
from app.database import engine
from app import models
from app.routes import auth, hackathon, leaderboard,teams,submisions
from fastapi.middleware.cors import CORSMiddleware
import os

# This os.getenv("ROOT_PATH", "") is used to set the root path for the FastAPI application
# The ROOT_PATH environment variable is set to /api in the AWS Dockerfile, 
# which means that the FastAPI application will be served under the /api path in production.
app = FastAPI(root_path=os.getenv("ROOT_PATH", ""))

cors_origins = [
    "http://localhost:5500",
    "http://localhost:5000",
    "http://127.0.0.1:5500"
]
app.add_middleware(
  CORSMiddleware,
  allow_origins = cors_origins,
  allow_methods = ["*"],
  allow_headers = ["*"]
)

app.include_router(auth.router)
app.include_router(hackathon.router)
app.include_router(leaderboard.router)
app.include_router(teams.router)
app.include_router(submisions.router)
