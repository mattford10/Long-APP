from __future__ import annotations

import logging
import json
import math
import statistics
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from typing import Any

import jwt
import yfinance as yf
from fastapi import Depends, FastAPI, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from redis import Redis
from redis.exceptions import RedisError
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import get_settings
from .database import Base, SessionLocal, engine, get_db
from .models import Alert, Backtest, HistoricalPrice, Portfolio, Ranking, Stock, User, Watchlist, WatchlistItem
from .schemas import (
    AlertCreate,
    BacktestRequest,
    LoginRequest,
    PortfolioRequest,
    PortfolioSave,
    StockRead,
    TokenRead,
    UserCreate,
    UserRead,
    WatchlistCreate,
    WatchlistUpdate,
)
from .universe import SYMBOLS

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("northstar.api")
settings = get_settings()
password_hash = PasswordHash.recommended()
bearer = HTTPBearer(auto_error=False)
app = FastAPI(title="Northstar Market API", version="1.0.0", description="Stock research, ranking, portfolio and backtesting API.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Refresh-Key"],
)

BENCHMARKS = {"SPY", "QQQ", "DIA"}
PROFILE_SECTORS = {
    "conservative": {"Consumer Defensive", "Healthcare", "Utilities", "Financial Services"},
    "moderate": {"Technology", "Healthcare", "Financial Services", "Industrials"},
    "aggressive": {"Technology", "Communication Services", "Consumer Cyclical"},
}
PROFILE_CEILINGS = {"conservative": 0.14, "moderate": 0.20, "aggressive": 0.26}
YAHOO_CACHE_SECONDS = 900
_quote_cache: dict[str, tuple[float, dict[str, Any]]] = {}
redis_cache = (
    Redis.from_url(settings.redis_url, decode_responses=True, socket_connect_timeout=1, socket_timeout=1)
    if settings.redis_url else None
)


@app.on_event("startup")
def initialize_database() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        existing = set(db.scalars(select(Stock.symbol)).all())
        db.add_all(Stock(symbol=symbol) for symbol in SYMBOLS if symbol not in existing)
        db.commit()


