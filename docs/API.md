# API Design: Help Desk (Version 1)

## Conventions

- **Base path:** `/api/v1`. All paths below are relative to it.
- **Format:** JSON, with `camelCase` field names. Dates use ISO 8601 in UTC.
- **Authentication:** send `Authorization: Bearer <token>`. All endpoints require it except register and login. To log out, the client discards the token. The token stays valid until it expires, so use a short lifetime.
- **Updates:** `PATCH` changes only the fields sent. `PUT` replaces a whole value or list.
- **Security:** responses never include passwords or password hashes.

## Access Rules

| Role | Ticket access |
| --- | --- |
| Customer | Own tickets only |
| Agent | Tickets in assigned categories, and all uncategorized tickets |
| Admin | All tickets |

- Admins can reply to tickets, change their status and change their category.
- Only agents can pick up tickets.
- A ticket the user cannot access returns `404`.
- Closed tickets are read-only.
- The server checks the user's current role and categories on every request.

## Authentication

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Register a customer account |
| POST | `/auth/login` | Public | Log in and receive an access token |

## Users

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| GET | `/users` | Admin | List users |
| GET | `/users/:id` | Owner or admin | Get a user profile |
| POST | `/users` | Admin | Create a user with any role |
| PATCH | `/users/:id` | Owner or admin | Update a user. Only admins can change roles |
| DELETE | `/users/:id` | Admin | Delete a user who has no ticket or message history |
| GET | `/users/:id/categories` | Admin, or the agent themselves | List an agent's categories |
| PUT | `/users/:id/categories` | Admin | Replace an agent's categories |

## Categories

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| GET | `/categories` | Logged-in users | List categories |
| GET | `/categories/:id` | Logged-in users | Get a category |
| POST | `/categories` | Admin | Create a category |
| PATCH | `/categories/:id` | Admin | Update a category |
| DELETE | `/categories/:id` | Admin | Delete a category that no ticket uses |

## Tickets

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| GET | `/tickets` | Logged-in users | List accessible tickets |
| GET | `/tickets/:id` | Ticket access | Get a ticket and its replies |
| POST | `/tickets` | Customer | Open a ticket |
| POST | `/tickets/:id/messages` | Ticket access | Reply to a ticket |
| PATCH | `/tickets/:id/status` | Agent or admin with access | Change the status |
| PATCH | `/tickets/:id/category` | Agent or admin with access | Change the category |
| POST | `/tickets/:id/pickup` | Agent with access | Assign an unassigned ticket to yourself |

Tickets cannot be deleted in version 1, to preserve support history. Subjects and descriptions cannot be edited.

## Request Details

An asterisk (`*`) marks a required field.

| Endpoint | Body | Success |
| --- | --- | --- |
| `POST /auth/register` | `firstName`\*, `lastName`\*, `username`\*, `email`\*, `password`\* | `201`: user |
| `POST /auth/login` | `email`\*, `password`\* | `200`: token and user |
| `POST /users` | Registration fields\*, `role`\* | `201`: user |
| `PATCH /users/:id` | `firstName`, `lastName`, `username`, `email`, `role` (admin only) | `200`: user |
| `DELETE /users/:id` | None | `204` |
| `PUT /users/:id/categories` | `categoryIds`\* (may be empty) | `200`: category list |
| `POST /categories` | `name`\*, `description` | `201`: category |
| `PATCH /categories/:id` | `name`, `description` | `200`: category |
| `DELETE /categories/:id` | None | `204` |
| `POST /tickets` | `subject`\*, `description`\*, `categoryId` | `201`: ticket |
| `POST /tickets/:id/messages` | `body`\* | `201`: message |
| `PATCH /tickets/:id/status` | `status`\* | `200`: ticket |
| `PATCH /tickets/:id/category` | `categoryId`\* | `200`: ticket |
| `POST /tickets/:id/pickup` | None | `200`: ticket |

All successful `GET` requests return `200`. `PATCH` requests must include at least one field. Roles are `customer`, `agent` and `admin`.

## Lists

All list endpoints except agent categories support `page` (default `1`) and `limit` (default `20`, maximum `100`).

| Endpoint | Filters |
| --- | --- |
| `GET /tickets` | `status`, `categoryId`, `assignedAgentId`, `search` (subject and description) |
| `GET /users` | `role`, `search` (name, username and email) |
| `GET /categories` | `search` (name) |

