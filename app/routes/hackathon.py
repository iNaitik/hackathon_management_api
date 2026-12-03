from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app import schemas,models,oauth2
from app.database import get_db
from datetime import date

router = APIRouter(
    tags=["Hackathon"]
)   

# Get all available hackathons
@router.get("/hackathons", response_model=list[schemas.HackathonOut])
async def get_hackathons(db: Session = Depends(get_db),
                        current_user = Depends(oauth2.get_current_user)):
    hack_details = db.query(models.Hackathon).all()
 
    return hack_details

# Get details of a specific hackathon
@router.get("/hackathons/{id}" ,response_model = schemas.HackathonOut)
async def get_one_hackathon(id:int, db:Session = Depends(get_db),
                            current_user = Depends(oauth2.get_current_user)):
    hack_detalis = db.query(models.Hackathon).filter(models.Hackathon.id == id).first()
    if not hack_detalis:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail = "Details of the Hackathon is not found")
    return hack_detalis

# Create a new hackathon (organizers only)
@router.post("/hackathons")
async def create_Hackathon(hack: schemas.HackathonCreate, db:Session = Depends(get_db),
                      current_user = Depends(oauth2.get_current_organizer)):
    new_hackathon = models.Hackathon(**hack.model_dump(), created_by = current_user.id)
    db.add(new_hackathon)
    db.commit()
    db.refresh(new_hackathon)
    return new_hackathon

# Register the current participant for a hackathon
@router.post("/hackathons/{id}/register", response_model = schemas.HackathonRegistration,status_code=status.HTTP_201_CREATED)
async def register_hackathon(id:int,db:Session = Depends(get_db),
                             current_user = Depends(oauth2.get_current_participant)):
    # A participant can register only when the requested hackathon exists.
    hackathon = db.query(models.Hackathon).filter(models.Hackathon.id == id).first()
    if not hackathon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hackathon not found")

    # Registration closes after the deadline date.
    if date.today() > hackathon.registration_deadline:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Registration deadline has passed"
        )

    # Prevent duplicate registrations for the same user and hackathon.
    exisiting_user = db.query(models.Hackathon_registration).filter(
        models.Hackathon_registration.user_id == current_user.id,
        models.Hackathon_registration.hackathon_id == id
    ).first()

    if exisiting_user:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,detail="User is already registered in the hackathon")

    new_registration = models.Hackathon_registration(user_id=current_user.id, hackathon_id=id)
    db.add(new_registration)
    db.commit()
    db.refresh(new_registration)
    return new_registration

# Check whether the current user is registered for a hackathon
@router.get("/hackathons/{id}/registration")
async def check_registration(
    id: int,
    db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_user)
):
    registration = db.query(models.Hackathon_registration).filter(
        models.Hackathon_registration.user_id == current_user.id,
        models.Hackathon_registration.hackathon_id == id
    ).first()

    return {"registered": registration is not None}

# Update a hackathon owned by the current organizer
@router.put("/hackathons/{id}", response_model=schemas.HackathonOut)
async def update_hackathon(
    id: int,
    hack: schemas.HackathonUpdate,
    db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_organizer)
):
    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == id
    ).first()

    if not hackathon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hackathon not found"
        )

    if hackathon.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own hackathons"
        )

    if hackathon.leaderboard_published:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot update a hackathon after leaderboard publication"
        )

    # Prevent team-size changes once teams exist
    if hack.team_size != hackathon.team_size:

        existing_team = db.query(models.Team).filter(
            models.Team.hackathon_id == id
        ).first()

        if existing_team:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot change team size after teams have been created"
            )

    # Prevent date changes after hackathon completion
    if date.today() > hackathon.end_date:

        if (
            hack.registration_deadline != hackathon.registration_deadline
            or hack.start_date != hackathon.start_date
            or hack.end_date != hackathon.end_date
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot change dates after the hackathon has ended"
            )

    for key, value in hack.model_dump().items():
        setattr(hackathon, key, value)

    db.commit()
    db.refresh(hackathon)

    return hackathon
