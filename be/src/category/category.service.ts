import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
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

/** Postgres `undefined_table`. */
const PG_UNDEFINED_TABLE = '42P01';

function isMissingTable(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { code, driverError } = error as {
    code?: unknown;
    driverError?: { code?: unknown };
  };
  return (
    code === PG_UNDEFINED_TABLE || driverError?.code === PG_UNDEFINED_TABLE
  );
}

@Injectable()
export class CategoryService implements OnModuleInit {
  private readonly logger = new Logger(CategoryService.name);

  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  async onModuleInit() {
    try {
      await this.seed();
    } catch (error) {
      // Since DB_SYNCHRONIZE defaults to false, a fresh database has no schema
      // until migrations run — and the API is often started first. Seeding is
      // opportunistic, so a missing table is a warning, not a boot failure.
      // Anything else still is.
      if (!isMissingTable(error)) {
        throw error;
      }
      this.logger.warn(
        'Category table not found — skipping seed. Run `npm run migration:run`.',
      );
    }
  }

  private async seed(): Promise<void> {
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
