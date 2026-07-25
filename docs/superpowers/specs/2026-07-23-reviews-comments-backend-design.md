# Reviews + Comments Backend — Design Spec

**Date:** 2026-07-23 · **Status:** approved, ready for implementation plan
**Tech-debt item:** A2 (build the Review/Comment backend, replace all mock data)

## Goal

Turn DailyDriver's core — reviews and comments — from mock-only UI into a working
end-to-end feature: users can browse a live review feed (filter by category, sort
by date), open a review's detail page, write reviews, and comment/reply — all
persisted in PostgreSQL and gated by the existing JWT auth.

## Decisions (locked)

- **Full vertical:** reviews (list + detail + create) AND comments (list + create),
  with HomePage, ReviewDetailPage, and CreateReviewPage all wired off mock data.
- **Denormalized product:** no `Product` table. A review stores `productName` (text)
  plus a `category` FK. Category filtering is a direct join on the review's category.
- **Auth:** write endpoints require the existing `JwtAuthGuard`; reads are public.
- Reuse the existing `ResponseInterceptor` envelope (`{ statusCode, status, message, data }`)
  and `HttpExceptionFilter`.

> **Supersedes** the Product/Review model in `docs/plans/2026-03-09-feed-filter-sort.md`.
> That plan normalized a `Product` entity and filtered category via a `product.category`
> join; this spec denormalizes (category FK directly on the review). Treat the feed plan
> as historical for the data model — its FE feed pieces (`useFeed`, `FeedControls`) are
> still reused, adjusted for the denormalized `ApiReview` shape.

## Data model

### `reviews`
| Column | Type | Notes |
|---|---|---|
| id | PK int | |
| title | varchar(200) | |
| content | text | |
| rating | int | 1–5 (validated in DTO) |
| upvotes | int | default 0 (no voting endpoint yet) |
| commentsCount | int (`comments_count`) | default 0; bumped on comment create |
| productName | varchar(150) (`product_name`) | |
| imageUrl | varchar(255) (`image_url`) | nullable; not collected yet |
| purchaseDate | varchar(20) (`purchase_date`) | |
| vendor | varchar(100) | |
| price | varchar(50) | nullable |
| failureDate | varchar(20) (`failure_date`) | nullable |
| failureDetails | text (`failure_details`) | nullable |
| createdAt / updatedAt | timestamps | |
| user | ManyToOne User (eager), `user_id` | author |
| category | ManyToOne Category (eager), `category_id` | for filtering |

### `comments`
| Column | Type | Notes |
|---|---|---|
| id | PK int | |
| content | text | |
| likes | int | default 0 (no like endpoint yet) |
| createdAt | timestamp | |
| review | ManyToOne Review, `review_id` | |
| user | ManyToOne User (eager), `user_id` | author |
| parent | ManyToOne Comment (nullable), `parent_id` | one reply level; `replies` OneToMany |

**Threading rule:** replies attach to root comments only. If a `parentId` points at a
comment that itself has a parent, the service re-parents to the root (keeps the mock's
single-level model; UI already renders one level). If a `parentId` resolves to a comment
belonging to a **different review**, reject with **400 BadRequest**.

**Schema creation:** the `reviews` and `comments` tables are created by TypeORM
`DB_SYNCHRONIZE=true` (dev). Production would need real migrations instead — tracked as
tech-debt **S6** (`synchronize` is flagged unsafe for prod); out of scope here.

## API

Categories already exist (`GET /categories`). New endpoints:

| Method | Route | Auth | Body / Query | Returns |
|---|---|---|---|---|
| GET | `/reviews` | public | `?categoryId&sort=newest\|oldest` | `Review[]` (eager user + category) |
| GET | `/reviews/:id` | public | — | one `Review` (404 if missing) |
| POST | `/reviews` | JWT | `CreateReviewDto` | created `Review` (author = req.user) |
| GET | `/reviews/:id/comments` | public | — | root `Comment[]` each with `replies[]` |
| POST | `/reviews/:id/comments` | JWT | `CreateCommentDto` | created `Comment`; bump count (see note) |

**`commentsCount` bump:** use an **atomic** `reviewRepository.increment({ id }, 'commentsCount', 1)`,
not a read-modify-write, to avoid lost updates under concurrent comments.

**Authenticated user:** add a `@CurrentUser()` param decorator (reads `req.user`, populated by
`JwtStrategy.validate`) and reuse it across the review + comment write routes. This replaces the
ad-hoc `@Req()` + `declare module 'express'` augmentation currently in `user.controller.ts:8`.

