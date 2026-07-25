import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CommentService } from './comment.service';
import { Comment } from './entities/comment.entity';
import { Review } from './entities/review.entity';
import { User } from '../user/entities/user.entity';

/** Only the id is read by the service under test. */
const author = { id: 2 } as User;

const mockCommentQb = {
  leftJoin: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  addOrderBy: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
};
const mockCommentRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  createQueryBuilder: jest.fn(() => mockCommentQb),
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
    await expect(service.create(1, { content: 'hi' }, author)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('create bumps commentsCount atomically', async () => {
    mockReviewRepo.findOneBy.mockResolvedValue({ id: 1 });
    mockCommentRepo.create.mockImplementation((d) => d);
    mockCommentRepo.save.mockResolvedValue({ id: 5 });
    await service.create(1, { content: 'hi' }, author);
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
    await service.create(1, { content: 'x', parentId: 11 }, author);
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
      service.create(1, { content: 'x', parentId: 9 }, author),
    ).rejects.toThrow(BadRequestException);
  });

  it('findTree queries root comments of the review with replies', async () => {
    mockCommentQb.getMany.mockResolvedValue([]);
    await service.findTree(1);
    expect(mockCommentQb.where).toHaveBeenCalledWith(
      'comment.review = :reviewId',
      {
        reviewId: 1,
      },
    );
    expect(mockCommentQb.andWhere).toHaveBeenCalledWith(
      'comment.parent IS NULL',
    );
  });
});
