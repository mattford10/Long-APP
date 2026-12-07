from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    display_name: str = Field(default="", max_length=120)


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    display_name: str


class TokenRead(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class WatchlistCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    symbols: list[str] = Field(default_factory=list, max_length=300)


class WatchlistUpdate(BaseModel):
    symbols: list[str] = Field(max_length=300)


class PortfolioSave(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    risk_profile: Literal["conservative", "moderate", "aggressive"]
    holdings: dict[str, float] = Field(min_length=1, max_length=300)


class AlertCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=16)
    type: Literal["price_above", "price_below", "score_above", "score_below"]
    threshold: float


class StockRead(BaseModel):
    symbol: str
    name: str
    sector: str
    industry: str
    market_cap: int | None
    current_price: float | None
    currency: str
    price_as_of: datetime | None
    estimated_fields: list[str] = Field(default_factory=list)


class PortfolioRequest(BaseModel):
    risk_profile: Literal["conservative", "moderate", "aggressive"] = "moderate"
    holdings: list[str] = Field(default_factory=list, max_length=30)
    initial_capital: float = Field(default=10_000, gt=0, le=100_000_000)


class BacktestRequest(BaseModel):
    start_date: date
    end_date: date
    risk_profile: Literal["conservative", "moderate", "aggressive"] = "moderate"
    holdings: list[str] = Field(default_factory=list, max_length=30)
    benchmark: Literal["SPY", "QQQ", "DIA"] = "SPY"
    initial_capital: float = Field(default=10_000, gt=0, le=100_000_000)
