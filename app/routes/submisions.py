from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app import schemas,models,oauth2
from app.database import get_db
from datetime import date

router = APIRouter(
    tags = ["Submission"]
)

@router.post(
    "/teams/{teams_id}/submit",
    response_model=schemas.SubmissionOut,
    status_code=status.HTTP_201_CREATED
)
async def submit(teams_id: int,team_submision: schemas.Submission,
    db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_participant)):

    team = db.query(models.Team).filter(
        models.Team.id == teams_id).first()

    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found"
        )

    team_member = db.query(models.Team_Member).filter(
        models.Team_Member.user_id == current_user.id,
        models.Team_Member.team_id == teams_id
    ).first()

    if not team_member:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a member of this team"
        )

    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == team.hackathon_id).first()

    if not hackathon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hackathon not found"
        )

    if hackathon.leaderboard_published:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot submit projects after leaderboard publication"
        )

    if not hackathon.start_date <= date.today() <= hackathon.end_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Submission period is not active"
        )

    if team.capacity < hackathon.team_size:
        required_members = hackathon.team_size

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Team must have at least {required_members} member"
                f"{'s' if required_members != 1 else ''} to submit a project"
            )
        )

    existing_submission = db.query(models.Submission).filter(
        models.Submission.team_id == teams_id).first()

    if existing_submission:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Team has already submitted")

    new_submission = models.Submission(**team_submision.model_dump(),team_id=teams_id)

    db.add(new_submission)
    db.commit()
    db.refresh(new_submission)

    return new_submission

@router.get("/hackathons/{id}/submissions",response_model=list[schemas.SubmissionOut])
async def get_submission(id:int, db:Session = Depends(get_db),
                         current_user = Depends(oauth2.get_current_organizer)):
    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == id
    ).first()

    if not hackathon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail="Hackathon not found")

    if hackathon.created_by != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="You donot own this hackathon")

    submissions = db.query(models.Submission).join(
        models.Team,
        models.Submission.team_id == models.Team.id
    ).filter(models.Team.hackathon_id == id).all()

    return submissions
