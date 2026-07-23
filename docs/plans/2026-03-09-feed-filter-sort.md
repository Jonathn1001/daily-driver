# Feed Filter & Sort Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a real backend feed API (Category + Product + Review modules) and wire the frontend to it, replacing mock data with live filtering by category and sorting by date.

**Architecture:** Two new NestJS modules — `CategoryModule` (with seed) and `ReviewModule` — expose `GET /categories` and `GET /reviews?categoryId&sort`. The frontend replaces `mockReviews` with a `useFeed` hook that fetches from the API, and adds a `FeedControls` component (category filter pills + sort toggle) above the review list.

**Tech Stack:** NestJS 11, TypeORM, PostgreSQL, React 18, Axios, Tailwind CSS

---

## Task 1: Category entity + module + seed

**Files:**
- Create: `trybuy-be/src/category/entities/category.entity.ts`
- Create: `trybuy-be/src/category/category.service.ts`
- Create: `trybuy-be/src/category/category.controller.ts`
- Create: `trybuy-be/src/category/category.module.ts`

**Step 1: Write the failing test**

Create `trybuy-be/src/category/category.service.spec.ts`:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { CategoryService } from './category.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Category } from './entities/category.entity';

const mockRepo = {
  find: jest.fn(),
  findOneBy: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
};

describe('CategoryService', () => {
  let service: CategoryService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoryService,
        { provide: getRepositoryToken(Category), useValue: mockRepo },
      ],
    }).compile();
    service = module.get<CategoryService>(CategoryService);
  });

  afterEach(() => jest.clearAllMocks());

  it('findAll returns all categories', async () => {
    const cats = [{ id: 1, name: 'Monitor', slug: 'monitor' }];
    mockRepo.find.mockResolvedValue(cats);
    expect(await service.findAll()).toEqual(cats);
    expect(mockRepo.find).toHaveBeenCalledTimes(1);
  });

  it('seed skips if categories already exist', async () => {
    mockRepo.find.mockResolvedValue([{ id: 1 }]);
    await service.seed();
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('seed inserts defaults when table is empty', async () => {
    mockRepo.find.mockResolvedValue([]);
    mockRepo.create.mockImplementation((d) => d);
    mockRepo.save.mockResolvedValue([]);
    await service.seed();
    expect(mockRepo.save).toHaveBeenCalledTimes(1);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd trybuy-be && npx jest category.service.spec.ts --no-coverage
```
Expected: FAIL — `CategoryService` not found.

**Step 3: Create Category entity**

`trybuy-be/src/category/entities/category.entity.ts`:
```typescript
import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Product } from '../../product/entities/product.entity';

@Entity({ name: 'categories' })
export class Category {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true, length: 50 })
  name: string;

  @Column({ unique: true, length: 50 })
  slug: string;

  @OneToMany(() => Product, (product) => product.category)
  products: Product[];
}
```

**Step 4: Create CategoryService**

`trybuy-be/src/category/category.service.ts`:
```typescript
import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from './entities/category.entity';

const DEFAULT_CATEGORIES = [
  { name: 'Monitor', slug: 'monitor' },
  { name: 'Keyboard', slug: 'keyboard' },
  { name: 'Laptop', slug: 'laptop' },
  { name: 'Phone', slug: 'phone' },
  { name: 'Headphone', slug: 'headphone' },
  { name: 'Mouse', slug: 'mouse' },
  { name: 'Speaker', slug: 'speaker' },
];

@Injectable()
export class CategoryService implements OnModuleInit {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  async onModuleInit() {
    await this.seed();
  }

  async seed(): Promise<void> {
    const existing = await this.categoryRepository.find();
    if (existing.length > 0) return;
    const entities = DEFAULT_CATEGORIES.map((d) =>
      this.categoryRepository.create(d),
    );
    await this.categoryRepository.save(entities);
  }

  findAll(): Promise<Category[]> {
    return this.categoryRepository.find();
  }
}
```

**Step 5: Create CategoryController**

`trybuy-be/src/category/category.controller.ts`:
```typescript
import { Controller, Get } from '@nestjs/common';
import { CategoryService } from './category.service';

@Controller('categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Get()
  findAll() {
    return this.categoryService.findAll();
  }
}
```

**Step 6: Create CategoryModule**

`trybuy-be/src/category/category.module.ts`:
```typescript
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from './entities/category.entity';
import { CategoryService } from './category.service';
import { CategoryController } from './category.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Category])],
  controllers: [CategoryController],
  providers: [CategoryService],
  exports: [CategoryService],
})
export class CategoryModule {}
```

**Step 7: Run tests to verify they pass**

```bash
cd trybuy-be && npx jest category.service.spec.ts --no-coverage
```
Expected: PASS (3 tests).

**Step 8: Commit**

```bash
git add trybuy-be/src/category/
git commit -m "feat(be): add CategoryModule with seed"
```

---

## Task 2: Product entity

**Files:**
- Create: `trybuy-be/src/product/entities/product.entity.ts`

> No module or service yet — Product is owned/created alongside Reviews. The entity is needed now so Review can reference it and TypeORM can sync the schema.

**Step 1: Create Product entity**

`trybuy-be/src/product/entities/product.entity.ts`:
```typescript
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Category } from '../../category/entities/category.entity';

