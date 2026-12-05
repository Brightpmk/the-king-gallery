# Database Migrations

Versioned PostgreSQL migrations for The King-Gallery live in this directory and
are executed in ascending filename order (`YYYYMMDDHHMMSS_description.sql`).

## Phase 1 Status

No schema migrations are included in Phase 1. The fresh relational schema,
row-level security policies, explicit `service_role` grants, indexes, and
transactional RPCs are introduced in **Phase 2 — Database and core business
services**.

Never replay historical Tripleo migrations or apply migrations to any
non-dedicated Supabase project.