def _finite(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _factor_scores(fundamentals: dict[str, Any], price_history: list[float]) -> tuple[dict[str, float], list[str]]:
    raw = {
        "revenue_growth": fundamentals.get("revenueGrowth"),
        "earnings_growth": fundamentals.get("earningsGrowth"),
        "profit_margins": fundamentals.get("profitMargins"),
        "free_cash_flow": fundamentals.get("freeCashflow"),
        "return_on_equity": fundamentals.get("returnOnEquity"),
        "debt_to_equity": fundamentals.get("debtToEquity"),
        "pe_ratio": fundamentals.get("trailingPE"),
        "price_to_sales": fundamentals.get("priceToSalesTrailing12Months"),
        "ev_to_ebitda": fundamentals.get("enterpriseToEbitda"),
        "analyst_rating": fundamentals.get("recommendationMean"),
        "beta": fundamentals.get("beta"),
    }
    estimates: list[str] = []
    scores: dict[str, float] = {}

    def bounded(name: str, low: float, high: float, invert: bool = False) -> float:
        value = _finite(raw.get(name))
        if value is None:
            estimates.append(name)
            return 50.0
        normalized = max(0.0, min(100.0, (value - low) / (high - low) * 100))
        return 100 - normalized if invert else normalized

    scores["revenue_growth"] = bounded("revenue_growth", -0.2, 0.4)
    scores["earnings_growth"] = bounded("earnings_growth", -0.3, 0.6)
    scores["profit_margins"] = bounded("profit_margins", -0.1, 0.3)
    fcf = _finite(raw["free_cash_flow"])
    if fcf is None:
        estimates.append("free_cash_flow")
        scores["free_cash_flow"] = 50.0
    else:
        scores["free_cash_flow"] = 70.0 if fcf > 0 else 25.0
    scores["return_on_equity"] = bounded("return_on_equity", -0.2, 0.4)
    scores["debt_to_equity"] = bounded("debt_to_equity", 0, 250, invert=True)
    pe_score = bounded("pe_ratio", 8, 60, invert=True)
    ps_score = bounded("price_to_sales", 1, 25, invert=True)
    ev_score = bounded("ev_to_ebitda", 5, 40, invert=True)
    scores["valuation"] = (pe_score + ps_score + ev_score) / 3
    if all(raw.get(key) is None for key in ("pe_ratio", "price_to_sales", "ev_to_ebitda")):
        estimates.append("valuation")
    analyst = _finite(raw["analyst_rating"])
    scores["analyst_rating"] = bounded("analyst_rating", 1, 5, invert=True) if analyst is not None else 50.0
    if analyst is None:
        estimates.append("analyst_rating")
    beta = _finite(raw["beta"])
    scores["volatility"] = 50.0 if beta is None else max(0.0, min(100.0, 100 - abs(beta - 1) * 45))
    if beta is None:
        estimates.append("volatility")
    daily_returns = [
        price_history[index] / price_history[index - 1] - 1
        for index in range(max(1, len(price_history) - 252), len(price_history))
        if price_history[index - 1] > 0
    ]
    if len(daily_returns) >= 20:
        daily_volatility = statistics.stdev(daily_returns)
        if daily_volatility > 0:
            sharpe = (statistics.mean(daily_returns) - 0.045 / 252) / daily_volatility * math.sqrt(252)
            scores["risk_adjusted_returns"] = max(0.0, min(100.0, 50 + sharpe * 20))
        else:
            scores["risk_adjusted_returns"] = 100.0 if statistics.mean(daily_returns) > 0.045 / 252 else 0.0
    else:
        scores["risk_adjusted_returns"] = 50.0
        estimates.append("risk_adjusted_returns")
    if len(price_history) >= 22 and price_history[-22] != 0:
        month_change = price_history[-1] / price_history[-22] - 1
        scores["momentum"] = max(0.0, min(100.0, 50 + month_change * 250))
    else:
        scores["momentum"] = 50.0
        estimates.append("momentum")
    technical_signals = []
    current_price = price_history[-1] if price_history else 0
    for window in (20, 50, 200):
        if len(price_history) >= window and statistics.mean(price_history[-window:]) != 0:
            relative_to_average = current_price / statistics.mean(price_history[-window:]) - 1
            technical_signals.append(max(0.0, min(100.0, 50 + relative_to_average * 200)))
    if len(price_history) >= 15:
        daily_changes = [
            price_history[index] / price_history[index - 1] - 1
            for index in range(len(price_history) - 14, len(price_history))
            if price_history[index - 1] > 0
        ]
        gains = [change for change in daily_changes if change > 0]
        losses = [-change for change in daily_changes if change < 0]
        average_gain = statistics.mean(gains) if gains else 0.0
        average_loss = statistics.mean(losses) if losses else 0.0
        rsi = (100.0 if average_gain > 0 else 50.0) if average_loss == 0 else 100 - 100 / (1 + average_gain / average_loss)
        technical_signals.append(max(0.0, min(100.0, 50 + (rsi - 50) * 1.5)))
    if technical_signals:
        scores["technical"] = statistics.mean(technical_signals)
    else:
        scores["technical"] = 50.0
        estimates.append("technical_analysis")
    weights = {
        "revenue_growth": 0.09, "earnings_growth": 0.09, "profit_margins": 0.09,
        "free_cash_flow": 0.08, "return_on_equity": 0.08, "debt_to_equity": 0.08,
        "valuation": 0.11, "momentum": 0.08, "technical": 0.1, "analyst_rating": 0.07,
        "volatility": 0.06, "risk_adjusted_returns": 0.07,
    }
    scores["overall"] = round(sum(scores[name] * weight for name, weight in weights.items()), 1)
    return scores, sorted(set(estimates))


def _read_yahoo(symbol: str, period: str = "1y") -> dict[str, Any]:
    cached = _quote_cache.get(symbol)
    now = datetime.now(timezone.utc).timestamp()
    if cached and now - cached[0] < YAHOO_CACHE_SECONDS:
        return cached[1]
    if redis_cache is not None:
        try:
            serialized = redis_cache.get(f"quote:{period}:{symbol}")
        except RedisError:
            logger.exception("Redis quote-cache read failed for %s", symbol)
            serialized = None
        if serialized:
            try:
                quote = json.loads(serialized)
                quote["price_as_of"] = datetime.fromisoformat(quote["price_as_of"])
                quote["prices"] = [
                    {**row, "date": date.fromisoformat(row["date"])}
                    for row in quote["prices"]
                ]
                _quote_cache[symbol] = (now, quote)
                return quote
            except (KeyError, TypeError, ValueError, json.JSONDecodeError):
                logger.warning("Ignoring invalid cached market-data response for %s", symbol)
    ticker = yf.Ticker(symbol)
    info = ticker.get_info()
    history = ticker.history(period=period, auto_adjust=True, actions=False)
    if history.empty:
        raise ValueError(f"Yahoo Finance returned no price history for {symbol}")
    close_values = [_finite(value) for value in history["Close"].tolist()]
    closes = [value for value in close_values if value is not None]
    latest = history.iloc[-1]
    price_as_of = history.index[-1].to_pydatetime()
    price_as_of = price_as_of.replace(tzinfo=timezone.utc) if price_as_of.tzinfo is None else price_as_of.astimezone(timezone.utc)
    quote = {
        "symbol": symbol,
        "name": info.get("longName") or info.get("shortName") or symbol,
        "sector": info.get("sector") or "Unclassified",
        "industry": info.get("industry") or "Unclassified",
        "market_cap": info.get("marketCap"),
        "current_price": _finite(latest.get("Close")),
        "currency": info.get("currency") or "USD",
        "price_as_of": price_as_of,
        "fundamentals": {
            key: _finite(info.get(key)) if key != "freeCashflow" else info.get(key)
            for key in (
                "revenueGrowth", "earningsGrowth", "profitMargins", "freeCashflow",
                "returnOnEquity", "debtToEquity", "trailingPE",
                "priceToSalesTrailing12Months", "enterpriseToEbitda",
                "recommendationMean", "beta",
            )
        },
        "closes": closes,
        "prices": [
            {
                "date": index.date(),
                "open": _finite(row.get("Open")),
                "high": _finite(row.get("High")),
                "low": _finite(row.get("Low")),
                "close": _finite(row.get("Close")),
                "volume": int(row.get("Volume") or 0),
            }
            for index, row in history.iterrows()
            if _finite(row.get("Close")) is not None
        ],
    }
    _quote_cache[symbol] = (now, quote)
    if redis_cache is not None:
        try:
            redis_cache.setex(
                f"quote:{period}:{symbol}",
                YAHOO_CACHE_SECONDS,
                json.dumps(quote, default=lambda value: value.isoformat() if hasattr(value, "isoformat") else str(value)),
            )
        except RedisError:
            logger.exception("Redis quote-cache write failed for %s", symbol)
    return quote


def _persist_quote(db: Session, quote: dict[str, Any]) -> Stock:
    stock = db.get(Stock, quote["symbol"])
    if stock is None:
        stock = Stock(symbol=quote["symbol"])
        db.add(stock)
    stock.company_name = quote["name"]
    stock.sector = quote["sector"]
    stock.industry = quote["industry"]
    stock.market_cap = quote["market_cap"]
    stock.current_price = quote["current_price"]
    stock.currency = quote["currency"]
    stock.price_as_of = quote["price_as_of"]
    stock.profile_updated_at = datetime.now(timezone.utc)
    db.flush()
    existing_dates = set(
        db.scalars(
            select(HistoricalPrice.price_date).where(
                HistoricalPrice.symbol == stock.symbol,
                HistoricalPrice.price_date >= date.today() - timedelta(days=370),
            )
        ).all()
    )
    for row in quote["prices"]:
        if row["date"] not in existing_dates and row["close"] is not None:
            db.add(
                HistoricalPrice(
                    symbol=stock.symbol, price_date=row["date"], open=row["open"],
                    high=row["high"], low=row["low"], close=row["close"],
                    adjusted_close=row["close"], volume=row["volume"],
                )
            )
    stock.fundamentals = quote["fundamentals"]
    scores, estimated = _factor_scores(quote["fundamentals"], quote["closes"])
    db.add(Ranking(symbol=stock.symbol, score=scores["overall"], rating=_rating(scores["overall"]),
                   factor_scores=scores, estimated_factors=estimated))
    db.commit()
    return stock


def _rating(score: float) -> str:
    return "Buy" if score >= 70 else "Hold" if score >= 45 else "Sell"


def _stock_response(stock: Stock) -> dict[str, Any]:
    missing = []
    if stock.sector is None:
        missing.extend(["sector", "industry"])
    if stock.market_cap is None:
        missing.append("market_cap")
    if stock.current_price is None:
        missing.append("current_price")
    return {
        "symbol": stock.symbol,
        "name": stock.company_name or stock.symbol,
        "sector": stock.sector or "Unclassified",
        "industry": stock.industry or "Unclassified",
        "market_cap": stock.market_cap,
        "current_price": float(stock.current_price) if stock.current_price is not None else None,
        "currency": stock.currency,
        "price_as_of": stock.price_as_of,
        "estimated_fields": missing,
    }


def _financial_rows(frame: Any, limit: int = 4) -> list[dict[str, Any]]:
    if frame is None or frame.empty:
        return []
    rows = []
    for period in frame.columns[:limit]:
        period_label = period.date().isoformat() if hasattr(period, "date") else str(period)
        rows.append(
            {
                "period": period_label,
                "metrics": {str(name): _finite(value) for name, value in frame[period].items()},
            }
        )
    return rows


def _dated_table_rows(frame: Any, limit: int = 12) -> list[dict[str, Any]]:
    if frame is None or frame.empty:
        return []
    rows = []
    for period, values in frame.head(limit).iterrows():
        period_label = period.date().isoformat() if hasattr(period, "date") else str(period)
        rows.append(
            {
                "period": period_label,
                "metrics": {str(name): _finite(value) for name, value in values.items()},
            }
        )
    return rows


def _stock_reports(symbol: str) -> dict[str, Any]:
    ticker = yf.Ticker(symbol)
    reports: dict[str, Any] = {}
    failures: list[str] = []
    statements = {
        "income_statement": ticker.get_income_stmt,
        "balance_sheet": ticker.get_balance_sheet,
        "cash_flow": ticker.get_cashflow,
    }
    for name, loader in statements.items():
        try:
            reports[name] = _financial_rows(loader())
        except Exception:
            logger.exception("Yahoo Finance %s request failed for %s", name, symbol)
            reports[name] = []
            failures.append(name)
    try:
        earnings = ticker.get_earnings_dates(limit=12)
        reports["earnings_history"] = _dated_table_rows(earnings) if earnings is not None and not earnings.empty else []
    except Exception:
        logger.exception("Yahoo Finance earnings-history request failed for %s", symbol)
        reports["earnings_history"] = []
        failures.append("earnings_history")
    try:
        dividends = ticker.dividends.tail(40)
        reports["dividend_history"] = [
            {"date": period.date().isoformat(), "dividend": _finite(amount)}
            for period, amount in dividends.items()
        ]
    except Exception:
        logger.exception("Yahoo Finance dividend-history request failed for %s", symbol)
        reports["dividend_history"] = []
        failures.append("dividend_history")
    try:
        analyst_ratings = ticker.get_recommendations()
        reports["analyst_ratings"] = _dated_table_rows(analyst_ratings) if analyst_ratings is not None and not analyst_ratings.empty else []
    except Exception:
        logger.exception("Yahoo Finance analyst-ratings request failed for %s", symbol)
        reports["analyst_ratings"] = []
        failures.append("analyst_ratings")
    reports["unavailable_reports"] = failures
    return reports


def _current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="A bearer token is required.")
    try:
        payload = jwt.decode(credentials.credentials, settings.jwt_secret, algorithms=["HS256"])
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired access token.") from exc
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account is unavailable.")
    return user


