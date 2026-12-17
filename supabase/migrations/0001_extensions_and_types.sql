-- 0001_extensions_and_types.sql
-- Enables required PostgreSQL extensions, shared trigger utilities, and sequences.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Sequence for human-readable issue reference codes (CF-YYYY-NNNN)
CREATE SEQUENCE IF NOT EXISTS public.issue_reference_seq START WITH 1001 INCREMENT BY 1;

-- Shared updated_at timestamp trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;
