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