def _optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User | None:
    return _current_user(credentials, db) if credentials else None


def _token_for(user: User) -> TokenRead:
    expires = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expiry_minutes)
    token = jwt.encode({"sub": str(user.id), "exp": expires}, settings.jwt_secret, algorithm="HS256")
    return TokenRead(access_token=token)


@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "northstar-market-api"}


@app.get("/api/v1/stocks", response_model=list[StockRead])
def list_stocks(
    search: str | None = Query(default=None, max_length=80),
    sector: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=300, ge=1, le=300),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    query = select(Stock)
    if search:
        term = f"%{search.strip()}%"
        query = query.where((Stock.symbol.ilike(term)) | (Stock.company_name.ilike(term)))
    if sector:
        query = query.where(Stock.sector == sector)
    records = db.scalars(query.order_by(Stock.symbol).offset(offset).limit(limit)).all()
    return [_stock_response(stock) for stock in records]


@app.get("/api/v1/stocks/{symbol}")
def get_stock_detail(symbol: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    symbol = symbol.upper()
    if symbol not in SYMBOLS:
        raise HTTPException(status_code=404, detail="Symbol is not in the supported US large-cap universe.")
    try:
        quote = _read_yahoo(symbol)
    except Exception as exc:
        logger.exception("Yahoo Finance detail request failed for %s", symbol)
        raise HTTPException(status_code=502, detail=f"Market-data provider could not return {symbol}. Try again later.") from exc
    stock = _persist_quote(db, quote)
    scores, estimated = _factor_scores(quote["fundamentals"], quote["closes"])
    ranked_factors = sorted(
        ((key, value) for key, value in scores.items() if key != "overall"),
        key=lambda item: item[1],
        reverse=True,
    )
    return {
        **_stock_response(stock),
        "ranking": {
            "score": scores["overall"],
            "rating": _rating(scores["overall"]),
            "factors": scores,
            "estimated_factors": estimated,
            "strengths": [factor for factor, _ in ranked_factors[:3]],
            "weaknesses": [factor for factor, _ in ranked_factors[-3:]],
        },
        "fundamentals": quote["fundamentals"],
        "prices": quote["prices"],
        "reports": _stock_reports(symbol),
        "data_source": "Yahoo Finance via yfinance",
    }


@app.get("/api/v1/rankings")
def list_rankings(
    limit: int = Query(default=25, ge=1, le=300),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    latest_ids = select(Ranking.symbol, func.max(Ranking.id).label("ranking_id")).group_by(Ranking.symbol).subquery()
    rows = db.execute(
        select(Ranking, Stock).join(latest_ids, Ranking.id == latest_ids.c.ranking_id)
        .join(Stock, Stock.symbol == Ranking.symbol)
        .order_by(Ranking.score.desc()).limit(limit)
    ).all()
    return {
        "universe_size": len(SYMBOLS),
        "ranked_count": len(rows),
        "rankings": [
            {
                "rank": index + 1,
                "symbol": stock.symbol,
                "name": stock.company_name or stock.symbol,
                "sector": stock.sector or "Unclassified",
                "score": float(ranking.score),
                "rating": ranking.rating,
                "factors": ranking.factor_scores,
                "estimated_factors": ranking.estimated_factors,
                "calculated_at": ranking.calculated_at,
                "current_price": float(stock.current_price) if stock.current_price is not None else None,
                "market_cap": stock.market_cap,
                "price_as_of": stock.price_as_of,
                "daily_change": _daily_change(db, stock.symbol),
                "strengths": [
                    factor for factor, _ in sorted(
                        ((key, value) for key, value in ranking.factor_scores.items() if key != "overall"),
                        key=lambda item: item[1],
                        reverse=True,
                    )[:3]
                ],
                "weaknesses": [
                    factor for factor, _ in sorted(
                        ((key, value) for key, value in ranking.factor_scores.items() if key != "overall"),
                        key=lambda item: item[1],
                    )[:3]
                ],
            }
            for index, (ranking, stock) in enumerate(rows)
        ],
    }


def _daily_change(db: Session, symbol: str) -> float | None:
    closes = db.scalars(
        select(HistoricalPrice.close)
        .where(HistoricalPrice.symbol == symbol)
        .order_by(HistoricalPrice.price_date.desc())
        .limit(2)
    ).all()
    if len(closes) < 2 or not closes[1]:
        return None
    return round((float(closes[0]) / float(closes[1]) - 1) * 100, 2)


@app.post("/api/v1/admin/refresh")
def refresh_universe(x_refresh_key: str | None = Header(default=None), db: Session = Depends(get_db)) -> dict[str, Any]:
    if not settings.yahoo_refresh_key or x_refresh_key != settings.yahoo_refresh_key:
        raise HTTPException(status_code=403, detail="A valid YAHOO_REFRESH_KEY is required.")
    succeeded: list[str] = []
    failed: list[dict[str, str]] = []
    with ThreadPoolExecutor(max_workers=5) as pool:
        results = pool.map(_refresh_one, SYMBOLS)
    for symbol, quote, error in results:
        if error:
            logger.warning("Scheduled refresh failed for %s: %s", symbol, error)
            failed.append({"symbol": symbol, "error": "Provider request failed"})
            continue
        try:
            _persist_quote(db, quote)
            succeeded.append(symbol)
        except Exception:
            db.rollback()
            logger.exception("Could not save refreshed quote for %s", symbol)
            failed.append({"symbol": symbol, "error": "Database write failed"})
    return {"requested": len(SYMBOLS), "updated": len(succeeded), "failed": failed}


def _refresh_one(symbol: str) -> tuple[str, dict[str, Any] | None, str | None]:
    try:
        return symbol, _read_yahoo(symbol), None
    except Exception as exc:
        return symbol, None, str(exc)


@app.post("/api/v1/portfolios/generate")
def generate_portfolio(request: PortfolioRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    profile = request.risk_profile
    requested = [symbol.upper() for symbol in request.holdings]
    if requested:
        if any(symbol not in SYMBOLS for symbol in requested):
            raise HTTPException(status_code=422, detail="All holdings must be supported US large-cap symbols.")
        candidates = db.scalars(select(Stock).where(Stock.symbol.in_(requested))).all()
    else:
        candidates = db.scalars(select(Stock).where(Stock.company_name.is_not(None))).all()
    latest = {}
    for stock in candidates:
        ranking = db.scalar(
            select(Ranking).where(Ranking.symbol == stock.symbol).order_by(Ranking.calculated_at.desc(), Ranking.id.desc()).limit(1)
        )
        if ranking:
            latest[stock.symbol] = (stock, ranking)
    if not latest:
        raise HTTPException(status_code=503, detail="No refreshed rankings are available yet. Run the Yahoo Finance refresh first.")
    allowed_sectors = PROFILE_SECTORS[profile]
    ceiling = PROFILE_CEILINGS[profile]
    ranked = sorted(
        latest.values(),
        key=lambda pair: (pair[0].sector in allowed_sectors, float(pair[1].score)),
        reverse=True,
    )
    count = min({"conservative": 12, "moderate": 10, "aggressive": 8}[profile], len(ranked))
    minimum_count = math.ceil(1 / ceiling)
    if len(ranked) < minimum_count:
        raise HTTPException(
            status_code=503,
            detail=f"At least {minimum_count} refreshed stocks are required for the {profile} diversification limit.",
        )
    selected = ranked[:count]
    raw_weights = [max(1.0, float(ranking.score)) for _, ranking in selected]
    total = sum(raw_weights)
    weights = [min(ceiling, weight / total) for weight in raw_weights]
    residual = 1 - sum(weights)
    while residual > 0.0001:
        eligible = [index for index, weight in enumerate(weights) if weight < ceiling]
        if not eligible:
            break
        increment = residual / len(eligible)
        for index in eligible:
            addition = min(increment, ceiling - weights[index])
            weights[index] += addition
            residual -= addition
    holdings = [
        {
            "symbol": stock.symbol,
            "name": stock.company_name or stock.symbol,
            "sector": stock.sector or "Unclassified",
            "weight": round(weight * 100, 2),
            "score": float(ranking.score),
            "rating": ranking.rating,
            "value": round(request.initial_capital * weight, 2),
        }
        for (stock, ranking), weight in zip(selected, weights)
    ]
    sector_weights: dict[str, float] = {}
    for item in holdings:
        sector_weights[item["sector"]] = sector_weights.get(item["sector"], 0) + item["weight"]
    estimated_factors = sorted({factor for _, ranking in selected for factor in ranking.estimated_factors})
    historical_returns = []
    weighted_betas: list[tuple[float, float]] = []
    weighted_volatilities: list[tuple[float, float]] = []
    estimated_fields = []
    for index, (stock, _) in enumerate(selected):
        prices = db.scalars(
            select(HistoricalPrice.close).where(HistoricalPrice.symbol == stock.symbol)
            .order_by(HistoricalPrice.price_date.desc()).limit(253)
        ).all()
        if len(prices) >= 2 and float(prices[-1]) != 0:
            historical_returns.append((stock.symbol, float(prices[0]) / float(prices[-1]) - 1))
        fundamentals = stock.fundamentals or {}
        beta = _finite(fundamentals.get("beta"))
        if beta is not None:
            weighted_betas.append((max(0.0, min(100.0, beta * 45)) * weights[index], weights[index]))
        elif beta is None:
            estimated_fields.append(f"{stock.symbol}.beta")
        if len(prices) >= 22:
            chronological_prices = [float(price) for price in reversed(prices)]
            daily_returns = [
                chronological_prices[position] / chronological_prices[position - 1] - 1
                for position in range(1, len(chronological_prices))
                if chronological_prices[position - 1] > 0
            ]
            annualized_volatility = statistics.stdev(daily_returns) * math.sqrt(252) if len(daily_returns) > 1 else None
            if annualized_volatility is not None:
                volatility_score = max(0.0, min(100.0, annualized_volatility * 180))
                weighted_volatilities.append((volatility_score * weights[index], weights[index]))
        else:
            estimated_fields.append(f"{stock.symbol}.historical_volatility")
    trailing_proxy = None
    if historical_returns:
        return_by_symbol = dict(historical_returns)
        trailing_proxy = round(sum(
            weights[index] * return_by_symbol.get(stock.symbol, 0) for index, (stock, _) in enumerate(selected)
        ) / max(sum(weights[index] for index, (stock, _) in enumerate(selected) if stock.symbol in return_by_symbol), 0.0001), 4)
    risk_components = []
    if weighted_betas:
        risk_components.append(sum(value for value, _ in weighted_betas) / sum(weight for _, weight in weighted_betas))
    if weighted_volatilities:
        risk_components.append(sum(value for value, _ in weighted_volatilities) / sum(weight for _, weight in weighted_volatilities))
    risk_score = round(sum(risk_components) / len(risk_components)) if risk_components else None
    if risk_score is None:
        estimated_fields.append("portfolio_risk_score")
    return {
        "risk_profile": profile,
        "holdings": holdings,
        "sector_allocation": [{"sector": sector, "weight": round(weight, 2)} for sector, weight in sorted(sector_weights.items())],
        "risk_score": risk_score,
        "estimated_fields": sorted(set(estimated_fields)),
        "expected_return": None,
        "historical_return_proxy": trailing_proxy,
        "return_note": "Trailing one-year price return is historical and is not an expected-return forecast." if trailing_proxy is not None else "Insufficient historical prices to calculate a return proxy.",
        "estimated_factors": estimated_factors,
        "data_as_of": datetime.now(timezone.utc).isoformat(),
    }


def _historical_metrics(prices: list[float], dates: list[Any], risk_free_rate: float = 0.045) -> dict[str, Any]:
    if len(prices) < 2:
        raise HTTPException(status_code=422, detail="Not enough price history to calculate performance.")
    returns = [prices[index] / prices[index - 1] - 1 for index in range(1, len(prices)) if prices[index - 1] != 0]
    total_return = prices[-1] / prices[0] - 1
    elapsed_days = max((dates[-1] - dates[0]).days, 1)
    elapsed_years = max(elapsed_days / 365.25, 1 / 365.25)
    cagr = (prices[-1] / prices[0]) ** (1 / elapsed_years) - 1
    peak = prices[0]
    max_drawdown = 0.0
    for price in prices:
        peak = max(peak, price)
        max_drawdown = min(max_drawdown, price / peak - 1)
    volatility = statistics.stdev(returns) * math.sqrt(252) if len(returns) > 1 else 0
    sharpe = ((statistics.mean(returns) * 252) - risk_free_rate) / volatility if volatility > 0 else 0
    return {
        "total_return": round(total_return, 6),
        "cagr": round(cagr, 6),
        "maximum_drawdown": round(max_drawdown, 6),
        "annualized_volatility": round(volatility, 6),
        "sharpe_ratio": round(sharpe, 4),
        "annual_returns": _annual_returns(prices, dates),
    }


def _annual_returns(prices: list[float], dates: list[Any]) -> list[dict[str, Any]]:
    yearly: dict[int, tuple[float, float]] = {}
    for current_date, price in zip(dates, prices):
        year = current_date.year
        if year not in yearly:
            yearly[year] = (price, price)
        else:
            yearly[year] = (yearly[year][0], price)
    return [
        {"year": year, "return": round(last / (yearly[year - 1][1] if year - 1 in yearly else first) - 1, 6)}
        for year, (first, last) in yearly.items()
        if (yearly[year - 1][1] if year - 1 in yearly else first) != 0
    ]


@app.post("/api/v1/backtests/run")
def run_backtest(
    request: BacktestRequest,
    user: User | None = Depends(_optional_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if request.end_date <= request.start_date or (request.end_date - request.start_date).days < 30:
        raise HTTPException(status_code=422, detail="Choose a date range of at least 31 days.")
    if request.end_date > date.today():
        raise HTTPException(status_code=422, detail="The end date cannot be in the future.")
    symbols = [symbol.upper() for symbol in request.holdings] if request.holdings else []
    if symbols and any(symbol not in SYMBOLS for symbol in symbols):
        raise HTTPException(status_code=422, detail="All holdings must be supported US large-cap symbols.")
    if not symbols:
        portfolio = generate_portfolio(
            PortfolioRequest(risk_profile=request.risk_profile), db
        )
        symbols = [holding["symbol"] for holding in portfolio["holdings"]]
    symbols = list(dict.fromkeys(symbols))
    tickers = symbols + [request.benchmark]
    try:
        frame = yf.download(
            tickers=tickers,
            start=request.start_date.isoformat(),
            end=(request.end_date + timedelta(days=1)).isoformat(),
            auto_adjust=True,
            progress=False,
            group_by="ticker",
            threads=True,
        )
    except Exception as exc:
        logger.exception("Yahoo Finance backtest download failed")
        raise HTTPException(status_code=502, detail="Market-data provider could not load backtest history.") from exc
    if frame.empty:
        raise HTTPException(status_code=502, detail="Market-data provider returned no history for this date range.")
    series = {}
    for symbol in tickers:
        try:
            values = frame[(symbol, "Close")].dropna() if getattr(frame.columns, "nlevels", 1) > 1 else frame["Close"].dropna()
            series[symbol] = values
        except (KeyError, TypeError):
            continue
    if any(symbol not in series or series[symbol].empty for symbol in tickers):
        raise HTTPException(status_code=502, detail="Price history is unavailable for one or more requested tickers.")
    common = series[request.benchmark].index
    for symbol in symbols:
        common = common.intersection(series[symbol].index)
    if len(common) < 2:
        raise HTTPException(status_code=422, detail="The selected tickers do not have enough overlapping price history.")
    asset_returns = [series[symbol].reindex(common).pct_change().fillna(0) for symbol in symbols]
    portfolio_daily = sum(asset_returns) / len(asset_returns)
    portfolio_prices = (1 + portfolio_daily).cumprod()
    benchmark_prices = series[request.benchmark].reindex(common)
    portfolio_values = [request.initial_capital * float(value) for value in portfolio_prices.tolist()]
    benchmark_values = [request.initial_capital * float(value) / float(benchmark_prices.iloc[0]) for value in benchmark_prices.tolist()]
    metrics = _historical_metrics(portfolio_values, list(common))
    benchmark_metrics = _historical_metrics(benchmark_values, list(common))
    curve = [
        {
            "date": index.date().isoformat(),
            "portfolio": round(portfolio_values[position], 2),
            "benchmark": round(benchmark_values[position], 2),
        }
        for position, index in enumerate(common)
    ]
    result = {
        "holdings": symbols,
        "benchmark": request.benchmark,
        "start_date": common[0].date().isoformat(),
        "end_date": common[-1].date().isoformat(),
        "metrics": metrics,
        "benchmark_metrics": benchmark_metrics,
        "equity_curve": curve,
        "methodology": "Daily close-to-close, equal-weight buy-and-hold; excludes fees, taxes, slippage, dividends not reflected in adjusted prices, and rebalancing.",
        "risk_free_rate_assumption": 0.045,
        "data_source": "Yahoo Finance via yfinance",
    }
    if user:
        record = Backtest(
            user_id=user.id,
            start_date=common[0].date(),
            end_date=common[-1].date(),
            benchmark=request.benchmark,
            metrics={"portfolio": metrics, "benchmark": benchmark_metrics},
            equity_curve=curve,
        )
        db.add(record)
        db.commit()
        result["backtest_id"] = record.id
    return result


@app.get("/api/v1/backtests")
def list_backtests(user: User = Depends(_current_user), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    records = db.scalars(
        select(Backtest).where(Backtest.user_id == user.id).order_by(Backtest.created_at.desc()).limit(100)
    ).all()
    return [
        {
            "id": item.id,
            "start_date": item.start_date,
            "end_date": item.end_date,
            "benchmark": item.benchmark,
            "metrics": item.metrics,
            "equity_curve": item.equity_curve,
            "created_at": item.created_at,
        }
        for item in records
    ]


@app.post("/api/v1/auth/register", response_model=UserRead, status_code=201)
def register(payload: UserCreate, db: Session = Depends(get_db)) -> User:
    user = User(email=payload.email.lower(), password_hash=password_hash.hash(payload.password), display_name=payload.display_name)
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with that email already exists.") from exc
    db.refresh(user)
    db.add(Watchlist(user_id=user.id, name="My Watchlist"))
    db.commit()
    return user


@app.post("/api/v1/auth/token", response_model=TokenRead)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenRead:
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not password_hash.verify(payload.password, user.password_hash) or not user.is_active:
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    return _token_for(user)


@app.get("/api/v1/auth/me", response_model=UserRead)
def get_me(user: User = Depends(_current_user)) -> User:
    return user


@app.get("/api/v1/watchlists")
def list_watchlists(user: User = Depends(_current_user), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    lists = db.scalars(select(Watchlist).where(Watchlist.user_id == user.id).order_by(Watchlist.id)).all()
    return [{"id": item.id, "name": item.name, "symbols": [entry.symbol for entry in item.items]} for item in lists]


@app.post("/api/v1/watchlists", status_code=201)
def create_watchlist(payload: WatchlistCreate, user: User = Depends(_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    normalized = list(dict.fromkeys(symbol.upper() for symbol in payload.symbols))
    if any(symbol not in SYMBOLS for symbol in normalized):
        raise HTTPException(status_code=422, detail="Watchlists can only include supported US large-cap symbols.")
    watchlist = Watchlist(user_id=user.id, name=payload.name.strip())
    db.add(watchlist)
    try:
        db.flush()
        for symbol in normalized:
            if db.get(Stock, symbol) is None:
                db.add(Stock(symbol=symbol))
            db.add(WatchlistItem(watchlist_id=watchlist.id, symbol=symbol))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A watchlist with that name already exists.") from exc
    return {"id": watchlist.id, "name": watchlist.name, "symbols": normalized}


@app.put("/api/v1/watchlists/{watchlist_id}")
def update_watchlist(
    watchlist_id: int,
    payload: WatchlistUpdate,
    user: User = Depends(_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    watchlist = db.scalar(select(Watchlist).where(Watchlist.id == watchlist_id, Watchlist.user_id == user.id))
    if watchlist is None:
        raise HTTPException(status_code=404, detail="Watchlist not found.")
    normalized = list(dict.fromkeys(symbol.upper() for symbol in payload.symbols))
    if any(symbol not in SYMBOLS for symbol in normalized):
        raise HTTPException(status_code=422, detail="Watchlists can only include supported US large-cap symbols.")
    existing = {item.symbol: item for item in watchlist.items}
    for symbol, item in existing.items():
        if symbol not in normalized:
            db.delete(item)
    for symbol in normalized:
        if symbol not in existing:
            db.add(WatchlistItem(watchlist_id=watchlist.id, symbol=symbol))
    db.commit()
    return {"id": watchlist.id, "name": watchlist.name, "symbols": normalized}


@app.get("/api/v1/portfolios")
def list_portfolios(user: User = Depends(_current_user), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    records = db.scalars(select(Portfolio).where(Portfolio.user_id == user.id).order_by(Portfolio.created_at.desc())).all()
    return [{"id": item.id, "name": item.name, "risk_profile": item.risk_profile, "holdings": item.holdings, "created_at": item.created_at} for item in records]


@app.post("/api/v1/portfolios", status_code=201)
def save_portfolio(payload: PortfolioSave, user: User = Depends(_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    name = payload.name.strip()
    profile = payload.risk_profile
    holdings = {symbol.upper(): weight for symbol, weight in payload.holdings.items()}
    total = sum(holdings.values())
    if any(symbol not in SYMBOLS for symbol in holdings) or any(weight < 0 for weight in holdings.values()) or not 99.0 <= total <= 101.0:
        raise HTTPException(status_code=422, detail="Holdings must use supported symbols and add up to 100%.")
    portfolio = Portfolio(user_id=user.id, name=name, risk_profile=profile, holdings=holdings)
    db.add(portfolio)
    db.commit()
    db.refresh(portfolio)
    return {"id": portfolio.id, "name": portfolio.name, "risk_profile": portfolio.risk_profile, "holdings": portfolio.holdings}


@app.get("/api/v1/alerts")
def list_alerts(user: User = Depends(_current_user), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    records = db.scalars(select(Alert).where(Alert.user_id == user.id).order_by(Alert.created_at.desc())).all()
    return [{"id": item.id, "symbol": item.symbol, "type": item.alert_type, "threshold": float(item.threshold), "is_active": item.is_active} for item in records]


@app.get("/api/v1/news")
def market_news(
    symbol: str | None = Query(default=None, max_length=16),
    limit: int = Query(default=10, ge=1, le=25),
) -> dict[str, Any]:
    query = "US stock market" if symbol is None else symbol.upper()
    if symbol and query not in SYMBOLS:
        raise HTTPException(status_code=404, detail="Symbol is not in the supported US large-cap universe.")
    try:
        articles = yf.Search(query, max_results=1, news_count=limit).news or []
    except Exception as exc:
        logger.exception("Yahoo Finance news request failed")
        raise HTTPException(status_code=502, detail="Market-news provider is temporarily unavailable.") from exc
    news = []
    for article in articles[:limit]:
        content = article.get("content") or {}
        canonical_url = content.get("canonicalUrl") or {}
        provider = content.get("provider") or {}
        news.append(
            {
                "title": content.get("title") or article.get("title"),
                "publisher": provider.get("displayName") or article.get("publisher"),
                "url": canonical_url.get("url") or article.get("link"),
                "published_at": content.get("pubDate") or article.get("providerPublishTime"),
                "symbol": symbol.upper() if symbol else None,
            }
        )
    return {"query": query, "news": news, "data_source": "Yahoo Finance"}


@app.post("/api/v1/alerts", status_code=201)
def create_alert(payload: AlertCreate, user: User = Depends(_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    symbol = payload.symbol.upper()
    alert_type = payload.type
    threshold = _finite(payload.threshold)
    if symbol not in SYMBOLS or threshold is None:
        raise HTTPException(status_code=422, detail="Provide a supported symbol, alert type, and finite threshold.")
    if db.get(Stock, symbol) is None:
        db.add(Stock(symbol=symbol))
        db.flush()
    alert = Alert(user_id=user.id, symbol=symbol, alert_type=alert_type, threshold=threshold)
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return {"id": alert.id, "symbol": symbol, "type": alert_type, "threshold": float(alert.threshold), "is_active": alert.is_active}
