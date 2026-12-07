CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(320) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(120) NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_users_email ON users (email);

CREATE TABLE stocks (
    symbol VARCHAR(16) PRIMARY KEY,
    company_name VARCHAR(200),
    sector VARCHAR(100),
    industry VARCHAR(160),
    market_cap BIGINT,
    current_price NUMERIC(16, 4),
    currency VARCHAR(8) NOT NULL DEFAULT 'USD',
    price_as_of TIMESTAMPTZ,
    profile_updated_at TIMESTAMPTZ,
    fundamentals JSON
);

CREATE TABLE historical_prices (
    id BIGSERIAL PRIMARY KEY,
    symbol VARCHAR(16) NOT NULL REFERENCES stocks(symbol) ON DELETE CASCADE,
    price_date DATE NOT NULL,
    open NUMERIC(16, 4),
    high NUMERIC(16, 4),
    low NUMERIC(16, 4),
    close NUMERIC(16, 4) NOT NULL,
    adjusted_close NUMERIC(16, 4),
    volume BIGINT,
    CONSTRAINT uq_historical_prices_symbol_date UNIQUE (symbol, price_date)
);
CREATE INDEX ix_historical_prices_symbol ON historical_prices (symbol);
CREATE INDEX ix_historical_prices_date ON historical_prices (price_date);
CREATE INDEX ix_historical_prices_symbol_date ON historical_prices (symbol, price_date);

CREATE TABLE rankings (
    id BIGSERIAL PRIMARY KEY,
    symbol VARCHAR(16) NOT NULL REFERENCES stocks(symbol) ON DELETE CASCADE,
    score NUMERIC(5, 2) NOT NULL CHECK (score >= 0 AND score <= 100),
    rating VARCHAR(12) NOT NULL CHECK (rating IN ('Buy', 'Hold', 'Sell')),
    factor_scores JSON NOT NULL DEFAULT '{}'::json,
    estimated_factors JSON NOT NULL DEFAULT '[]'::json,
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_rankings_symbol ON rankings (symbol);
CREATE INDEX ix_rankings_calculated_at ON rankings (calculated_at);
CREATE INDEX ix_rankings_date_score ON rankings (calculated_at, score);

CREATE TABLE portfolios (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    risk_profile VARCHAR(20) NOT NULL CHECK (risk_profile IN ('conservative', 'moderate', 'aggressive')),
    holdings JSON NOT NULL DEFAULT '{}'::json,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_portfolios_user_id ON portfolios (user_id);

CREATE TABLE backtests (
    id BIGSERIAL PRIMARY KEY,
    portfolio_id BIGINT REFERENCES portfolios(id) ON DELETE SET NULL,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    benchmark VARCHAR(12) NOT NULL DEFAULT 'SPY',
    metrics JSON NOT NULL DEFAULT '{}'::json,
    equity_curve JSON NOT NULL DEFAULT '[]'::json,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_backtests_date_range CHECK (end_date > start_date)
);
CREATE INDEX ix_backtests_portfolio_id ON backtests (portfolio_id);
CREATE INDEX ix_backtests_user_id ON backtests (user_id);

CREATE TABLE watchlists (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL DEFAULT 'My Watchlist',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_watchlists_user_name UNIQUE (user_id, name)
);
CREATE INDEX ix_watchlists_user_id ON watchlists (user_id);

CREATE TABLE watchlist_items (
    id BIGSERIAL PRIMARY KEY,
    watchlist_id BIGINT NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
    symbol VARCHAR(16) NOT NULL REFERENCES stocks(symbol) ON DELETE CASCADE,
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_watchlist_items_list_symbol UNIQUE (watchlist_id, symbol)
);
CREATE INDEX ix_watchlist_items_watchlist_id ON watchlist_items (watchlist_id);
CREATE INDEX ix_watchlist_items_symbol ON watchlist_items (symbol);

CREATE TABLE alerts (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symbol VARCHAR(16) NOT NULL REFERENCES stocks(symbol) ON DELETE CASCADE,
    alert_type VARCHAR(32) NOT NULL CHECK (alert_type IN ('price_above', 'price_below', 'score_above', 'score_below')),
    threshold NUMERIC(16, 4) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_alerts_user_id ON alerts (user_id);
CREATE INDEX ix_alerts_symbol ON alerts (symbol);
