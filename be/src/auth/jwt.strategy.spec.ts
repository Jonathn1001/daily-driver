import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { User } from '../user/entities/user.entity';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let repository: { findOneBy: jest.Mock };

  beforeEach(async () => {
    repository = { findOneBy: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtStrategy,
        { provide: getRepositoryToken(User), useValue: repository },
        {
          provide: ConfigService,
          useValue: { getOrThrow: () => 'test-secret' },
        },
      ],
    }).compile();

    strategy = module.get(JwtStrategy);
  });

  const payload = { sub: 1, username: 'owner' };

  it('resolves the user named by the token subject', async () => {
    const user = { id: 1, username: 'owner', isActive: true } as User;
    repository.findOneBy.mockResolvedValue(user);

    await expect(strategy.validate(payload)).resolves.toBe(user);
    expect(repository.findOneBy).toHaveBeenCalledWith({ id: 1 });
  });

  it('rejects a token whose user no longer exists', async () => {
    repository.findOneBy.mockResolvedValue(null);

    await expect(strategy.validate(payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a valid token for a deactivated account', async () => {
    repository.findOneBy.mockResolvedValue({
      id: 1,
      username: 'owner',
      isActive: false,
    } as User);

    await expect(strategy.validate(payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
