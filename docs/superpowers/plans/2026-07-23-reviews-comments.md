# Reviews + Comments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace DailyDriver's mock review/comment UI with a working, persisted, auth-guarded backend and wire all three FE pages to it.

**Architecture:** One new NestJS `ReviewModule` owning `Review` + `Comment` entities (denormalized — review carries `productName` + a `category` FK; no Product table). Reads are public, writes require the existing `JwtAuthGuard`. The FE gets a shared axios client and swaps `mockData` for live API calls.

**Tech Stack:** NestJS 11, TypeORM 0.3, PostgreSQL, class-validator, React 19, axios, react-hook-form, Tailwind.

## Global Constraints

- Reuse the existing response envelope (`ResponseInterceptor` → `{ statusCode, status, message, data }`) — FE unwraps `res.data.data`.
- Writes guarded by `JwtAuthGuard` (`be/src/auth/guards/jwt-auth.guard.ts`); reads public.
- Denormalized product: `Review.productName` (text) + `Review.category` (FK). No Product table.
- New tables created by `DB_SYNCHRONIZE=true` (dev) — no migrations in this plan.
- BE eslint: `no-explicit-any` off, `no-unsafe-*` off in `*.spec.ts`. FE eslint: strict — no `any`, no unused vars, `AuthContext.tsx` may export only the component.
- Nullable entity string columns are declared as plain `string` (match existing `user.entity.ts`).
- Commit specific files (never `git add -A`). Every task ends green (BE: build+test; FE: build+lint).
- Token in `localStorage` under key `accessToken` (existing convention).

---

## Task 1: Backend scaffolding — entities, DTOs, @CurrentUser decorator

**Files:**
- Create: `be/src/review/entities/review.entity.ts`
- Create: `be/src/review/entities/comment.entity.ts`
- Create: `be/src/review/dto/query-reviews.dto.ts`
- Create: `be/src/review/dto/create-review.dto.ts`
- Create: `be/src/review/dto/create-comment.dto.ts`
- Create: `be/src/common/decorators/current-user.decorator.ts`

**Interfaces:**
- Produces: `Review`, `Comment` entities; `QueryReviewsDto { categoryId?: number; sort: 'newest'|'oldest' }`; `CreateReviewDto { title, content, rating, productName, categoryId, purchaseDate, vendor, price? }`; `CreateCommentDto { content, parentId? }`; `@CurrentUser()` param decorator returning `User`.

- [ ] **Step 1: Create `Review` entity**

`be/src/review/entities/review.entity.ts`:
```typescript
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { Category } from '../../category/entities/category.entity';

@Entity({ name: 'reviews' })
export class Review {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 200 })
  title: string;

  @Column('text')
  content: string;

  @Column()
  rating: number;

  @Column({ default: 0 })
  upvotes: number;

  @Column({ name: 'comments_count', default: 0 })
  commentsCount: number;

  @Column({ name: 'product_name', length: 150 })
  productName: string;

  @Column({ name: 'image_url', length: 255, nullable: true })
  imageUrl: string;

  @Column({ name: 'purchase_date', length: 20 })
  purchaseDate: string;

  @Column({ length: 100 })
  vendor: string;

  @Column({ length: 50, nullable: true })
  price: string;

  @Column({ name: 'failure_date', length: 20, nullable: true })
  failureDate: string;

  @Column({ name: 'failure_details', type: 'text', nullable: true })
  failureDetails: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => User, { eager: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Category, { eager: true })
  @JoinColumn({ name: 'category_id' })
  category: Category;
}
```

- [ ] **Step 2: Create `Comment` entity**

`be/src/review/entities/comment.entity.ts`:
```typescript
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { Review } from './review.entity';

@Entity({ name: 'comments' })
export class Comment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column('text')
  content: string;

  @Column({ default: 0 })
  likes: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => Review, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'review_id' })
  review: Review;

  @ManyToOne(() => User, { eager: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Comment, (comment) => comment.replies, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'parent_id' })
  parent: Comment | null;

  @OneToMany(() => Comment, (comment) => comment.parent)
  replies: Comment[];
}
```

- [ ] **Step 3: Create the three DTOs**

`be/src/review/dto/query-reviews.dto.ts`:
```typescript
import { IsIn, IsInt, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

export class QueryReviewsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsIn(['newest', 'oldest'])
  sort: 'newest' | 'oldest' = 'newest';
}
```

`be/src/review/dto/create-review.dto.ts`:
```typescript
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateReviewDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsString()
  content: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsNotEmpty()
  @IsString()
  productName: string;

  @Type(() => Number)
  @IsInt()
  categoryId: number;

  @IsNotEmpty()
  @IsString()
  purchaseDate: string;

  @IsNotEmpty()
  @IsString()
  vendor: string;

  @IsOptional()
  @IsString()
  price?: string;
}
```

`be/src/review/dto/create-comment.dto.ts`:
```typescript
import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCommentDto {
  @IsNotEmpty()
  @IsString()
  content: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  parentId?: number;
}
```

- [ ] **Step 4: Create the `@CurrentUser` decorator**

`be/src/common/decorators/current-user.decorator.ts`:
```typescript
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { User } from '../../user/entities/user.entity';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): User => {
    const request = ctx.switchToHttp().getRequest<{ user: User }>();
    return request.user;
  },
);
```

- [ ] **Step 5: Verify it compiles**

Run: `cd be && npx tsc --noEmit`
Expected: no errors. (Entities not yet registered — that's Task 4.)

- [ ] **Step 6: Commit**

```bash
git add be/src/review/entities be/src/review/dto be/src/common/decorators
git commit -m "feat(be): add Review/Comment entities, DTOs, and CurrentUser decorator"
```

---

## Task 2: ReviewService (TDD)

**Files:**
- Create: `be/src/review/review.service.ts`
- Test: `be/src/review/review.service.spec.ts`

**Interfaces:**
- Consumes: `Review`, `Category` entities; `QueryReviewsDto`, `CreateReviewDto`; `User`.
- Produces: `ReviewService.findAll(query: QueryReviewsDto): Promise<Review[]>`, `findOne(id: number): Promise<Review>` (throws `NotFoundException`), `create(dto: CreateReviewDto, user: User): Promise<Review>` (throws `BadRequestException` on unknown category).

- [ ] **Step 1: Write the failing test**

`be/src/review/review.service.spec.ts`:
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReviewService } from './review.service';
import { Review } from './entities/review.entity';
import { Category } from '../category/entities/category.entity';