Filters never expand a user's access. Tickets and users are sorted newest first. Categories are sorted by name. Replies are sorted oldest first.

Example: `GET /tickets?status=open&page=1&limit=20`

```json
{
  "data": [],
  "pagination": { "page": 1, "limit": 20, "total": 0 }
}
```

Other successful responses return the object or array directly.

## Business Rules

### Ticket status

| From | Allowed next status | How |
| --- | --- | --- |
| `open` | `pending`, `resolved` | Agent or admin |
| `pending` | `open` | Customer reply |
| `pending` | `resolved` | Agent or admin |
| `resolved` | `open` | Customer reply |
| `resolved` | `closed` | Agent or admin |
| `closed` | None | Final status |

- New tickets are `open`.
- Replies from agents and admins do not change the status. Use the status endpoint to set `pending`.
- A customer reply and its status change are saved in one transaction.

### Assignment and categories

- Pickup requires a categorized, unassigned ticket that is not closed.
- Pickup must be atomic, so two agents cannot take the same ticket.
- Agents can assign a category to uncategorized tickets, or move a ticket to any existing category. They may lose access after moving it. The update response is still returned.
- The category of a closed ticket cannot change. `categoryId` cannot be set to `null`.
- If the assigned agent does not handle the new category, the ticket becomes unassigned.
- Removing a category from an agent unassigns that agent's unclosed tickets in it.
- Only users with the `agent` role can have categories.

### User management

- Public registration always creates a `customer`.
- Admins cannot delete themselves or change their own role.
- A customer who owns tickets cannot change role.
- When an agent changes role, their categories are removed and their unclosed tickets are unassigned.
- A user referenced as a ticket customer, assigned agent or message author cannot be deleted.

## Examples

The values below are examples.

### Log in

`POST /auth/login`

```json
{ "email": "sara@example.com", "password": "example-password" }
```

Response: `200 OK`

```json
{
  "accessToken": "<token>",
  "user": {
    "id": 7,
    "firstName": "Sara",
    "lastName": "Amrani",
    "username": "sara",
    "email": "sara@example.com",
    "role": "customer",
    "createdAt": "2026-11-26T09:00:00Z",
    "updatedAt": "2026-11-26T09:00:00Z"
  }
}
```

A user response has the same fields as `user` above. A category has `id`, `name`, `description`, `createdAt` and `updatedAt`.

### Open a ticket

`POST /tickets`

```json
{
  "subject": "Cannot access my email",
  "description": "I get an error when I log in.",
  "categoryId": 2
}
```

Response: `201 Created`

```json
{
  "id": 15,
  "customerId": 7,
  "assignedAgentId": null,
  "categoryId": 2,
  "subject": "Cannot access my email",
  "description": "I get an error when I log in.",
  "status": "open",
  "createdAt": "2026-11-26T10:00:00Z",
  "updatedAt": "2026-11-26T10:00:00Z"
}
```

`GET /tickets/:id` returns these fields plus a `messages` array.

### Reply to a ticket

`POST /tickets/:id/messages`

```json
{ "body": "The error started this morning." }
```

Response: `201 Created`

```json
{
  "id": 31,
  "ticketId": 15,
  "authorId": 7,
  "body": "The error started this morning.",
  "createdAt": "2026-11-26T10:05:00Z"
}
```

A new reply also updates the ticket's `updatedAt`.

## Errors

All errors use this format:

```json
{ "error": { "code": "TICKET_CLOSED", "message": "This ticket is closed." } }
```

| Status | Meaning | Example codes |
| --- | --- | --- |
| `400` | Invalid input, or a category ID in the body or filters that does not exist | `VALIDATION_ERROR` |
| `401` | Missing or invalid token, or wrong login details | `UNAUTHORIZED`, `INVALID_CREDENTIALS` |
| `403` | The user's role does not allow the action | `FORBIDDEN` |
| `404` | Resource not found or not accessible | `NOT_FOUND` |
| `409` | The request conflicts with the current state or rules | `EMAIL_TAKEN`, `USERNAME_TAKEN`, `CATEGORY_NAME_TAKEN`, `TICKET_CLOSED`, `INVALID_STATUS_TRANSITION`, `ALREADY_ASSIGNED`, `CATEGORY_REQUIRED`, `RESOURCE_IN_USE`, `ACTION_NOT_ALLOWED` |
| `500` | Unexpected server error | `INTERNAL_ERROR` |