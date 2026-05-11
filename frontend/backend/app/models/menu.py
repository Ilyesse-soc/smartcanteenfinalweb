"""app/models/menu.py — SQLAlchemy ORM model for menus table"""

from datetime import date, datetime

from sqlalchemy.dialects.mysql import BIGINT as MysqlBigInt
from sqlalchemy import (
    BigInteger, Boolean, CheckConstraint, Date, DateTime,
    Float, ForeignKey, SmallInteger, String, UniqueConstraint, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Menu(Base):
    __tablename__ = "menus"
    __table_args__ = (
        UniqueConstraint("date", "secteur", name="uq_menus_date_secteur"),
        CheckConstraint("secteur BETWEEN 1 AND 3", name="chk_menus_secteur"),
    )

    id: Mapped[int] = mapped_column(MysqlBigInt(unsigned=True), primary_key=True, autoincrement=True)
    ulid: Mapped[str] = mapped_column(String(26), unique=True, nullable=False)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    # Use a generic integer type to stay compatible with SQLite in local dev.
    secteur: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    code_plat: Mapped[str] = mapped_column(String(20), nullable=False)
    nom_plat: Mapped[str] = mapped_column(String(255), nullable=False)
    entree: Mapped[str | None] = mapped_column(String(255), nullable=True)
    dessert: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_ferie: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    is_vacances: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")

    predicted_participation: Mapped[float | None] = mapped_column(Float, nullable=True)
    predicted_waste: Mapped[float | None] = mapped_column(Float, nullable=True)
    predicted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    predicted_error: Mapped[str | None] = mapped_column(String(255), nullable=True)
    planned_servings: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    recipe_id: Mapped[int | None] = mapped_column(
        MysqlBigInt(unsigned=True),
        ForeignKey("recipes.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
    )

    created_by: Mapped[int] = mapped_column(
        MysqlBigInt(unsigned=True),
        ForeignKey("users.id", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), onupdate=func.now()
    )

    recipe: Mapped["Recipe | None"] = relationship("Recipe", back_populates="menus")

    @property
    def recipe_ulid(self) -> str | None:
        return self.recipe.ulid if self.recipe is not None else None


from app.models.recipe import Recipe  # noqa: E402
