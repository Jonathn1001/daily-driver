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
      .leftJoin('review.user', 'user')
      .addSelect(['user.id', 'user.username', 'user.nickname', 'user.avatar'])
      .leftJoinAndSelect('review.category', 'category');

    if (categoryId) {
      qb.where('category.id = :categoryId', { categoryId });
    }

    qb.orderBy('review.createdAt', sort === 'oldest' ? 'ASC' : 'DESC');
    return qb.getMany();
  }

  async findOne(id: number): Promise<Review> {
    const review = await this.reviewRepository
      .createQueryBuilder('review')
      .leftJoin('review.user', 'user')
      .addSelect(['user.id', 'user.username', 'user.nickname', 'user.avatar'])
      .leftJoinAndSelect('review.category', 'category')
      .where('review.id = :id', { id })
      .getOne();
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
