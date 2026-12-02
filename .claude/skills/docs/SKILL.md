---
name: docs
description: Generate API documentation, component docs, schema docs, and changelogs. Use when documenting new endpoints, creating component documentation, updating READMEs, or writing release notes.
---

# Documentation Generator

Generate or update documentation for code, APIs, and features.

## Documentation Types

### 1. API Documentation

For routes in `app/api/`:

```markdown
## Endpoint Name

**Method:** GET|POST|PUT|DELETE
**Path:** `/api/v1/resource`
**Auth:** Required|Optional (role requirements)

### Request

- Headers
- Query parameters
- Body schema (with Zod validation)

### Response

- Success response shape
- Error response shape
- Status codes

### Examples

curl or fetch examples
```

### 2. Component Documentation

For React components:

```markdown
## ComponentName

Brief description of purpose

### Props

| Prop | Type | Required | Default | Description |
| ---- | ---- | -------- | ------- | ----------- |

### Usage

Code example

### Variants

Different configurations

### Accessibility

ARIA roles, keyboard interactions
```

### 3. Database Schema Documentation

For tables in `packages/db/src/schema.ts`:

```markdown
## Table: table_name

Purpose and relationships

### Columns

| Column | Type | Nullable | Default | Description |
| ------ | ---- | -------- | ------- | ----------- |

### Relationships

- Foreign keys
- Related tables

### Indexes

- Index definitions and purpose

### RLS/Permissions

- Access control notes (RLS disabled, app-level guards)
```

### 4. Feature Documentation

For new features:

```markdown
## Feature Name

### Overview

What it does and why

### User Stories

- As a [role], I can...

### Architecture

- Components involved
- Data flow
- State management

### Configuration

- Environment variables
- Feature flags

### Usage Guide

Step-by-step for users
```

### 5. What's new line

`apps/internal/CHANGELOG.md` is the portal's What's new list, read by staff. Add a line only when the change alters how people use the portal (something new to do, a step gone or changed, something found in a new place); otherwise put `Changelog: none` in the PR description. One line of at most 200 characters under this week's `## Week of <Month> <day>, <year>` heading (the Monday):

```markdown
- **Area:** what people can now do, in plain words.
```

The file's own note has the full rule.

## Output Locations

Per AGENTS.md:

- API references: `docs/apis/`
- PRD updates: `docs/prds/`
- Inline comments: sparingly, for non-obvious logic
- README snippets: feature-specific READMEs

## Actions

1. Analyze the code/feature to document
2. Identify the appropriate documentation type
3. Generate documentation following templates
4. Suggest file location
5. Check for existing docs to update vs. create

## Principles

- Keep docs close to code when possible
- Update docs when behavior changes
- Include examples for complex features
- Document "why" not just "what"
- Add a What's new line only when people use the portal differently (see section 5)