### DTOs
- **QueryReviewsDto:** `categoryId?` (int, `@Type`+`@IsInt`), `sort?` (`'newest'|'oldest'`, default `newest`).
- **CreateReviewDto:** `title` (string, non-empty), `content` (string, non-empty),
  `rating` (int 1–5), `productName` (string), `categoryId` (int; if it doesn't resolve
  to a Category → **400 BadRequest**), `purchaseDate` (string), `vendor` (string), `price?` (string).
- **CreateCommentDto:** `content` (string, non-empty), `parentId?` (int).

## Backend structure

`ReviewModule` owns both entities:
- `src/review/entities/review.entity.ts`, `src/review/entities/comment.entity.ts`
- `src/review/dto/{query-reviews,create-review,create-comment}.dto.ts`
- `src/review/review.service.ts` (list/detail/create) — inject Review + Category repos
- `src/review/comment.service.ts` (list tree / create + count bump) — inject Comment + Review repos
- `src/review/review.controller.ts` (reviews + nested comments routes)
- `src/review/review.module.ts` — `TypeOrmModule.forFeature([Review, Comment, Category])`, imports `AuthModule` for the guard
- `src/common/decorators/current-user.decorator.ts` — `@CurrentUser()` param decorator returning `req.user` (shared)
- Register `ReviewModule` + `Review`, `Comment` in `app.module.ts` (entities array).

## Frontend

- **`src/lib/api.ts`** — shared axios instance (`baseURL http://localhost:3000`) + request
  interceptor reading `localStorage.getItem('accessToken')`. Migrate `AuthContext` /
  `auth-context` off ad-hoc `axios` onto this client → closes tech-debt **A4** (kills the
  duplicated `API_BASE_URL`).
- **`src/lib/types.ts`** — `ApiUser` (`id: number`, `username`, `nickname`, `avatar`),
  `ApiCategory`, `ApiReview`, `ApiComment`. Note the shape shift from mock `User`
  (`id: string`, `.name`) to `ApiUser` (`id: number`, `.nickname`) — the real `/users/me`
  returns the User entity. Repoint **every** `mockData` type importer before deleting the
  file: `auth-context.ts` (imports `User`), `ReviewCard`, `CommentCard`, `CommentForm`,
  `ReviewDetailPage`. Then delete `mockData.ts`.
- **`src/hooks/useFeed.ts`** — fetch categories + reviews; hold `categoryId` + `sort`; refetch on change.
- **`src/components/FeedControls.tsx`** — category pills + Newest/Oldest toggle.
- **HomePage** — `useFeed` + `FeedControls`; loading/error/empty states.
- **ReviewCard** — switch to `ApiReview`: `user.nickname`, `category.name`, `productName`,
  `commentsCount`, `formatDate(createdAt)`; render image only if `imageUrl` present.
- **ReviewDetailPage** — `GET /reviews/:id` + `GET /reviews/:id/comments`; post comments/replies
  via `POST`; drop the fake in-file promise.
- **CreateReviewPage** — add a category `<select>` (from `GET /categories`); submit
  `POST /reviews` with the auth token; drop the `setTimeout`; redirect to the new review.
- **AppLayout** `MainSidebar` — categories from the API instead of hardcoded.

## Out of scope (YAGNI — deliberate)

No Product table · no voting (upvote/like counts static, buttons inert) · no moderation/
approval · no pagination (return all reviews) · no failure-info capture, edit, or delete
(columns exist and are nullable, populated by a future update flow) · no image upload
(`imageUrl` nullable) · no seed reviews (feed is empty until the first real review is
written — this demonstrates the real create flow; categories still seed on startup).

## Testing

- **Backend (TDD, RED→GREEN):**
  - `ReviewService`: default newest ordering, category filter applied, `sort=oldest` → ASC,
    `create` sets author + resolves category, `findOne` throws 404 when missing.
  - `CommentService`: `create` bumps `review.commentsCount`, reply re-parents to root,
    `findTree` returns roots with nested replies.
- **Frontend:** guarded by the CI lint + build gate (no FE test runner yet — tracked as its own item).
- **Manual smoke:** register → login → write a review → see it in the feed → open detail →
  comment → reply.

## Rough build order

1. Review + Comment entities → register in AppModule (schema syncs).
2. DTOs.
3. `ReviewService` (+ tests) → `CommentService` (+ tests).
4. `ReviewController` + `ReviewModule`.
5. FE `api.ts` + `types.ts`; migrate AuthContext.
6. `useFeed` + `FeedControls` + HomePage + ReviewCard.
7. ReviewDetailPage + comments wiring.
8. CreateReviewPage (category select + real submit).
9. AppLayout sidebar; delete `mockData.ts`.
