from fastapi import APIRouter, Depends,HTTPException,status
from sqlalchemy.orm import Session
from app import schemas,models,oauth2
from app.database import get_db
from datetime import date

router = APIRouter(
    tags=["leaderboard"]
) 

@router.get(
    "/hackathons/{id}/leaderboard",
    response_model=list[schemas.LeaderboardOut]
)
async def get_leaderboard(
    id: int,
    db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_user)
):
    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == id
    ).first()

    if not hackathon:
        raise HTTPException(
            status_code=404,
            detail="Hackathon not found"
        )

    if not hackathon.leaderboard_published:
        if hackathon.created_by != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Leaderboard has not been published yet"
            )

    leaderboard = db.query(
        models.Team.id.label("team_id"),
        models.Team.name.label("team_name"),
        models.Submission.project_name,
        models.Submission.score
    ).join(
        models.Submission,
        models.Submission.team_id == models.Team.id
    ).filter(
        models.Team.hackathon_id == id,
        models.Submission.score.is_not(None)
    ).order_by(
        models.Submission.score.desc(),
        models.Team.id.asc()
    ).all()

    return leaderboard

@router.patch("/hackathons/{id}/leaderboard/publish")
async def publish_leaderboard(
    id: int,db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_organizer)):

    hackathon = db.query(models.Hackathon).filter(models.Hackathon.id == id).first()

    if not hackathon:
        raise HTTPException(
            status_code=404,
            detail="Hackathon not found"
        )

    if hackathon.created_by != current_user.id:
        raise HTTPException(status_code=403,detail="You do not own this hackathon")

    if hackathon.leaderboard_published:
        raise HTTPException(status_code=400,detail="Leaderboard is already published")

    if date.today() <= hackathon.end_date:
        raise HTTPException(status_code=400,detail="Hackathon has not ended yet")

    submissions = db.query(models.Submission).join(
        models.Team,
        models.Submission.team_id == models.Team.id
        ).filter(models.Team.hackathon_id == id)

    if not submissions.first():
        raise HTTPException(
            status_code=400,
            detail="No projects have been submitted"
        )

    unevaluated = submissions.filter(
        models.Submission.score.is_(None)
    ).first()

    if unevaluated:
        raise HTTPException(
            status_code=400,
            detail="All submissions must be evaluated before publishing"
        )

    hackathon.leaderboard_published = True

    db.commit()

    return {
        "message": "Leaderboard published successfully",
        "hackathon_id": id,
        "leaderboard_published": True
    }