const mockQueryBuilder = {
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
};
const mockReviewRepo = {
  createQueryBuilder: jest.fn(() => mockQueryBuilder),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};
const mockCategoryRepo = { findOneBy: jest.fn() };

describe('ReviewService', () => {
  let service: ReviewService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewService,
        { provide: getRepositoryToken(Review), useValue: mockReviewRepo },
        { provide: getRepositoryToken(Category), useValue: mockCategoryRepo },
      ],
    }).compile();
    service = module.get<ReviewService>(ReviewService);
  });

  afterEach(() => jest.clearAllMocks());

  it('findAll orders newest (DESC) and skips filter by default', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([]);
    await service.findAll({ sort: 'newest' });
    expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('review.createdAt', 'DESC');
    expect(mockQueryBuilder.where).not.toHaveBeenCalled();
  });

  it('findAll filters by category when categoryId given', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([]);
    await service.findAll({ categoryId: 2, sort: 'newest' });
    expect(mockQueryBuilder.where).toHaveBeenCalledWith('category.id = :categoryId', {
      categoryId: 2,
    });
  });

  it('findAll orders ASC when sort=oldest', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([]);
    await service.findAll({ sort: 'oldest' });
    expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('review.createdAt', 'ASC');
  });

  it('findOne throws NotFound when missing', async () => {
    mockReviewRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne(99)).rejects.toThrow(NotFoundException);
  });

  it('create throws BadRequest when category does not exist', async () => {
    mockCategoryRepo.findOneBy.mockResolvedValue(null);
    await expect(
      service.create({ categoryId: 5 } as any, { id: 1 } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('create saves the review with author + category', async () => {
    const category = { id: 2, name: 'Keyboard' };
    const user = { id: 1 };
    mockCategoryRepo.findOneBy.mockResolvedValue(category);
    mockReviewRepo.create.mockImplementation((d) => d);
    mockReviewRepo.save.mockImplementation((d) => Promise.resolve({ id: 10, ...d }));
    const dto = {
      title: 'T', content: 'C', rating: 5, productName: 'P',
      categoryId: 2, purchaseDate: '01/01/2024', vendor: 'V',
    };
    const result = await service.create(dto as any, user as any);
    expect(mockReviewRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ user, category, title: 'T' }),
    );
    expect(result).toEqual(expect.objectContaining({ id: 10 }));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd be && npx jest review.service.spec.ts --no-coverage`
Expected: FAIL — cannot find `./review.service`.

- [ ] **Step 3: Implement `ReviewService`**

`be/src/review/review.service.ts`:
```typescript
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from './entities/review.entity';
import { Category } from '../category/entities/category.entity';
import { User } from '../user/entities/user.entity';
import { QueryReviewsDto } from './dto/query-reviews.dto';
import { CreateReviewDto } from './dto/create-review.dto';

@Injectable()
export class ReviewService {
  constructor(
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  findAll(query: QueryReviewsDto): Promise<Review[]> {
    const { categoryId, sort = 'newest' } = query;
    const qb = this.reviewRepository
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.user', 'user')
      .leftJoinAndSelect('review.category', 'category');

    if (categoryId) {
      qb.where('category.id = :categoryId', { categoryId });
    }

    qb.orderBy('review.createdAt', sort === 'oldest' ? 'ASC' : 'DESC');
    return qb.getMany();
  }

  async findOne(id: number): Promise<Review> {
    const review = await this.reviewRepository.findOne({ where: { id } });
    if (!review) {
      throw new NotFoundException(`Review with ID "${id}" not found.`);
    }
    return review;
  }

  async create(dto: CreateReviewDto, user: User): Promise<Review> {
    const category = await this.categoryRepository.findOneBy({
      id: dto.categoryId,
    });
    if (!category) {
      throw new BadRequestException(
        `Category "${dto.categoryId}" does not exist.`,
      );
    }
    const review = this.reviewRepository.create({
      title: dto.title,
      content: dto.content,
      rating: dto.rating,
      productName: dto.productName,
      purchaseDate: dto.purchaseDate,
      vendor: dto.vendor,
      price: dto.price,
      user,
      category,
    });
    return this.reviewRepository.save(review);
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd be && npx jest review.service.spec.ts --no-coverage`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add be/src/review/review.service.ts be/src/review/review.service.spec.ts
git commit -m "feat(be): ReviewService with filter/sort, findOne, create"
```

---

## Task 3: CommentService (TDD)

**Files:**
- Create: `be/src/review/comment.service.ts`
- Test: `be/src/review/comment.service.spec.ts`

**Interfaces:**
- Consumes: `Comment`, `Review` entities; `CreateCommentDto`; `User`.
- Produces: `CommentService.findTree(reviewId: number): Promise<Comment[]>` (root comments, each with `replies`), `create(reviewId: number, dto: CreateCommentDto, user: User): Promise<Comment>` (bumps `review.commentsCount` atomically; re-parents replies to root; `BadRequestException` if `parentId` is from another review).

- [ ] **Step 1: Write the failing test**

`be/src/review/comment.service.spec.ts`:
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CommentService } from './comment.service';
import { Comment } from './entities/comment.entity';
import { Review } from './entities/review.entity';

const mockCommentRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};
const mockReviewRepo = { findOneBy: jest.fn(), increment: jest.fn() };

describe('CommentService', () => {
  let service: CommentService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentService,
        { provide: getRepositoryToken(Comment), useValue: mockCommentRepo },
        { provide: getRepositoryToken(Review), useValue: mockReviewRepo },
      ],
    }).compile();
    service = module.get<CommentService>(CommentService);
  });

  afterEach(() => jest.clearAllMocks());

  it('create throws NotFound when the review is missing', async () => {
    mockReviewRepo.findOneBy.mockResolvedValue(null);
    await expect(
      service.create(1, { content: 'hi' }, { id: 2 } as any),
    ).rejects.toThrow(NotFoundException);
  });

  it('create bumps commentsCount atomically', async () => {
    mockReviewRepo.findOneBy.mockResolvedValue({ id: 1 });
    mockCommentRepo.create.mockImplementation((d) => d);
    mockCommentRepo.save.mockResolvedValue({ id: 5 });
    await service.create(1, { content: 'hi' }, { id: 2 } as any);
    expect(mockReviewRepo.increment).toHaveBeenCalledWith(
      { id: 1 },
      'commentsCount',
      1,
    );
  });

  it('create re-parents a reply-to-a-reply onto the root comment', async () => {
    mockReviewRepo.findOneBy.mockResolvedValue({ id: 1 });
    const root = { id: 10, parent: null };
    const reply = { id: 11, review: { id: 1 }, parent: root };
    mockCommentRepo.findOne.mockResolvedValue(reply);
    mockCommentRepo.create.mockImplementation((d) => d);
    mockCommentRepo.save.mockImplementation((d) => Promise.resolve(d));
    await service.create(1, { content: 'x', parentId: 11 }, { id: 2 } as any);
    expect(mockCommentRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ parent: root }),
    );
  });

  it('create rejects a parentId from a different review', async () => {
    mockReviewRepo.findOneBy.mockResolvedValue({ id: 1 });
    mockCommentRepo.findOne.mockResolvedValue({
      id: 9,
      review: { id: 2 },
      parent: null,
    });
    await expect(
      service.create(1, { content: 'x', parentId: 9 }, { id: 2 } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('findTree queries root comments of the review with replies', async () => {
    mockCommentRepo.find.mockResolvedValue([]);
    await service.findTree(1);
    const arg = mockCommentRepo.find.mock.calls[0][0];
    expect(arg.where.review).toEqual({ id: 1 });
    expect(arg.relations).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd be && npx jest comment.service.spec.ts --no-coverage`
Expected: FAIL — cannot find `./comment.service`.

- [ ] **Step 3: Implement `CommentService`**

`be/src/review/comment.service.ts`:
```typescript
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Comment } from './entities/comment.entity';
import { Review } from './entities/review.entity';
import { User } from '../user/entities/user.entity';
import { CreateCommentDto } from './dto/create-comment.dto';

@Injectable()
export class CommentService {
  constructor(
    @InjectRepository(Comment)
    private readonly commentRepository: Repository<Comment>,
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,
  ) {}

  findTree(reviewId: number): Promise<Comment[]> {
    return this.commentRepository.find({
      where: { review: { id: reviewId }, parent: IsNull() },
      relations: { replies: { user: true } },
      order: { createdAt: 'ASC' },
    });
  }

  async create(
    reviewId: number,
    dto: CreateCommentDto,
    user: User,
  ): Promise<Comment> {
    const review = await this.reviewRepository.findOneBy({ id: reviewId });
    if (!review) {
      throw new NotFoundException(`Review with ID "${reviewId}" not found.`);
    }

    let parent: Comment | null = null;
    if (dto.parentId) {
      const found = await this.commentRepository.findOne({
        where: { id: dto.parentId },
        relations: { review: true, parent: true },
      });
      if (!found) {
        throw new BadRequestException(
          `Parent comment "${dto.parentId}" not found.`,
        );
      }
      if (found.review.id !== reviewId) {
        throw new BadRequestException(
          'Parent comment belongs to a different review.',
        );
      }
      parent = found.parent ?? found; // single-level: attach to the root
    }

    const comment = this.commentRepository.create({
      content: dto.content,
      user,
      review,
      parent,
    });
    const saved = await this.commentRepository.save(comment);
    await this.reviewRepository.increment({ id: reviewId }, 'commentsCount', 1);
    return saved;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd be && npx jest comment.service.spec.ts --no-coverage`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add be/src/review/comment.service.ts be/src/review/comment.service.spec.ts
git commit -m "feat(be): CommentService with tree read, create, count bump, re-parenting"
```

---

## Task 4: ReviewController + ReviewModule + register in AppModule

**Files:**
- Create: `be/src/review/review.controller.ts`
- Create: `be/src/review/review.module.ts`
- Modify: `be/src/app.module.ts`
- Modify: `be/src/main.ts` (enable DTO transform)

**Interfaces:**
- Consumes: `ReviewService`, `CommentService`, DTOs, `JwtAuthGuard`, `@CurrentUser`.
- Produces: HTTP routes `GET /reviews`, `GET /reviews/:id`, `POST /reviews`, `GET /reviews/:id/comments`, `POST /reviews/:id/comments`.

- [ ] **Step 1: Create `ReviewController`**

`be/src/review/review.controller.ts`:
```typescript
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ReviewService } from './review.service';
import { CommentService } from './comment.service';
import { QueryReviewsDto } from './dto/query-reviews.dto';
import { CreateReviewDto } from './dto/create-review.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../user/entities/user.entity';

@Controller('reviews')
export class ReviewController {
  constructor(
    private readonly reviewService: ReviewService,
    private readonly commentService: CommentService,
  ) {}

  @Get()
  findAll(@Query() query: QueryReviewsDto) {
    return this.reviewService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reviewService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: CreateReviewDto, @CurrentUser() user: User) {
    return this.reviewService.create(dto, user);
  }

  @Get(':id/comments')
  findComments(@Param('id', ParseIntPipe) id: number) {
    return this.commentService.findTree(id);
  }

  @Post(':id/comments')
  @UseGuards(JwtAuthGuard)
  addComment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: User,
  ) {
    return this.commentService.create(id, dto, user);
  }
}
```

- [ ] **Step 2: Create `ReviewModule`**

`be/src/review/review.module.ts`:
```typescript
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Review } from './entities/review.entity';
import { Comment } from './entities/comment.entity';
import { Category } from '../category/entities/category.entity';
import { ReviewService } from './review.service';
import { CommentService } from './comment.service';
import { ReviewController } from './review.controller';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [TypeOrmModule.forFeature([Review, Comment, Category]), AuthModule],
  controllers: [ReviewController],
  providers: [ReviewService, CommentService],
})
export class ReviewModule {}
```

- [ ] **Step 3: Register in `AppModule`**

In `be/src/app.module.ts`, add imports near the other feature imports:
```typescript
import { ReviewModule } from './review/review.module';
import { Review } from './review/entities/review.entity';
import { Comment } from './review/entities/comment.entity';
```

Update the TypeORM `entities` array (currently `[User, Role, Permission, Category]`):
```typescript
        entities: [User, Role, Permission, Category, Review, Comment],
```

Add `ReviewModule` to the `@Module` `imports` array (after `CategoryModule`):
```typescript
    CategoryModule,
    ReviewModule,
```

- [ ] **Step 4: Enable DTO transform in the global ValidationPipe**

`QueryReviewsDto` uses `@Type(() => Number)` to coerce the `categoryId` **query string** to a number. That only runs when the pipe transforms. In `be/src/main.ts`, change:
```typescript
  app.useGlobalPipes(new ValidationPipe());
```
to:
```typescript
  app.useGlobalPipes(new ValidationPipe({ transform: true }));
```
(Safe for the existing string-only DTOs — transform leaves strings as strings.)

- [ ] **Step 5: Build + run the full backend test suite**

Run: `cd be && npm run build && npm run lint && npm test`
Expected: build clean, lint clean, all tests pass (app.controller + category + review + comment specs).

- [ ] **Step 6: Manual smoke (requires a running Postgres + `.env`)**

```bash
cd be && npm run start:dev
# in another shell:
curl "http://localhost:3000/reviews?sort=newest"      # -> {"data":[],...}
curl "http://localhost:3000/reviews/1"                 # -> 404 envelope
curl -X POST http://localhost:3000/reviews             # -> 401 (no token)
```
Expected: server boots, `reviews`/`comments` tables created by synchronize, endpoints respond.

- [ ] **Step 7: Commit**

```bash
git add be/src/review/review.controller.ts be/src/review/review.module.ts be/src/app.module.ts be/src/main.ts
git commit -m "feat(be): wire ReviewController + ReviewModule; enable DTO transform"
```

---

## Task 5: Frontend API client + types + AuthContext migration (closes A4)

**Files:**
- Create: `fe/src/lib/api.ts`
- Create: `fe/src/lib/types.ts`
- Modify: `fe/src/context/auth-context.ts`
- Modify: `fe/src/context/AuthContext.tsx`

**Interfaces:**
- Produces: default-exported `api` axios instance; `ApiUser`, `ApiCategory`, `ApiReview`, `ApiComment` types. `AuthContextType.user` becomes `ApiUser | null`.

- [ ] **Step 1: Create the shared API client**

`fe/src/lib/api.ts`:
```typescript
import axios from 'axios';

const api = axios.create({ baseURL: 'http://localhost:3000' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
```

- [ ] **Step 2: Create the API types**

`fe/src/lib/types.ts`:
```typescript
export interface ApiUser {
  id: number;
  username: string;
  nickname: string;
  avatar: string;
}

export interface ApiCategory {
  id: number;
  name: string;
  slug: string;
}

export interface ApiReview {
  id: number;
  title: string;
  content: string;
  rating: number;
  upvotes: number;
  commentsCount: number;
  productName: string;
  imageUrl?: string;
  purchaseDate: string;
  vendor: string;
  price?: string;
  failureDate?: string;
  failureDetails?: string;
  createdAt: string;
  user: ApiUser;
  category: ApiCategory;
}

export interface ApiComment {
  id: number;
  content: string;
  likes: number;
  createdAt: string;
  user: ApiUser;
  replies?: ApiComment[];
}
```

- [ ] **Step 3: Repoint `auth-context.ts` to `ApiUser`**

Replace the whole file `fe/src/context/auth-context.ts`:
```typescript
import { createContext, useContext } from 'react';
import type { ApiUser } from '../lib/types';

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthContextType {
  user: ApiUser | null;
  isLoggedIn: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
```

- [ ] **Step 4: Migrate `AuthContext.tsx` onto the shared client**

Replace the whole file `fe/src/context/AuthContext.tsx`:
```tsx
import { useState, type ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { AuthContext, type LoginCredentials } from './auth-context';
import type { ApiUser } from '../lib/types';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const loadUser = async () => {
      const token = localStorage.getItem('accessToken');
      if (token) {
        try {
          const res = await api.get<{ data: ApiUser }>('/users/me');
          setUser(res.data.data);
        } catch {
          localStorage.removeItem('accessToken');
        }
      }
      setIsLoading(false);
    };
    void loadUser();
  }, []);

  const login = async (credentials: LoginCredentials) => {
    const res = await api.post<{ data: { accessToken: string } }>(
      '/auth/login',
      credentials,
    );
    localStorage.setItem('accessToken', res.data.data.accessToken);
    const me = await api.get<{ data: ApiUser }>('/users/me');
    setUser(me.data.data);
    navigate('/');
  };

  const logout = () => {
    localStorage.removeItem('accessToken');
    setUser(null);
    navigate('/');
  };

  const value = { user, isLoggedIn: !!user, isLoading, login, logout };

  if (isLoading) {
    return <div>Loading Application...</div>;
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
```

- [ ] **Step 5: Verify build + lint**

Run: `cd fe && npm run build && npm run lint`
Expected: no errors. (Login still works: token key `accessToken`, interceptor attaches it.)

- [ ] **Step 6: Commit**

```bash
git add fe/src/lib/api.ts fe/src/lib/types.ts fe/src/context/auth-context.ts fe/src/context/AuthContext.tsx
git commit -m "feat(fe): shared api client + API types; migrate AuthContext (closes A4)"
```

---

## Task 6: Home feed — useFeed, FeedControls, HomePage, ReviewCard

**Files:**
- Create: `fe/src/hooks/useFeed.ts`
- Create: `fe/src/components/FeedControls.tsx`
- Modify: `fe/src/pages/HomePage.tsx` (full replace)
- Modify: `fe/src/components/ReviewCard.tsx` (full replace)

**Interfaces:**
- Consumes: `api`, `ApiCategory`, `ApiReview`.
- Produces: `useFeed()` returning `{ categories, reviews, categoryId, setCategoryId, sort, setSort, loading, error }`; `FeedControls` component; `ReviewCard` typed on `ApiReview`.

- [ ] **Step 1: Create `useFeed`**

`fe/src/hooks/useFeed.ts`:
```typescript
import { useState, useEffect } from 'react';
import api from '../lib/api';
import type { ApiCategory, ApiReview } from '../lib/types';

export function useFeed() {
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [reviews, setReviews] = useState<ApiReview[]>([]);
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ data: ApiCategory[] }>('/categories')
      .then((r) => setCategories(r.data.data))
      .catch(() => setError('Failed to load categories'));
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const params: Record<string, string | number> = { sort };
    if (categoryId) params.categoryId = categoryId;
    api
      .get<{ data: ApiReview[] }>('/reviews', { params })
      .then((r) => setReviews(r.data.data))
      .catch(() => setError('Failed to load reviews'))
      .finally(() => setLoading(false));
  }, [categoryId, sort]);

  return { categories, reviews, categoryId, setCategoryId, sort, setSort, loading, error };
}
```

- [ ] **Step 2: Create `FeedControls`**

`fe/src/components/FeedControls.tsx`:
```tsx
import type { ApiCategory } from '../lib/types';

interface FeedControlsProps {
  categories: ApiCategory[];
  selectedCategoryId: number | undefined;
  onCategoryChange: (id: number | undefined) => void;
  sort: 'newest' | 'oldest';
  onSortChange: (sort: 'newest' | 'oldest') => void;
}

export default function FeedControls({
  categories,
  selectedCategoryId,
  onCategoryChange,
  sort,
  onSortChange,
}: FeedControlsProps) {
  return (
    <div className="flex flex-col gap-3 mb-4">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => onCategoryChange(undefined)}
          className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
            !selectedCategoryId
              ? 'bg-indigo-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          All
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => onCategoryChange(cat.id)}
            className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
              selectedCategoryId === cat.id
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-gray-400">Sort:</span>
        <button
          onClick={() => onSortChange('newest')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            sort === 'newest' ? 'bg-gray-600 text-white' : 'text-gray-400 hover:bg-gray-700'
          }`}
        >
          Newest
        </button>
        <button
          onClick={() => onSortChange('oldest')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            sort === 'oldest' ? 'bg-gray-600 text-white' : 'text-gray-400 hover:bg-gray-700'
          }`}
        >
          Oldest
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Replace `ReviewCard.tsx` (typed on `ApiReview`)**

`fe/src/components/ReviewCard.tsx` — full replace:
```tsx
import { motion } from "framer-motion";
import {
  ArrowBigUp,
  ArrowBigDown,
  MessageSquare,
  Bookmark,
  MoreHorizontal,
  Store,
  CalendarDays,
  Tag,
  AlertTriangle,
} from "lucide-react";
import type { ApiReview } from "../lib/types";

interface ReviewCardProps {
  review: ApiReview;
}

const StarRating = ({ rating }: { rating: number }) => (
  <div className="flex items-center">
    {[...Array(5)].map((_, i) => (
      <svg
        key={i}
        className={`w-4 h-4 ${i < rating ? "text-yellow-400" : "text-gray-600"}`}
        fill="currentColor"
        viewBox="0 0 20 20"
      >
        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.957a1 1 0 00.95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.368 2.448a1 1 0 00-.364 1.118l1.287 3.957c.3.921-.755 1.688-1.539 1.118l-3.368-2.448a1 1 0 00-1.176 0l-3.368 2.448c-.783.57-1.838-.197-1.539-1.118l1.287-3.957a1 1 0 00-.364-1.118L2.05 9.384c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 00.95-.69L9.049 2.927z" />
      </svg>
    ))}
  </div>
);

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

export default function ReviewCard({ review }: ReviewCardProps) {
  return (
    <motion.div
      className="flex bg-gray-900 border border-gray-700 rounded-md hover:border-gray-500 transition-colors cursor-pointer"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      <div className="flex flex-col items-center w-10 bg-gray-800/40 p-2 rounded-l-md">
        <button className="text-gray-400 hover:text-indigo-500">
          <ArrowBigUp size={22} />
        </button>
        <span className="text-xs font-bold my-1 text-white">{review.upvotes}</span>
        <button className="text-gray-400 hover:text-red-500">
          <ArrowBigDown size={22} />
        </button>
      </div>

      <div className="flex-grow p-4">
        <div className="flex items-center text-xs text-gray-400 mb-2">
          <img
            src={review.user.avatar}
            alt={review.user.nickname}
            className="w-5 h-5 rounded-full mr-2"
          />
          <span className="font-bold text-white hover:underline">
            c/{review.category.name}
          </span>
          <span className="mx-1">•</span>
          <span>
            Đăng bởi <span className="hover:underline">{review.user.username}</span>
          </span>
          <span className="mx-1">•</span>
          <span>{formatDate(review.createdAt)}</span>
        </div>

        <h2 className="text-lg font-bold text-white mb-1">{review.title}</h2>
        <StarRating rating={review.rating} />

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 mt-2 border-t border-gray-800 pt-2">
          <div className="flex items-center gap-1">
            <CalendarDays size={14} /> <span>Mua ngày: {review.purchaseDate}</span>
          </div>
          <div className="flex items-center gap-1">
            <Store size={14} /> <span>Tại: {review.vendor}</span>
          </div>
          {review.price && (
            <div className="flex items-center gap-1">
              <Tag size={14} /> <span>Giá: {review.price}</span>
            </div>
          )}
        </div>

        <div className="mt-3">
          <p className="text-sm text-gray-300 line-clamp-3">{review.content}</p>
        </div>

        {review.failureDate && review.failureDetails && (
          <div className="mt-3 p-3 rounded-md bg-red-900/30 border border-red-800/50">
            <div className="flex items-center gap-2 text-sm font-bold text-red-400 mb-2">
              <AlertTriangle size={16} />
              <span>Cập nhật: Sản phẩm đã hỏng</span>
            </div>
            <div className="text-xs text-gray-400 mb-1">
              Ngày hỏng: {review.failureDate}
            </div>
            <p className="text-sm text-red-300/90">{review.failureDetails}</p>
          </div>
        )}

        {review.imageUrl && (
          <div className="mt-3">
            <img
              src={review.imageUrl}
              alt={review.productName}
              className="max-h-96 w-auto rounded-md"
            />
          </div>
        )}

        <div className="flex items-center gap-4 text-sm font-semibold text-gray-400 mt-3 border-t border-gray-800 pt-2">
          <button className="flex items-center gap-1.5 p-2 -ml-2 rounded-md hover:bg-gray-700">
            <MessageSquare size={16} />
            <span>{review.commentsCount} Comments</span>
          </button>
          <button className="flex items-center gap-1.5 p-2 rounded-md hover:bg-gray-700">
            <Bookmark size={16} />
            <span>Save</span>
          </button>
          <button className="p-2 rounded-md hover:bg-gray-700">
            <MoreHorizontal size={16} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
```

- [ ] **Step 4: Replace `HomePage.tsx`**

`fe/src/pages/HomePage.tsx` — full replace:
```tsx
import { Link } from "react-router-dom";
import ReviewCard from "../components/ReviewCard";
import FeedControls from "../components/FeedControls";
import { useFeed } from "../hooks/useFeed";
import {
  MainSidebar,
  CategoryInfoSidebar,
} from "../components/layout/AppLayout";

export default function HomePage() {
  const {
    categories,
    reviews,
    categoryId,
    setCategoryId,
    sort,
    setSort,
    loading,
    error,
  } = useFeed();

  return (
    <div className="min-h-screen bg-gray-900 text-white flex justify-center">
      <div className="flex w-full max-w-screen-2xl">
        <MainSidebar />
        <main className="flex-1 max-w-2xl mx-auto p-4">
          <FeedControls
            categories={categories}
            selectedCategoryId={categoryId}
            onCategoryChange={setCategoryId}
            sort={sort}
            onSortChange={setSort}
          />
          {error && <p className="text-red-400 text-sm mb-4">{error}</p>}
          {loading ? (
            <p className="text-gray-400 text-sm">Loading...</p>
          ) : (
            <div className="space-y-4">
              {reviews.length === 0 && (
                <p className="text-gray-500 text-sm">No reviews yet.</p>
              )}
              {reviews.map((review) => (
                <Link key={review.id} to={`/review/${review.id}`} className="block">
                  <ReviewCard review={review} />
                </Link>
              ))}
            </div>
          )}
        </main>
        <CategoryInfoSidebar />
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Verify build + lint**

Run: `cd fe && npm run build && npm run lint`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add fe/src/hooks/useFeed.ts fe/src/components/FeedControls.tsx fe/src/pages/HomePage.tsx fe/src/components/ReviewCard.tsx
git commit -m "feat(fe): live home feed (useFeed + FeedControls) on ApiReview"
```

---

## Task 7: ReviewDetailPage + CommentCard on live data

**Files:**
- Modify: `fe/src/pages/ReviewDetailPage.tsx` (full replace)
- Modify: `fe/src/components/CommentCard.tsx` (type + field migration)

**Interfaces:**
- Consumes: `api`, `ApiReview`, `ApiComment`; `useAuth`; `ReviewCard`, `CommentCard`, `CommentForm`.

- [ ] **Step 1: Replace `ReviewDetailPage.tsx`**

`fe/src/pages/ReviewDetailPage.tsx` — full replace:
```tsx
import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { useAuth } from "../context/auth-context";
import api from "../lib/api";
import type { ApiReview, ApiComment } from "../lib/types";
import ReviewCard from "../components/ReviewCard";
import CommentCard from "../components/CommentCard";
import CommentForm from "../components/CommentForm";
import {
  MainSidebar,
  CategoryInfoSidebar,
} from "../components/layout/AppLayout";

export default function ReviewDetailPage() {
  const { reviewId } = useParams();
  const { isLoggedIn } = useAuth();

  const [review, setReview] = useState<ApiReview | null>(null);
  const [comments, setComments] = useState<ApiComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!reviewId) return;
    setLoading(true);
    Promise.all([
      api.get<{ data: ApiReview }>(`/reviews/${reviewId}`),
      api.get<{ data: ApiComment[] }>(`/reviews/${reviewId}/comments`),
    ])
      .then(([r, c]) => {
        setReview(r.data.data);
        setComments(c.data.data);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [reviewId]);

  const postComment = async (content: string, parentId?: number) => {
    const res = await api.post<{ data: ApiComment }>(
      `/reviews/${reviewId}/comments`,
      { content, parentId },
    );
    return res.data.data;
  };

  const handleAddComment = async (content: string) => {
    const created = await postComment(content);
    setComments((prev) => [...prev, { ...created, replies: [] }]);
  };

  const handleAddReply = async (content: string, rootCommentId: number) => {
    const created = await postComment(content, rootCommentId);
    setComments((prev) =>
      prev.map((c) =>
        c.id === rootCommentId
          ? { ...c, replies: [...(c.replies ?? []), created] }
          : c,
      ),
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex justify-center items-center">
        <p>Loading...</p>
      </div>
    );
  }

  if (notFound || !review) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex justify-center items-center">
        <p>Review not found!</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white flex justify-center">
      <div className="flex w-full max-w-screen-2xl">
        <MainSidebar />
        <main className="flex-1 max-w-2xl mx-auto p-4">
          <ReviewCard review={review} />

          <div className="mt-4 border-t border-gray-700 pt-4">
            <h3 className="font-bold text-lg text-white mb-2">
              {review.commentsCount} Bình luận
            </h3>
            {isLoggedIn ? (
              <CommentForm
                onSubmit={handleAddComment}
                submitLabel="Bình luận"
                placeholder="Viết bình luận của bạn..."
              />
            ) : (
              <div className="text-center bg-gray-800 p-4 rounded-md text-gray-400">
                <Link
                  to="/login"
                  className="font-bold text-indigo-400 hover:underline"
                >
                  Đăng nhập
                </Link>{" "}
                để tham gia thảo luận.
              </div>
            )}
          </div>

          <div className="mt-6 space-y-5">
            {comments.map((comment) => (
              <CommentCard
                key={comment.id}
                comment={comment}
                ownerId={review.user.id}
                onAddReply={handleAddReply}
                rootCommentId={comment.id}
              />
            ))}
          </div>
        </main>
        <CategoryInfoSidebar />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Migrate `CommentCard.tsx` to `ApiComment`**

In `fe/src/components/CommentCard.tsx` apply these exact changes:

Replace the import + props type:
```tsx
import type { Comment } from "../lib/mockData";
```
```tsx
import type { ApiComment } from "../lib/types";
```
```tsx
interface CommentCardProps {
  comment: Comment;
  ownerId: string;
  onAddReply: (content: string, rootCommentId: string) => void;
  rootCommentId: string;
}
```
becomes:
```tsx
interface CommentCardProps {
  comment: ApiComment;
  ownerId: number;
  onAddReply: (content: string, rootCommentId: number) => void;
  rootCommentId: number;
}
```

Then update **all three** `comment.user.name` references to `comment.user.nickname` — the avatar `alt`, the display-name span, and the reply-form `placeholder={\`Trả lời ${comment.user.name}...\`}`. Leave `comment.user.username`, `comment.user.avatar`, `comment.content`, `comment.createdAt`, `comment.likes`, and `comment.replies` as-is — those field names are unchanged in `ApiComment`.

- [ ] **Step 3: Verify build + lint**

Run: `cd fe && npm run build && npm run lint`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add fe/src/pages/ReviewDetailPage.tsx fe/src/components/CommentCard.tsx
git commit -m "feat(fe): live review detail + comments/replies via API"
```

---

## Task 8: CreateReviewPage — category select + real POST

**Files:**
- Modify: `fe/src/pages/CreateReviewPage.tsx` (full replace)

**Interfaces:**
- Consumes: `api`, `ApiCategory`; `react-hook-form`; `getApiErrorMessage` (`fe/src/lib/http.ts`).

- [ ] **Step 1: Replace `CreateReviewPage.tsx`**

`fe/src/pages/CreateReviewPage.tsx` — full replace:
```tsx
import { useForm, type SubmitHandler } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  MainSidebar,
  CategoryInfoSidebar,
} from "../components/layout/AppLayout";
import api from "../lib/api";
import { getApiErrorMessage } from "../lib/http";
import type { ApiCategory, ApiReview } from "../lib/types";

type FormInputs = {
  productName: string;
  title: string;
  content: string;
  rating: number;
  categoryId: number;
  purchaseDate: string;
  vendor: string;
  price?: string;
};

export default function CreateReviewPage() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormInputs>();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [categories, setCategories] = useState<ApiCategory[]>([]);

  useEffect(() => {
    api
      .get<{ data: ApiCategory[] }>("/categories")
      .then((r) => setCategories(r.data.data))
      .catch(() => setApiError("Failed to load categories"));
  }, []);

  const onSubmit: SubmitHandler<FormInputs> = async (data) => {
    setIsSubmitting(true);
    setApiError(null);
    try {
      const res = await api.post<{ data: ApiReview }>("/reviews", data);
      navigate(`/review/${res.data.data.id}`);
    } catch (error) {
      setApiError(getApiErrorMessage(error, "Failed to submit review."));
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white flex justify-center">
      <div className="flex w-full max-w-screen-2xl">
        <MainSidebar />
        <main className="flex-1 max-w-2xl mx-auto p-4">
          <h1 className="text-2xl font-bold mb-6">Tạo bài đánh giá mới</h1>
          {apiError && (
            <div className="bg-red-900/50 border border-red-700 text-red-300 p-3 rounded-md mb-4 text-sm">
              {apiError}
            </div>
          )}
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-6 bg-gray-800 p-6 rounded-lg"
          >
            <div>
              <label htmlFor="productName" className="block text-sm font-medium text-gray-300">
                Tên sản phẩm *
              </label>
              <input
                {...register("productName", { required: "Tên sản phẩm là bắt buộc" })}
                id="productName"
                className="mt-1 block w-full bg-gray-700 border-gray-600 rounded-md shadow-sm p-2"
              />
              {errors.productName && (
                <p className="text-red-500 text-xs mt-1">{errors.productName.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="categoryId" className="block text-sm font-medium text-gray-300">
                Danh mục *
              </label>
              <select
                {...register("categoryId", {
                  required: "Vui lòng chọn danh mục",
                  valueAsNumber: true,
                })}
                id="categoryId"
                defaultValue=""
                className="mt-1 block w-full bg-gray-700 border-gray-600 rounded-md shadow-sm p-2"
              >
                <option value="" disabled>
                  -- Chọn danh mục --
                </option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {errors.categoryId && (
                <p className="text-red-500 text-xs mt-1">{errors.categoryId.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="title" className="block text-sm font-medium text-gray-300">
                Tiêu đề bài viết *
              </label>
              <input
                {...register("title", { required: "Tiêu đề là bắt buộc" })}
                id="title"
                className="mt-1 block w-full bg-gray-700 border-gray-600 rounded-md shadow-sm p-2"
              />
              {errors.title && (
                <p className="text-red-500 text-xs mt-1">{errors.title.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="content" className="block text-sm font-medium text-gray-300">
                Nội dung đánh giá *
              </label>
              <textarea
                {...register("content", { required: "Nội dung là bắt buộc" })}
                id="content"
                rows={6}
                className="mt-1 block w-full bg-gray-700 border-gray-600 rounded-md shadow-sm p-2"
              />
              {errors.content && (
                <p className="text-red-500 text-xs mt-1">{errors.content.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label htmlFor="rating" className="block text-sm font-medium text-gray-300">
                  Đánh giá (1-5 sao) *
                </label>
                <input
                  type="number"
                  {...register("rating", {
                    required: "Vui lòng cho điểm",
                    valueAsNumber: true,
                    min: { value: 1, message: "Điểm phải từ 1-5" },
                    max: { value: 5, message: "Điểm phải từ 1-5" },
                  })}
                  id="rating"
                  className="mt-1 block w-full bg-gray-700 border-gray-600 rounded-md shadow-sm p-2"
                />
                {errors.rating && (
                  <p className="text-red-500 text-xs mt-1">{errors.rating.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="purchaseDate" className="block text-sm font-medium text-gray-300">
                  Ngày mua *
                </label>
                <input
                  type="date"
                  {...register("purchaseDate", { required: "Vui lòng chọn ngày mua" })}
                  id="purchaseDate"
                  className="mt-1 block w-full bg-gray-700 border-gray-600 rounded-md shadow-sm p-2"
                />
                {errors.purchaseDate && (
                  <p className="text-red-500 text-xs mt-1">{errors.purchaseDate.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="vendor" className="block text-sm font-medium text-gray-300">
                  Nơi mua *
                </label>
                <input
                  {...register("vendor", { required: "Vui lòng điền nơi mua" })}
                  id="vendor"
                  className="mt-1 block w-full bg-gray-700 border-gray-600 rounded-md shadow-sm p-2"
                />
                {errors.vendor && (
                  <p className="text-red-500 text-xs mt-1">{errors.vendor.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="price" className="block text-sm font-medium text-gray-300">
                  Giá (Để trống nếu muốn ẩn)
                </label>
                <input
                  {...register("price")}
                  id="price"
                  className="mt-1 block w-full bg-gray-700 border-gray-600 rounded-md shadow-sm p-2"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 rounded-full text-sm disabled:bg-gray-500"
            >
              {isSubmitting ? "Đang gửi..." : "Gửi bài đánh giá"}
            </button>
          </form>
        </main>
        <CategoryInfoSidebar />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify build + lint**

Run: `cd fe && npm run build && npm run lint`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add fe/src/pages/CreateReviewPage.tsx
git commit -m "feat(fe): CreateReviewPage posts to the real API with a category select"
```

---

## Task 9: Sidebar categories from API + delete mockData

**Files:**
- Modify: `fe/src/components/layout/AppLayout.tsx` (MainSidebar categories)
- Delete: `fe/src/lib/mockData.ts`

**Interfaces:**
- Consumes: `api`, `ApiCategory`.

- [ ] **Step 1: Update `MainSidebar` in `AppLayout.tsx`**

Change the top imports of `fe/src/components/layout/AppLayout.tsx`:
```tsx
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { Home, Compass, Tv, Keyboard, Mouse, Headphones, LogOut } from 'lucide-react';
```
to:
```tsx
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { Home, Compass, LogOut } from 'lucide-react';
import api from '../../lib/api';
import type { ApiCategory } from '../../lib/types';
```

Inside `MainSidebar`, replace the hardcoded array:
```tsx
  const categories = [
    { name: 'Monitors', icon: <Tv size={20}/>, link: '/c/monitors' },
    { name: 'Keyboards', icon: <Keyboard size={20}/>, link: '/c/keyboards' },
    { name: 'Mice', icon: <Mouse size={20}/>, link: '/c/mice' },
    { name: 'Headphones', icon: <Headphones size={20}/>, link: '/c/headphones' }
  ];
```
with:
```tsx
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  useEffect(() => {
    api
      .get<{ data: ApiCategory[] }>('/categories')
      .then((r) => setCategories(r.data.data))
      .catch(() => setCategories([]));
  }, []);
```

Replace the category nav rendering block:
```tsx
        {categories.map(cat => (
          <a key={cat.name} href={cat.link} className="flex items-center gap-3 p-2 rounded-md hover:bg-gray-700">
            {cat.icon} {cat.name}
          </a>
        ))}
```
with:
```tsx
        {categories.map((cat) => (
          <Link
            key={cat.id}
            to={`/c/${cat.slug}`}
            className="flex items-center gap-3 p-2 rounded-md hover:bg-gray-700"
          >
            {cat.name}
          </Link>
        ))}
```

Finally, in the same file's `MainSidebar` **user-profile block** (the logged-in `<img ... />` + name), `user` is now `ApiUser` which has no `.name`. Change both references from `.name` to `.nickname`:
```tsx
            <img src={user?.avatar} alt={user?.name} className="w-9 h-9 rounded-full" />
```
```tsx
              <p className="font-semibold text-sm text-white truncate">{user?.name}</p>
```
become:
```tsx
            <img src={user?.avatar} alt={user?.nickname} className="w-9 h-9 rounded-full" />
```
```tsx
              <p className="font-semibold text-sm text-white truncate">{user?.nickname}</p>
```
(Leave `@{user?.username}` unchanged — `username` exists on `ApiUser`.)

- [ ] **Step 2: Delete `mockData.ts` and confirm nothing imports it**

```bash
cd fe && grep -rn "lib/mockData" src ; rm src/lib/mockData.ts
```
Expected: the grep prints nothing (all importers migrated in Tasks 5–8), then the file is removed.

- [ ] **Step 3: Verify build + lint**

Run: `cd fe && npm run build && npm run lint`
Expected: no errors (no dangling `mockData` imports).

- [ ] **Step 4: Manual end-to-end check (both apps running)**

1. `cd be && npm run start:dev`; `cd fe && npm run dev`.
2. Register → login. Sidebar + feed pills show the 7 seeded categories.
3. Write a Review (pick a category) → redirected to its detail page.
4. Back on Home → the review appears; category filter + Newest/Oldest work.
5. On the detail page, add a comment and a reply → they render; count increments.

- [ ] **Step 5: Commit**

```bash
git add fe/src/components/layout/AppLayout.tsx fe/src/lib/mockData.ts
git commit -m "feat(fe): sidebar categories from API; remove mock data"
```

---

## Done

The review/comment core is live end-to-end: browse (filter + sort), read detail, write reviews, comment and reply — all persisted and auth-guarded. Mock data is gone. Tech-debt **A2** closed; **A4** (shared API client) closed as a side effect.

**Deferred (per spec YAGNI):** voting, moderation, pagination, failure-info capture/edit/delete, image upload, seed reviews, migrations (S6), FE test runner.