@Entity({ name: 'products' })
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 150 })
  name: string;

  @Column({ length: 100 })
  brand: string;

  @Column({ length: 255, nullable: true })
  image: string;

  @ManyToOne(() => Category, (category) => category.products, { eager: true })
  @JoinColumn({ name: 'category_id' })
  category: Category;
}
```

**Step 2: Commit**

```bash
git add trybuy-be/src/product/
git commit -m "feat(be): add Product entity"
```

---

## Task 3: Review entity + module

**Files:**
- Create: `trybuy-be/src/review/entities/review.entity.ts`
- Create: `trybuy-be/src/review/dto/query-reviews.dto.ts`
- Create: `trybuy-be/src/review/review.service.ts`
- Create: `trybuy-be/src/review/review.service.spec.ts`
- Create: `trybuy-be/src/review/review.controller.ts`
- Create: `trybuy-be/src/review/review.module.ts`

**Step 1: Create Review entity**

`trybuy-be/src/review/entities/review.entity.ts`:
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
import { Product } from '../../product/entities/product.entity';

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

  @ManyToOne(() => Product, { eager: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;
}
```

**Step 2: Create QueryReviewsDto**

`trybuy-be/src/review/dto/query-reviews.dto.ts`:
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
  sort?: 'newest' | 'oldest' = 'newest';
}
```

**Step 3: Write the failing test**

`trybuy-be/src/review/review.service.spec.ts`:
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { ReviewService } from './review.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Review } from './entities/review.entity';

const mockQueryBuilder = {
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
};

const mockRepo = {
  createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
};

describe('ReviewService', () => {
  let service: ReviewService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewService,
        { provide: getRepositoryToken(Review), useValue: mockRepo },
      ],
    }).compile();
    service = module.get<ReviewService>(ReviewService);
  });

  afterEach(() => jest.clearAllMocks());

  it('findAll returns reviews ordered newest first by default', async () => {
    const reviews = [{ id: 1, title: 'Test' }];
    mockQueryBuilder.getMany.mockResolvedValue(reviews);
    const result = await service.findAll({});
    expect(result).toEqual(reviews);
    expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('review.createdAt', 'DESC');
    expect(mockQueryBuilder.where).not.toHaveBeenCalled();
  });

  it('findAll applies category filter when categoryId provided', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([]);
    await service.findAll({ categoryId: 2 });
    expect(mockQueryBuilder.where).toHaveBeenCalledWith(
      'category.id = :categoryId',
      { categoryId: 2 },
    );
  });

  it('findAll orders ASC when sort=oldest', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([]);
    await service.findAll({ sort: 'oldest' });
    expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('review.createdAt', 'ASC');
  });
});
```

