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
