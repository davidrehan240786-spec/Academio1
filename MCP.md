# Academio — Model Context Protocol (MCP) Specification

## 1. Overview & Purpose

The **Model Context Protocol (MCP)** provides open, structured interfaces connecting AI developer agents (such as Google Antigravity, Claude Code, and Cursor) to development environments, databases, and third-party developer tools.

This document specifies the recommended MCP servers, custom tool contracts, and safety guardrails for agents operating on the **Academio** codebase.

---

## 2. Recommended MCP Servers

For maximum productivity and safety, agents interacting with Academio should utilize the following MCP servers:

```json
{
  "mcpServers": {
    "supabase": {
      "command": "npx",
      "args": ["-y", "@supabase/mcp-server"],
      "env": {
        "SUPABASE_ACCESS_TOKEN": "<personal-access-token>",
        "SUPABASE_PROJECT_REF": "<project-reference-id>"
      }
    },
    "postgres": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-postgres",
        "postgresql://postgres:<db-password>@db.<project-ref>.supabase.co:5432/postgres"
      ]
    },
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "C:\\Hackathon1\\Academio"]
    }
  }
}
```

---

## 3. High-Value MCP Tools & Workflows

### 3.1 Schema Introspection & Drift Detection
- **Tool**: `supabase_inspect_schema` / `postgres_query`
- **Use Case**: Compare deployed PostgreSQL tables against `src/lib/supabase/types.ts` to detect type divergence or missing columns (e.g. confirming `department` exists in `public.profiles`).
- **Sample Query**:
  ```sql
  SELECT column_name, data_type, is_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles';
  ```

### 3.2 Automated TypeScript Type Generation
- **Workflow**: Agents should utilize the Supabase CLI type generation tool to keep `src/lib/supabase/types.ts` in sync with remote migrations:
  ```bash
  supabase gen types typescript --project-id <project-ref> > src/lib/supabase/types.ts
  ```

### 3.3 Row-Level Security (RLS) Policy Auditing
- **Tool**: `postgres_query`
- **Use Case**: Verify that RLS is active on all public tables and check policy coverage:
  ```sql
  SELECT tablename, rowsecurity
  FROM pg_tables
  WHERE schemaname = 'public';
  ```

---

## 4. MCP Safety Gates & Agent Boundaries

To prevent accidental data corruption or security breaches, AI agents utilizing MCP tools must enforce the following guardrails:

| Permitted Operations (Automated) | Prohibited Operations (Strictly Blocked) |
| :--- | :--- |
| Read-only schema queries (`SELECT`, `\d`) | `DROP TABLE`, `DROP DATABASE`, `TRUNCATE` |
| Introspecting table column definitions | Disabling Row-Level Security (`DISABLE ROW LEVEL SECURITY`) |
| Validating function execution privileges | Querying `auth.users` passwords or hashed secrets |
| Testing RPC functions with dummy parameters | Inserting unverified records into production classrooms |
| Generating TypeScript types from schema | Hardcoding or logging `SUPABASE_SERVICE_ROLE_KEY` |

---

## 5. Integrating with Antigravity / Claude Agent Workflows

When an agent is assigned a database or backend task:
1. **Introspect First**: Use MCP to read existing table structures before proposing DDL changes.
2. **Draft Migration**: Write changes to a new sequential migration file in `supabase/migrations/` rather than modifying live tables directly via ad-hoc queries.
3. **Validate in Sandbox**: If local Postgres is running, test the migration; otherwise, output the migration script clearly for the developer to execute in Supabase SQL Editor.
4. **Update Frontend Types**: Update `src/lib/supabase/types.ts` and `src/lib/mappers.ts` to reflect any new database attributes.