**Step 4: Run test to verify it fails**

```bash
cd trybuy-be && npx jest review.service.spec.ts --no-coverage
```
Expected: FAIL — `ReviewService` not found.

**Step 5: Create ReviewService**

`trybuy-be/src/review/review.service.ts`:
```typescript
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from './entities/review.entity';
import { QueryReviewsDto } from './dto/query-reviews.dto';

@Injectable()
export class ReviewService {
  constructor(
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,
  ) {}

  findAll(query: QueryReviewsDto): Promise<Review[]> {
    const { categoryId, sort = 'newest' } = query;
    const qb = this.reviewRepository
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.user', 'user')
      .leftJoinAndSelect('review.product', 'product')
      .leftJoinAndSelect('product.category', 'category');

    if (categoryId) {
      qb.where('category.id = :categoryId', { categoryId });
    }

    qb.orderBy('review.createdAt', sort === 'oldest' ? 'ASC' : 'DESC');
    return qb.getMany();
  }
}
```

**Step 6: Run tests to verify they pass**

```bash
cd trybuy-be && npx jest review.service.spec.ts --no-coverage
```
Expected: PASS (3 tests).

**Step 7: Create ReviewController**

`trybuy-be/src/review/review.controller.ts`:
```typescript
import { Controller, Get, Query } from '@nestjs/common';
import { ReviewService } from './review.service';
import { QueryReviewsDto } from './dto/query-reviews.dto';

@Controller('reviews')
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  @Get()
  findAll(@Query() query: QueryReviewsDto) {
    return this.reviewService.findAll(query);
  }
}
```

**Step 8: Create ReviewModule**

`trybuy-be/src/review/review.module.ts`:
```typescript
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Review } from './entities/review.entity';
import { Product } from '../product/entities/product.entity';
import { ReviewService } from './review.service';
import { ReviewController } from './review.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Review, Product])],
  controllers: [ReviewController],
  providers: [ReviewService],
})
export class ReviewModule {}
```

**Step 9: Commit**

```bash
git add trybuy-be/src/review/
git commit -m "feat(be): add ReviewModule with filter/sort endpoint"
```

---

## Task 4: Register new modules in AppModule

**Files:**
- Modify: `trybuy-be/src/app.module.ts`

**Step 1: Update app.module.ts**

Add these imports at the top:
```typescript
import { CategoryModule } from './category/category.module';
import { ReviewModule } from './review/review.module';
import { Category } from './category/entities/category.entity';
import { Product } from './product/entities/product.entity';
import { Review } from './review/entities/review.entity';
```

In the `TypeOrmModule.forRootAsync` config, update the `entities` array:
```typescript
entities: [User, Role, Permission, Category, Product, Review],
```

In the `@Module` imports array, add:
```typescript
CategoryModule,
ReviewModule,
```

**Step 2: Verify the backend starts**

```bash
cd trybuy-be && npm run start:dev
```
Expected: server starts on port 3000 with no errors. On first run, `categories` table is seeded with 7 rows.

**Step 3: Smoke test the endpoints**

```bash
curl http://localhost:3000/categories
# Expected: {"data":[{"id":1,"name":"Monitor","slug":"monitor"}, ...], ...}

curl "http://localhost:3000/reviews?sort=newest"
# Expected: {"data":[], ...}  (no reviews yet, but no errors)
```

**Step 4: Commit**

```bash
git add trybuy-be/src/app.module.ts
git commit -m "feat(be): register CategoryModule and ReviewModule in AppModule"
```

---

## Task 5: Frontend API client + types

**Files:**
- Create: `trybuy-fe/src/lib/api.ts`
- Create: `trybuy-fe/src/lib/types.ts`

**Step 1: Create Axios instance**

`trybuy-fe/src/lib/api.ts`:
```typescript
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3000',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
```

**Step 2: Create API types**

