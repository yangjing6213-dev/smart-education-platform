SET lock_timeout = '5s';
SET statement_timeout = '30s';
ALTER TYPE "attendance_revision_action" ADD VALUE IF NOT EXISTS 'ARRIVAL_WITHDRAWN';
