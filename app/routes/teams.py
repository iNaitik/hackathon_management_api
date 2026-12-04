from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app import schemas,models,oauth2
from app.database import get_db
from datetime import date
from app import utils
from sqlalchemy.exc import IntegrityError

router = APIRouter(
    tags = ["Teams"]
)

@router.post(
    "/teams",
    response_model=schemas.TeamPrivateOut,
    status_code=status.HTTP_201_CREATED
)
async def create_team(team: schemas.TeamCreate,db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_participant)):

    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == team.hackathon_id).first()

    if not hackathon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hackathon does not exist"
        )

    # Prevent team creation after publication
    if hackathon.leaderboard_published:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Leaderboard has already been published"
        )

    # Prevent team creation after hackathon completion
    if date.today() > hackathon.end_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot create a team after the hackathon has ended"
        )

    team_info = db.query(models.Team).join(
        models.Team_Member
    ).filter(
        models.Team_Member.user_id == current_user.id,
        models.Team.hackathon_id == team.hackathon_id
    ).first()

    if team_info:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User is already in a team"
        )

    registration = db.query(
        models.Hackathon_registration
    ).filter(
        models.Hackathon_registration.user_id == current_user.id,
        models.Hackathon_registration.hackathon_id == team.hackathon_id
    ).first()

    if not registration:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must register for the hackathon first"
        )
    
    for _ in range(10):
        invite_code = utils.generate_invite_code()
        existing_code = db.query(models.Team).filter(
            models.Team.invite_code == invite_code
        ).first()

        if existing_code:
            continue

        new_team = models.Team(
            **team.model_dump(),
            created_by=current_user.id,
            invite_code=invite_code
        )

        try:
            db.add(new_team)
            db.flush()
            member = models.Team_Member(user_id=current_user.id, team_id=new_team.id)
            db.add(member)
            db.commit()

        except IntegrityError as exc:
            db.rollback()

            constraint_name = getattr(
                getattr(exc.orig, "diag", None),
                "constraint_name",None)

            if constraint_name in ("uq_teams_invite_code","teams_invite_code_key"):
                continue
            raise
        db.refresh(new_team)
        return new_team

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Unable to generate a unique invitation code. Please try again.")

@router.post("/teams/{id}/join")
async def jointeam(id: int,join_data: schemas.TeamJoin,db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_participant)):

    team = db.query(models.Team).filter(models.Team.id == id).first()

    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team does not exist"
        )

    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == team.hackathon_id
    ).first()

    if not hackathon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hackathon does not exist"
        )

    if hackathon.leaderboard_published:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Leaderboard has already been published"
        )

    if date.today() > hackathon.end_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot join a team after the hackathon has ended"
        )

    existing_team = db.query(models.Team).join(
        models.Team_Member
    ).filter(
        models.Team_Member.user_id == current_user.id,
        models.Team.hackathon_id == team.hackathon_id
    ).first()

    if existing_team:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User is already in a team"
        )

    registration = db.query(
        models.Hackathon_registration
    ).filter(
        models.Hackathon_registration.user_id == current_user.id,
        models.Hackathon_registration.hackathon_id == team.hackathon_id
    ).first()

    if not registration:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must register for the hackathon first"
        )

    if team.capacity >= hackathon.team_size:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Team is full"
        )

    # Validate invitation code
    if team.invite_code != join_data.invite_code:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid invitation code"
        )

    member = models.Team_Member(user_id=current_user.id,team_id=team.id)

    db.add(member)
    team.capacity += 1
    db.commit()
    db.refresh(team)

    return {
        "message": "Joined the team successfully",
        "team_id": team.id
    }

@router.get(
    "/hackathons/{id}/teams",
    response_model=list[schemas.TeamOut]
)
async def get_teams(
    id: int,
    db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_user)
):
    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == id
    ).first()

    if not hackathon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hackathon not found"
        )

    teams = db.query(models.Team).filter(
        models.Team.hackathon_id == id
    ).all()

    return teams

@router.get("/hackathons/{id}/my-team",response_model=schemas.TeamPrivateOut | None)
async def get_my_team(id: int,db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_participant)):

    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == id).first()

    if not hackathon:
        raise HTTPException(
            status_code=404,
            detail="Hackathon not found"
        )

    team = db.query(models.Team).join(
        models.Team_Member,
        models.Team.id == models.Team_Member.team_id
    ).filter(
        models.Team_Member.user_id == current_user.id,
        models.Team.hackathon_id == id
    ).first()

    if not team:
        return None

    if team.created_by != current_user.id:
        return schemas.TeamPrivateOut.model_validate(
            team
        ).model_copy(update={"invite_code": None})

    return team

@router.put("/submissions/{id}/evaluate",response_model=schemas.SubmissionOut)
async def evaluate_submission(
    id: int,evaluation: schemas.EvaluationCreate,db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_organizer)):
    
    submission = db.query(models.Submission).filter(
        models.Submission.id == id
    ).first()

    if not submission:
        raise HTTPException(
            status_code=404,
            detail="Submission not found"
        )

    team = db.query(models.Team).filter(
        models.Team.id == submission.team_id
    ).first()

    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == team.hackathon_id
    ).first()

    if hackathon.created_by != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You do not own this hackathon"
        )

    if hackathon.leaderboard_published:
        raise HTTPException(
            status_code=400,
            detail="Leaderboard has already been published"
        )

    submission.score = evaluation.score

    db.commit()
    db.refresh(submission)

    return submission