`trybuy-fe/src/lib/types.ts`:
```typescript
export interface ApiCategory {
  id: number;
  name: string;
  slug: string;
}

export interface ApiProduct {
  id: number;
  name: string;
  brand: string;
  image: string;
  category: ApiCategory;
}

export interface ApiReview {
  id: number;
  title: string;
  content: string;
  rating: number;
  upvotes: number;
  commentsCount: number;
  purchaseDate: string;
  vendor: string;
  price?: string;
  failureDate?: string;
  failureDetails?: string;
  createdAt: string;
  user: {
    id: number;
    username: string;
    nickname: string;
    avatar: string;
  };
  product: ApiProduct;
}
```

**Step 3: Commit**

```bash
git add trybuy-fe/src/lib/api.ts trybuy-fe/src/lib/types.ts
git commit -m "feat(fe): add Axios API client and API types"
```

---

## Task 6: useFeed hook

**Files:**
- Create: `trybuy-fe/src/hooks/useFeed.ts`

**Step 1: Create the hook**

`trybuy-fe/src/hooks/useFeed.ts`:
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

**Step 2: Commit**

```bash
git add trybuy-fe/src/hooks/
git commit -m "feat(fe): add useFeed hook"
```

---

## Task 7: FeedControls component

**Files:**
- Create: `trybuy-fe/src/components/FeedControls.tsx`

**Step 1: Create FeedControls**

`trybuy-fe/src/components/FeedControls.tsx`:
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
      {/* Category pills */}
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

      {/* Sort toggle */}
      <div className="flex items-center gap-2 text-sm">
        <span className="text-gray-400">Sort:</span>
        <button
          onClick={() => onSortChange('newest')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            sort === 'newest'
              ? 'bg-gray-600 text-white'
              : 'text-gray-400 hover:bg-gray-700'
          }`}
        >
          Newest
        </button>
        <button
          onClick={() => onSortChange('oldest')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            sort === 'oldest'
              ? 'bg-gray-600 text-white'
              : 'text-gray-400 hover:bg-gray-700'
          }`}
        >
          Oldest
        </button>
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add trybuy-fe/src/components/FeedControls.tsx
git commit -m "feat(fe): add FeedControls component"
```

---

## Task 8: Update ReviewCard to use ApiReview

**Files:**
- Modify: `trybuy-fe/src/components/ReviewCard.tsx`

The current `ReviewCard` uses the `Review` type from `mockData.ts`. We need to switch it to `ApiReview`.

Key field differences:
- `review.user.name` → `review.user.nickname`
- `review.comments` → `review.commentsCount`
- `review.product.category` (was `string`) → `review.product.category.name`
- `review.createdAt` is now an ISO date string — format it for display

**Step 1: Update the import and prop type in ReviewCard.tsx**

Change the top of `trybuy-fe/src/components/ReviewCard.tsx`:

Replace:
```tsx
import type { Review } from "../lib/mockData";

interface ReviewCardProps {
  review: Review;
}
```
With:
```tsx
import type { ApiReview } from "../lib/types";

interface ReviewCardProps {
  review: ApiReview;
}
```

**Step 2: Add date formatter helper inside ReviewCard**

After the `StarRating` component (before the `ReviewCard` function), add:
```tsx
const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
```

**Step 3: Update field references inside ReviewCard JSX**

| Find | Replace with |
|------|-------------|
| `review.user.name` | `review.user.nickname` |
| `review.product.category` (the string used in `c/{...}`) | `review.product.category.name` |
| `review.comments` | `review.commentsCount` |
| `{review.createdAt}` | `{formatDate(review.createdAt)}` |

**Step 4: Verify the frontend compiles**

```bash
cd trybuy-fe && npm run build
```
Expected: no TypeScript errors.

**Step 5: Commit**

```bash
git add trybuy-fe/src/components/ReviewCard.tsx
git commit -m "feat(fe): update ReviewCard to use ApiReview type"
```

---

## Task 9: Update HomePage to use real data

**Files:**
- Modify: `trybuy-fe/src/pages/HomePage.tsx`

**Step 1: Rewrite HomePage**

Replace the entire content of `trybuy-fe/src/pages/HomePage.tsx`:

```tsx
import { Link } from 'react-router-dom';
import ReviewCard from '../components/ReviewCard';
import FeedControls from '../components/FeedControls';
import { useFeed } from '../hooks/useFeed';
import {
  MainSidebar,
  CategoryInfoSidebar,
} from '../components/layout/AppLayout';

