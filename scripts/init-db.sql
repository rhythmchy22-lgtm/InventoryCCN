-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Create schemas
CREATE SCHEMA IF NOT EXISTS public;
CREATE SCHEMA IF NOT EXISTS audit;

-- Audit log function
CREATE OR REPLACE FUNCTION audit.audit_function()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO audit.audit_log (table_name, operation, user_name, timestamp, old_data, new_data)
  VALUES (
    TG_TABLE_NAME,
    TG_OP,
    CURRENT_USER,
    CURRENT_TIMESTAMP,
    ROW_TO_JSON(OLD),
    ROW_TO_JSON(NEW)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create audit log table
CREATE TABLE IF NOT EXISTS audit.audit_log (
  id SERIAL PRIMARY KEY,
  table_name TEXT NOT NULL,
  operation VARCHAR(10) NOT NULL,
  user_name TEXT NOT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  old_data JSONB,
  new_data JSONB
);

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit.audit_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_audit_log_table ON audit.audit_log(table_name);

-- Grant permissions
GRANT USAGE ON SCHEMA audit TO postgres;
GRANT SELECT ON ALL TABLES IN SCHEMA audit TO postgres;
GRANT USAGE ON SCHEMA public TO postgres;

-- Set default connection settings
ALTER DATABASE inventory_db SET statement_timeout = 30000;
