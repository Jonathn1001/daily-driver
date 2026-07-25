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
import { Throttle } from '@nestjs/throttler';
import { ReviewService } from './review.service';
import { CommentService } from './comment.service';
import { QueryReviewsDto } from './dto/query-reviews.dto';
import { CreateReviewDto } from './dto/create-review.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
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

  // Anti-spam: a genuine owner does not publish 20 reviews an hour.
  @Post()
  @Throttle({ default: { limit: 20, ttl: 60 * 60 * 1000 } })
  @UseGuards(JwtAuthGuard)
  @ResponseMessage('Review published.')
  create(@Body() dto: CreateReviewDto, @CurrentUser() user: User) {
    return this.reviewService.create(dto, user);
  }

  @Get(':id/comments')
  findComments(@Param('id', ParseIntPipe) id: number) {
    return this.commentService.findTree(id);
  }

  @Post(':id/comments')
  @Throttle({ default: { limit: 20, ttl: 60 * 60 * 1000 } })
  @UseGuards(JwtAuthGuard)
  @ResponseMessage('Comment posted.')
  addComment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: User,
  ) {
    return this.commentService.create(id, dto, user);
  }
}
