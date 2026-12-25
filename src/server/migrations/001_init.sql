CREATE TABLE monitors (
  id                   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                 text        NOT NULL,
  url                  text        NOT NULL UNIQUE,
  interval_seconds     integer     NOT NULL DEFAULT 60 CHECK (interval_seconds >= 30),
  paused               boolean     NOT NULL DEFAULT false,
  status               text        NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'up', 'down')),
  consecutive_failures integer     NOT NULL DEFAULT 0,
  next_check_at        timestamptz NOT NULL DEFAULT now(),
  created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE checks (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  monitor_id  integer     NOT NULL REFERENCES monitors (id) ON DELETE CASCADE,
  checked_at  timestamptz NOT NULL DEFAULT now(),
  ok          boolean     NOT NULL,
  status_code integer,
  response_ms integer     NOT NULL,
  error       text
);

-- Every read asks for one monitor's most recent checks.
CREATE INDEX checks_monitor_time ON checks (monitor_id, checked_at DESC);

CREATE TABLE incidents (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  monitor_id  integer     NOT NULL REFERENCES monitors (id) ON DELETE CASCADE,
  opened_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  cause       text        NOT NULL
);

-- The database itself guarantees at most one open incident per monitor.
CREATE UNIQUE INDEX one_open_incident ON incidents (monitor_id) WHERE resolved_at IS NULL;