# Delete a hackathon owned by the current organizer
@router.delete("/hackathons/{id}",status_code=status.HTTP_204_NO_CONTENT)
async def delete_hackathon(
    id: int,
    db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_organizer)
):
    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == id
    ).first()

    if not hackathon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hackathon not found"
        )

    if hackathon.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own hackathons"
        )

    # Cascading database foreign keys remove associated registrations and teams.
    db.delete(hackathon)
    db.commit()

# Get hackathons created by the current organizer
@router.get("/organizer/hackathons",response_model=list[schemas.HackathonOut])
async def get_my_hackathons(
    db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_organizer)
):
    hackathons = db.query(models.Hackathon).filter(
        models.Hackathon.created_by == current_user.id
    ).all()

    return hackathons

# Get participants for a hackathon owned by the current organizer
@router.get("/hackathons/{id}/participants", response_model=list[schemas.ParticipantOut])
async def get_hackathon_participants(id:int, db:Session = Depends(get_db),
                                     current_user = Depends(oauth2.get_current_organizer)):
    hackathon = db.query(models.Hackathon).filter(models.Hackathon.id == id).first()
    if not hackathon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hackathon not found"
        )

    if hackathon.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view participants of your own hackathons"
        )

    participants = db.query(models.User.id.label("user_id"),
                           models.User.name,
                           models.User.email,
                           models.Hackathon_registration.registered_at
                           ).join(
                               models.Hackathon_registration,
                               models.User.id == models.Hackathon_registration.user_id
                           ).filter(
                                models.Hackathon_registration.hackathon_id == id).all()
    return participants

# Get every hackathon for which the current participant is registered
@router.get("/participant/hackathons",
            response_model=list[schemas.HackathonOut])
async def get_registered_hackathons(db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_participant)):

    hackathons = db.query(models.Hackathon).join(
        models.Hackathon_registration,
        models.Hackathon.id == models.Hackathon_registration.hackathon_id).filter(
        models.Hackathon_registration.user_id == current_user.id).all()

    return hackathons

# Get the current participant's team for a specific hackathon
@router.get("/hackathons/{id}/my-team",
            response_model=schemas.TeamOut | None)
async def get_my_team(id: int,db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_participant)):

    # Return 404 before checking team membership when the hackathon is missing.
    hackathon = db.query(models.Hackathon).filter(
        models.Hackathon.id == id).first()

    if not hackathon:
        raise HTTPException(status_code=404,detail="Hackathon not found")

    team = db.query(models.Team).join(
        models.Team_Member,
        models.Team.id == models.Team_Member.team_id
        ).filter(
        models.Team_Member.user_id == current_user.id,
        models.Team.hackathon_id == id).first()

    return team

# Get the current participant's submission for a team
@router.get("/teams/{id}/submission",response_model=schemas.SubmissionOut | None)
async def get_team_submission(
    id: int,
    db: Session = Depends(get_db),
    current_user = Depends(oauth2.get_current_participant)
):
    team = db.query(models.Team).filter(
        models.Team.id == id
    ).first()

    if not team:
        raise HTTPException(
            status_code=404,
            detail="Team not found"
        )

    team_member = db.query(models.Team_Member).filter(
        models.Team_Member.user_id == current_user.id,
        models.Team_Member.team_id == id
    ).first()

    if not team_member:
        raise HTTPException(
            status_code=403,
            detail="You are not a member of this team"
        )

    submission = db.query(models.Submission).filter(
        models.Submission.team_id == id
    ).first()

    if submission:
        hackathon = db.query(models.Hackathon).filter(
            models.Hackathon.id == team.hackathon_id
        ).first()

        if not hackathon:
            raise HTTPException(
                status_code=404,
                detail="Hackathon not found"
            )

        if not hackathon.leaderboard_published:
            return schemas.SubmissionOut.model_validate(
                submission
            ).model_copy(update={"score": None}) #model_copy is used to create a new 
        #instance with updated fields, in this case setting score to None

    return submission