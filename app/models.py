from app.database import Base
from sqlalchemy import TIMESTAMP, CheckConstraint, Column, ForeignKey,Integer,String,text,Boolean
from sqlalchemy import Date

# User table
class User(Base):
    __tablename__ = "users"

    id = Column(Integer,primary_key=True,nullable=False)
    name = Column(String,nullable=False,    )
    email = Column(String,nullable=False,unique=True)
    password = Column(String,nullable=False)
    created_at = Column(TIMESTAMP(timezone=True),nullable=False,server_default=text('now()'))
    role = Column(String,nullable=False, server_default="participant")


# Hackathon table
class Hackathon(Base):
    __tablename__ = "hackathons"

    id = Column(Integer, primary_key=True, nullable=False)
    title = Column(String, nullable=False)
    description = Column(String, nullable=True)
    location = Column(String, nullable=False)
    team_size = Column(Integer, nullable=False)

    registration_deadline = Column(Date, nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=text('now()'))
    leaderboard_published = Column(Boolean,nullable=False,server_default=text("false"))

# Hackathon registration table
class Hackathon_registration(Base):
    __tablename__ = "hackathon_registrations"

    user_id = Column(Integer,ForeignKey("users.id",ondelete = "CASCADE"),primary_key=True)
    hackathon_id = Column(Integer, ForeignKey("hackathons.id",ondelete="CASCADE"),primary_key=True)
    registered_at = Column(TIMESTAMP(timezone=True),nullable=False,server_default=text('now()'))

# Team table
class Team(Base):
    __tablename__ = "teams"

    id = Column(Integer,primary_key=True, nullable=False)
    name = Column(String ,nullable=False)
    hackathon_id = Column(Integer,ForeignKey("hackathons.id",ondelete="CASCADE"),nullable=False)
    created_at = Column(TIMESTAMP(timezone=True),nullable=False,server_default=text('now()'))
    capacity = Column(Integer, nullable=False, default=1)
    created_by = Column(Integer,ForeignKey("users.id"),nullable=False)
    invite_code = Column(String(8),nullable=False,unique=True)
    
# Team member table
class Team_Member(Base):
    __tablename__ = "team_members"
    
    user_id = Column(Integer,ForeignKey("users.id",ondelete = "CASCADE"),primary_key=True)
    team_id = Column(Integer,ForeignKey("teams.id",ondelete = "CASCADE"),primary_key=True)
    joined_at = Column(TIMESTAMP(timezone=True),nullable=False,server_default=text('now()'))


# Submission table
class Submission(Base):
    __tablename__ = "submissions"

    id = Column(Integer,primary_key=True, nullable=False)
    team_id = Column(Integer,ForeignKey("teams.id",ondelete="CASCADE"),nullable=False,unique=True)
    project_name = Column(String,nullable=False)
    demo_link = Column(String, nullable=True)
    created_at = Column(TIMESTAMP(timezone=True),nullable=False,server_default=text('now()'))
    score = Column(Integer, nullable=True)
    __table_args__ = (
    CheckConstraint("score >= 1 AND score <= 10",name="submission_score_range"),)





