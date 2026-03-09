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
