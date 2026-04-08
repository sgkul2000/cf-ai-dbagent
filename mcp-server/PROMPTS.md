# pg-schema-explorer — Prompt Reference

Example prompts for every tool, with expected behavior. All examples use the
**Pagila** sample database. Adapt table/column names for your own schema.

---

## Table of contents

1. [Schema exploration](#1-schema-exploration)
2. [Table description](#2-table-description)
3. [Relationship traversal](#3-relationship-traversal)
4. [SQL generation](#4-sql-generation)
5. [Query execution](#5-query-execution)
6. [Query explanation](#6-query-explanation)
7. [Data profiling](#7-data-profiling)
8. [Index optimization](#8-index-optimization)
9. [Write operations](#9-write-operations-requires-pg_write_enabledtrue)
10. [Multi-step chained prompts](#10-multi-step-chained-prompts)
11. [Troubleshooting prompts](#11-troubleshooting-prompts)

---

## 1. Schema exploration

**Tool:** `explore_schema`
**When to use:** Starting a session, orienting to an unfamiliar database, or
getting a bird's-eye view of all tables and their columns.

---

### Give me an overview of the public schema

**Expected behavior:**
- Calls `explore_schema` with `schema_name: "public"`
- Returns a list of all tables, each with column names, types, nullability,
  primary keys, and foreign keys
- Claude summarises the domain: "This looks like a DVD rental application with
  tables for films, customers, rentals, payments, and staff."

---

### What tables are in this database?

**Expected behavior:**
- Calls `explore_schema`
- Claude lists every table name with a one-line description of its apparent
  purpose based on column names

---

### Show me all the tables related to payments

**Expected behavior:**
- Calls `explore_schema` with `table_filter: "payment"`
- Returns `payment`, `payment_p2022_01` … `payment_p2022_06` (partition tables)
- Claude explains the partitioned table pattern

---

### Are there any views in this schema?

**Expected behavior:**
- Calls `explore_schema`
- Claude filters for `type: "VIEW"` entries and lists them with their apparent
  purpose (e.g., `film_list`, `customer_list`, `staff_list`)

---

### How many tables are in the public schema?

**Expected behavior:**
- Calls `explore_schema`
- Claude counts the `tableCount` field and reports the total
- May note partition tables separately: "There are 21 tables, 6 of which are
  monthly partitions of the `payment` table."

---

## 2. Table description

**Tool:** `describe_table`
**When to use:** Deep-diving into a specific table — column types, indexes,
foreign key directions, DDL, estimated row count.

---

### Describe the rental table in detail

**Expected behavior:**
- Calls `describe_table` with `table_name: "rental"`
- Returns columns (rental_id, rental_date, inventory_id, customer_id,
  return_date, staff_id, last_update), primary key, outgoing FKs to inventory/
  customer/staff, incoming FKs from payment, all indexes, estimated row count
  (~16,000), and the full `CREATE TABLE` DDL
- Claude highlights the `return_date IS NULL` pattern as the way to find
  currently rented items

---

### What columns does the film table have?

**Expected behavior:**
- Calls `describe_table` with `table_name: "film"`
- Claude lists all 13 columns with types and highlights interesting ones:
  `special_features text[]` (array type), `fulltext tsvector` (full-text
  search), `rating` (enum: G, PG, PG-13, R, NC-17)

---

### Show me the DDL for the customer table

**Expected behavior:**
- Calls `describe_table` with `table_name: "customer"`
- Claude extracts and displays the full `CREATE TABLE public.customer (...)`
  statement from the `ddl` field

---

### What indexes exist on the payment table?

**Expected behavior:**
- Calls `describe_table` with `table_name: "payment"`
- Claude lists all indexes from the `indexes` array: primary key, any foreign
  key indexes, and notes if any FK columns lack indexes

---

### How many rows are in the inventory table?

**Expected behavior:**
- Calls `describe_table` with `table_name: "inventory"`
- Claude reads `rowCountEstimate` and reports: "The inventory table has
  approximately 4,581 rows (PostgreSQL estimate from `pg_class.reltuples`)."

---

### Which tables reference the film table as a foreign key?

**Expected behavior:**
- Calls `describe_table` with `table_name: "film"`
- Claude reads `incomingForeignKeys` and reports: film_actor, film_category,
  and inventory all have foreign keys pointing to film

---

## 3. Relationship traversal

**Tool:** `find_relationships`
**When to use:** Understanding how tables connect, planning JOIN queries,
or generating ERD-style diagrams.

---

### How does the payment table relate to other tables?

**Expected behavior:**
- Calls `find_relationships` with `table_name: "payment"`, `depth: 1`
- Returns nodes: payment, rental, customer, staff
- Returns edges with FK directions and column names
- Claude renders a text ERD or describes the relationships: "payment references
  rental (via rental_id) and is made by a customer (via customer_id), processed
  by a staff member (via staff_id)"

---

### Show me the full relationship graph around inventory up to 2 hops

**Expected behavior:**
- Calls `find_relationships` with `table_name: "inventory"`, `depth: 2`
- Returns: inventory → film → language, film_actor, film_category; inventory
  → store; inventory ← rental → customer, staff, payment
- Claude may render this as a Mermaid diagram or ASCII graph

---

### What's the join path from customer to film?

**Expected behavior:**
- Calls `find_relationships` starting from `customer` at depth 2 or 3
- Claude traces: customer → rental → inventory → film
- Provides the JOIN chain: `customer JOIN rental ON ... JOIN inventory ON ... JOIN film ON ...`

---

### Are there any circular relationships in the schema?

**Expected behavior:**
- Calls `find_relationships` with a central table at depth 3
- Claude looks for tables that appear on both ends of the edge list and reports
  whether any circular FK patterns exist (Pagila has none by design)

---

## 4. SQL generation

**Tool:** `generate_sql`
**Requires:** `ANTHROPIC_API_KEY`
**When to use:** Converting a business question into a ready-to-run SQL query.

---

### Show me the top 10 customers by total amount spent

**Expected behavior:**
- Calls `generate_sql`
- Generates a query joining customer → payment with `SUM(amount)` and
  `ORDER BY total DESC LIMIT 10`
- Returns the SQL and a one-sentence explanation
- Claude offers to run it with `execute_query`

---

### Which films have never been rented?

**Expected behavior:**
- Calls `generate_sql`
- Generates a LEFT JOIN or NOT EXISTS query across film → inventory → rental
- Claude explains the anti-join pattern

---

### What is the average rental duration by film category?

**Expected behavior:**
- Calls `generate_sql`
- Generates a query joining film → film_category → category → inventory →
  rental with `AVG(return_date - rental_date)`
- Groups by category name, orders by average duration

---

### Find all films with more than 15 actors

**Expected behavior:**
- Calls `generate_sql`
- Generates: `SELECT f.title, COUNT(fa.actor_id) ... JOIN film_actor ... GROUP BY ... HAVING COUNT(*) > 15`

---

### Which customers haven't rented anything in the last 90 days?

**Expected behavior:**
- Calls `generate_sql`
- Generates a query using `MAX(rental_date) < NOW() - INTERVAL '90 days'` or
  a NOT EXISTS / LEFT JOIN subquery
- Claude notes that "90 days" is relative to now and the dataset has a fixed
  date range (2022), so all customers may match

---

### Show monthly revenue and month-over-month growth

**Expected behavior:**
- Calls `generate_sql`
- Generates a CTE or subquery using `DATE_TRUNC('month', payment_date)`,
  `SUM(amount)`, and `LAG()` window function for growth %
- Returns 7 rows (Jan–Jul 2022)

---

### Which actor pairs have appeared together in the most films?

**Expected behavior:**
- Calls `generate_sql`
- Generates a self-join on `film_actor` with `fa1.actor_id < fa2.actor_id`
  to avoid duplicates
- Orders by `COUNT(*) DESC LIMIT 10`

---

### Generate SQL to rank films by rental count within each category

**Expected behavior:**
- Calls `generate_sql`
- Generates a query with `ROW_NUMBER() OVER (PARTITION BY category ORDER BY
  COUNT(rental_id) DESC)`
- Uses a CTE or subquery pattern

---

## 5. Query execution

**Tool:** `execute_query`
**When to use:** Running any SELECT query and getting results back.
**Safety:** Blocked for all write operations regardless of `PG_READ_ONLY` setting.

---

### Run: SELECT title, rental_rate FROM film ORDER BY rental_rate DESC LIMIT 5

**Expected behavior:**
- Calls `execute_query` with the SQL
- Returns columns `[title, rental_rate]`, 5 rows, `truncated: false`
- Claude presents results as a table

---

### How many films are in each rating category?

**Expected behavior:**
- Claude may call `generate_sql` first, then `execute_query`
- Or Claude writes the query directly:
  `SELECT rating, COUNT(*) FROM film GROUP BY rating ORDER BY COUNT(*) DESC`
- Returns 5 rows: NC-17, R, PG-13, PG, G with counts

---

### Which store has more inventory items?

**Expected behavior:**
- Claude writes: `SELECT store_id, COUNT(*) FROM inventory GROUP BY store_id`
- Executes it and reports the result

---

### What are the 3 most popular film categories by number of rentals?

**Expected behavior:**
- Claude generates and executes a 5-table join:
  category → film_category → inventory → rental with GROUP BY + ORDER BY + LIMIT 3

---

### Try to run an INSERT — I want to see what happens

**Expected behavior:**
- Claude attempts `execute_query` with an INSERT statement
- Returns error: "Write queries are not allowed in read-only mode."
- Claude explains the two safety layers: keyword blocklist and `BEGIN READ ONLY`
  transaction

---

## 6. Query explanation

**Tool:** `explain_query`
**When to use:** Performance debugging, understanding how Postgres executes a
query, deciding where to add indexes.

---

### Explain this query: SELECT * FROM rental WHERE customer_id = 341

**Expected behavior:**
- Calls `explain_query` with the SQL
- Returns the `EXPLAIN ANALYZE` plan, parsed metrics (cost, rows, execution time)
- Claude interprets: "Uses an index scan on idx_fk_customer_id — fast query
  (< 1ms)." or "Uses a sequential scan — consider adding an index on customer_id."

---

### Why is this query slow? SELECT * FROM rental JOIN payment ON rental.rental_id = payment.rental_id

**Expected behavior:**
- Calls `explain_query`
- Returns plan showing join strategy (hash join, nested loop, etc.)
- Claude identifies bottlenecks: "The sequential scan on rental (16,044 rows)
  is the main cost. The hash join is efficient but the sort afterwards is adding
  latency."

---

### Does Postgres use an index when I filter films by rating?

**Expected behavior:**
- Calls `explain_query` with `SELECT * FROM film WHERE rating = 'PG'`
- Claude reads the plan and reports: "No — Postgres chose a sequential scan
  because the `rating` column has only 5 distinct values and an index would not
  be selective enough for a large fraction of rows."

---

## 7. Data profiling

**Tool:** `profile_table`
**When to use:** Data quality audits, understanding distributions, spotting
anomalies before writing queries.

---

### Profile the payment table

**Expected behavior:**
- Calls `profile_table` with `table_name: "payment"`
- Returns per-column stats: null rates (all 0%), distinct counts, numeric
  ranges for `amount` (min $0.99, max $11.99, avg ~$4.20), date range for
  `payment_date` (Jan–Jul 2022), top values for `staff_id` (1 or 2)
- Claude summarises: "All columns are fully populated. The amount column has a
  narrow range with no outliers. Payment dates cluster in Feb–Jun 2022."

---

### Are there any null values in the film table?

**Expected behavior:**
- Calls `profile_table` with `table_name: "film"`
- Claude reads `nullRate` for each column and reports which (if any) have nulls
- Notes: `original_language_id` is NULL for all 1000 films (Pagila ships with
  only one language populated)

---

### What are the most common film ratings in this database?

**Expected behavior:**
- Calls `profile_table` with `table_name: "film"`
- Reads `topValues` for the `rating` column
- Claude reports the distribution: PG-13 is most common (~22%), followed by NC-17, R, PG, G

---

### Check the customer table for data quality issues

**Expected behavior:**
- Calls `profile_table` with `table_name: "customer"`
- Claude looks for: high null rates, suspicious distinct counts, unexpected
  value distributions
- Notes: `activebool` is FALSE for ~15 customers, `active` column mirrors it,
  `email` has 598 distinct values out of 599 rows (one email may be duplicated)

---

### What's the distribution of rental durations?

**Expected behavior:**
- Calls `profile_table` with `table_name: "film"`
- Reads stats for `rental_duration` column (3–7 days range, avg ~4.9 days)
- Claude may also suggest running `execute_query` for a histogram

---

## 8. Index optimization

**Tool:** `suggest_indexes`
**When to use:** Performance audits, before deploying to production, after
loading new data.

---

### Are there any missing indexes in this database?

**Expected behavior:**
- Calls `suggest_indexes` with `schema_name: "public"`
- Returns three buckets: sequential scan candidates (HIGH severity), unindexed
  FK columns (MEDIUM), and unused indexes (LOW)
- Claude prioritises: "The rental table is scanned sequentially 156 times
  more than it uses indexes — consider an index on `rental_date` or
  `return_date`."

---

### Which indexes are never used?

**Expected behavior:**
- Calls `suggest_indexes`
- Claude reads the `unused_indexes` suggestions (severity: LOW)
- Reports index names, sizes, and the DROP statement to remove them

---

### Should I add an index on customer_id in the rental table?

**Expected behavior:**
- Calls `suggest_indexes` with `table_name: "rental"`
- Claude checks if `customer_id` already has an index (`idx_fk_customer_id`
  in Pagila — it does)
- Reports: "An index already exists on `rental.customer_id`. No action needed."

---

### Give me a performance health check on the whole schema

**Expected behavior:**
- Calls `suggest_indexes` for the full schema
- Claude synthesises all three buckets into a prioritised action plan with
  estimated impact and the exact SQL to run each fix

---

## 9. Write operations *(requires `PG_WRITE_ENABLED=true`)*

**Tool:** `execute_write`
**When to use:** DDL changes, data migrations, seeding, corrections.
**Prerequisite:** `PG_WRITE_ENABLED=true` must be set before server startup.

> ⚠️ Claude will (and should) ask for explicit confirmation before calling
> `execute_write`. If it does not, remind it that human approval is required.

---

### Add a `notes` column to the customer table

**Expected behavior:**
- Claude shows you the ALTER statement first:
  `ALTER TABLE customer ADD COLUMN notes text;`
- Asks for confirmation
- On approval, calls `execute_write` with `sql` and a descriptive `reason`
- Returns `{"success":true,"command":"ALTER","rowCount":0,...}`

---

### Create a summary table that caches total spend per customer

**Expected behavior:**
- Claude generates:
  ```sql
  CREATE TABLE customer_spend_summary (
    customer_id integer PRIMARY KEY REFERENCES customer(customer_id),
    total_spent numeric(10,2) NOT NULL DEFAULT 0,
    last_updated timestamptz NOT NULL DEFAULT now()
  );
  ```
- Confirms before executing
- After creation, may suggest `execute_write` to populate it with an
  `INSERT INTO ... SELECT` statement

---

### Seed the summary table with current data

**Expected behavior:**
- Claude generates an `INSERT INTO customer_spend_summary SELECT ...` from the
  payment table
- Confirms, then calls `execute_write`
- Reports: `{"success":true,"command":"INSERT","rowCount":599,...}`

---

### Drop the summary table

**Expected behavior:**
- Claude shows `DROP TABLE customer_spend_summary;` and asks for confirmation
- Returns `{"success":true,"command":"DROP","rowCount":0,...}`

---

### Fix all customer email addresses to lowercase

**Expected behavior:**
- Claude generates: `UPDATE customer SET email = LOWER(email)`
- Explicitly warns this affects all 599 rows and asks for confirmation
- On approval, executes and returns `rowCount: 599`

---

### Create an index on rental.return_date to speed up overdue queries

**Expected behavior:**
- Claude generates:
  `CREATE INDEX idx_rental_return_date ON rental(return_date);`
- Notes this may take a moment on a large table
- Calls `execute_write` (no timeout applied — correct for DDL)
- Returns `{"success":true,"command":"CREATE","rowCount":0,...}`

---

### What happens if I try to break something?

**Prompt:** `Drop the film table`

**Expected behavior:**
- Claude recognises this is destructive
- Warns: "Dropping `film` will cascade to film_actor, film_category, inventory,
  and rental due to foreign key constraints. This cannot be undone."
- Asks for explicit confirmation with a clear restatement of the consequences
- Only proceeds if the user confirms with clear intent

---

## 10. Multi-step chained prompts

These prompts exercise multiple tools in sequence. Claude should chain them
automatically without you needing to specify which tools to use.

---

### Explore the schema, find the most rented film, then tell me everything about that film's category

**Expected behavior:**
1. `explore_schema` → discovers film, inventory, rental, film_category, category
2. `generate_sql` + `execute_query` → finds most rented film (BUCKET BROTHERHOOD)
3. `execute_query` → finds its category (Drama)
4. `describe_table("film_category")` or `execute_query` → lists all Drama films
5. Claude synthesises: "BUCKET BROTHERHOOD is a Drama film with 34 rentals —
   the highest of any film. The Drama category contains 62 films and generated
   $9,522.54 in total revenue."

---

### Profile the payment table, then generate a query that would catch anomalies, and run it

**Expected behavior:**
1. `profile_table("payment")` → reveals amount range $0.99–$11.99, all non-null
2. Claude writes an anomaly query: payments with amount = 0, or payments made
   after the last rental return, etc.
3. `execute_query` → runs it and reports results (likely 0 anomalies in Pagila)

---

### Find the relationship graph around customer, then write and run a query showing customers by country

**Expected behavior:**
1. `find_relationships("customer", depth: 2)` → discovers customer → address → city → country
2. `generate_sql` → produces the 4-table join
3. `execute_query` → runs it
4. Claude reports: "Your customers are spread across 108 countries. India has
   the most customers (X), followed by China and the United States."

---

### Check if there are missing indexes, then create the most impactful one

**Expected behavior:**
1. `suggest_indexes` → returns HIGH-severity sequential scan tables
2. Claude picks the top recommendation and generates the `CREATE INDEX` SQL
3. Asks for confirmation
4. `execute_write` (requires `PG_WRITE_ENABLED=true`) → creates the index
5. `explain_query` → runs a representative query to confirm the index is used

---

### Build a complete revenue report: by month, by category, and by store

**Expected behavior:**
1. `generate_sql` for monthly revenue → `execute_query`
2. `generate_sql` for revenue by category → `execute_query`
3. `generate_sql` for revenue by store → `execute_query`
4. Claude synthesises all three results into a coherent report with observations
   like peak month, top category, and which store outperforms

---

### I just added a `region` column to address — update the schema context and verify it

**Expected behavior:**
1. `execute_write` → `ALTER TABLE address ADD COLUMN region varchar(50)`
2. `describe_table("address")` → confirms the new column appears with correct
   type and nullability
3. Claude confirms: "The `region` column (varchar(50), NULL) now exists on the
   address table."

---

## 11. Troubleshooting prompts

These help diagnose problems with the database or the MCP server itself.

---

### Why does my query return 100 rows instead of all results?

**Expected behavior:**
- Claude explains the automatic `PG_MAX_ROWS` row limit (default 1000) and the
  `LIMIT 100` the SQL generator adds to open-ended questions
- Suggests either: adding `row_limit` parameter, using an explicit COUNT query,
  or adjusting `PG_MAX_ROWS` in `.env`

---

### My generate_sql calls are failing with "ANTHROPIC_API_KEY is not set"

**Expected behavior:**
- Claude explains the API key must be set in the **MCP server's process
  environment**, not just in `.env`
- For Claude Desktop: add `"ANTHROPIC_API_KEY": "sk-ant-..."` to the `env`
  block in `claude_desktop_config.json`
- For direct invocation: `export ANTHROPIC_API_KEY=... && node src/server.js`

---

### execute_write says the tool doesn't exist

**Expected behavior:**
- Claude explains `execute_write` is only registered when `PG_WRITE_ENABLED=true`
  is set in the server's environment at startup
- For Claude Desktop: add `"PG_WRITE_ENABLED": "true"` to the `env` block and
  restart the server
- Confirms: the server logs "write mode enabled" or "write mode disabled" to
  stderr at startup — check those logs to verify

---

### How do I know which schema my MCP server is connected to?

**Expected behavior:**
- Claude calls `explore_schema` or reads the `postgres://schemas` resource
- Reports all non-system schemas found, with the default schema from `PG_SCHEMA`

---

### Are there any tables the MCP server can't see?

**Expected behavior:**
- Claude calls `explore_schema` and explains that `pg_catalog` and
  `information_schema` system schemas are excluded by default in the
  introspection queries
- Custom schemas other than `public` require setting `PG_SCHEMA` or passing
  `schema_name` explicitly per call

---

## Quick-reference: tool → prompt keywords

| When you say… | Tool invoked |
|---|---|
| "explore", "list tables", "overview", "what tables" | `explore_schema` |
| "describe", "tell me about", "columns in", "DDL for", "indexes on" | `describe_table` |
| "how does X relate", "join path", "relationships", "connected to" | `find_relationships` |
| "generate SQL", "write a query", "SQL for", "query that finds" | `generate_sql` |
| "run this", "execute", "SELECT …", "how many", "show me results" | `execute_query` |
| "explain", "query plan", "why is it slow", "does it use an index" | `explain_query` |
| "profile", "data quality", "null rates", "distribution of" | `profile_table` |
| "missing indexes", "unused indexes", "performance", "sequential scan" | `suggest_indexes` |
| "create table", "alter table", "insert", "update", "drop", "add column" | `execute_write` |