export default function HomePage() {
  const { categories, reviews, categoryId, setCategoryId, sort, setSort, loading, error } =
    useFeed();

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
          {error && (
            <p className="text-red-400 text-sm mb-4">{error}</p>
          )}
          {loading ? (
            <p className="text-gray-400 text-sm">Loading...</p>
          ) : (
            <div className="space-y-4">
              {reviews.length === 0 && (
                <p className="text-gray-500 text-sm">No reviews yet.</p>
              )}
              {reviews.map((review) => (
                <Link
                  key={review.id}
                  to={`/review/${review.id}`}
                  className="block"
                >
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

**Step 2: Verify the frontend builds**

```bash
cd trybuy-fe && npm run build
```
Expected: no errors.

**Step 3: Commit**

```bash
git add trybuy-fe/src/pages/HomePage.tsx
git commit -m "feat(fe): wire HomePage to real API via useFeed hook"
```

---

## Task 10: Update AppLayout sidebar to fetch categories from API

**Files:**
- Modify: `trybuy-fe/src/components/layout/AppLayout.tsx`

The `MainSidebar` currently has hardcoded categories. Replace with API-fetched categories.

**Step 1: Update MainSidebar in AppLayout.tsx**

Add the import and replace the hardcoded `categories` array with a `useEffect` fetch:

At the top of the file, add:
```tsx
import { useState, useEffect } from 'react';
import api from '../../lib/api';
import type { ApiCategory } from '../../lib/types';
```

Inside `MainSidebar`, replace the hardcoded `categories` array:
```tsx
// Remove this:
const categories = [
  { name: 'Monitors', icon: <Tv size={20}/>, link: '/c/monitors' },
  { name: 'Keyboards', icon: <Keyboard size={20}/>, link: '/c/keyboards' },
  { name: 'Mice', icon: <Mouse size={20}/>, link: '/c/mice' },
  { name: 'Headphones', icon: <Headphones size={20}/>, link: '/c/headphones' }
];

// Add this:
const [categories, setCategories] = useState<ApiCategory[]>([]);
useEffect(() => {
  api.get<{ data: ApiCategory[] }>('/categories').then((r) =>
    setCategories(r.data.data),
  );
}, []);
```

Update the categories rendering:
```tsx
// Remove the lucide icons from the category items. Replace the nav block with:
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

Remove the unused `Tv`, `Keyboard`, `Mouse`, `Headphones` imports from lucide-react (keep `Home`, `Compass`, `LogOut`).

**Step 2: Verify the frontend builds**

```bash
cd trybuy-fe && npm run build
```
Expected: no TypeScript errors.

**Step 3: Run both apps and do a manual end-to-end check**

```bash
# Terminal 1
cd trybuy-be && npm run start:dev

# Terminal 2
cd trybuy-fe && npm run dev
```

1. Open `http://localhost:5173`
2. Category pills should show: All, Monitor, Keyboard, Laptop, Phone, Headphone, Mouse, Speaker
3. Clicking a category should update the URL params and re-fetch (empty list is fine — no reviews seeded yet)
4. Sort toggle should switch between Newest/Oldest

**Step 4: Commit**

```bash
git add trybuy-fe/src/components/layout/AppLayout.tsx
git commit -m "feat(fe): fetch sidebar categories from API"
```

---

## Done

All 10 tasks complete. The feed now:
- Fetches real categories from `GET /categories` (seeded on startup)
- Fetches real reviews from `GET /reviews?categoryId=X&sort=newest|oldest`
- Shows filter pills and sort toggle in the UI
- Handles loading and error states
