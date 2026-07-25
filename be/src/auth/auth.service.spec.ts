import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { EmailService } from '../email/email.service';
import { User } from '../user/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import { InMemoryOtpStore, OTP_STORE } from './otp/otp.store';

describe('AuthService', () => {
  let service: AuthService;
  let repository: {
    findOneBy: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let emailService: { sendUserVerification: jest.Mock };
  let jwtService: { sign: jest.Mock };

  const email = 'owner@example.test';

  /** Runs send-otp and returns the OTP handed to the email service. */
  const issueOtp = async (): Promise<string> => {
    repository.findOneBy.mockResolvedValueOnce(null);
    await service.sendRegistrationOtp(email);
    return emailService.sendUserVerification.mock.calls.at(-1)?.[1] as string;
  };

  const registerDto = (otp: string): RegisterDto =>
    ({
      username: 'owner',
      nickname: 'Owner',
      email,
      password: 'sup3r-secret',
      otp,
    }) as RegisterDto;

  beforeEach(async () => {
    repository = {
      findOneBy: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((entity: Partial<User>) => entity as User),
      save: jest.fn((entity: Partial<User>) =>
        Promise.resolve({ id: 1, createdAt: new Date(), ...entity } as User),
      ),
    };
    emailService = {
      sendUserVerification: jest.fn().mockResolvedValue(undefined),
    };
    jwtService = { sign: jest.fn().mockReturnValue('signed.jwt.token') };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: repository },
        { provide: EmailService, useValue: emailService },
        { provide: JwtService, useValue: jwtService },
        // The Redis-backed store has its own spec; this exercises the service
        // against the fallback implementation.
        { provide: OTP_STORE, useValue: new InMemoryOtpStore() },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('sendRegistrationOtp', () => {
    it('rejects an email that already has an account', async () => {
      repository.findOneBy.mockResolvedValueOnce({ id: 1 } as User);

      await expect(service.sendRegistrationOtp(email)).rejects.toThrow(
        ConflictException,
      );
      expect(emailService.sendUserVerification).not.toHaveBeenCalled();
    });

    it('emails a six-digit OTP', async () => {
      const otp = await issueOtp();

      expect(otp).toMatch(/^\d{6}$/);
      expect(emailService.sendUserVerification).toHaveBeenCalledWith(
        email,
        otp,
      );
    });
  });

  describe('register', () => {
    it('rejects when no OTP was requested', async () => {
      await expect(service.register(registerDto('123456'))).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects an expired OTP', async () => {
      const otp = await issueOtp();
      jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 6 * 60 * 1000);

      await expect(service.register(registerDto(otp))).rejects.toThrow(
        /expired/i,
      );

      jest.spyOn(Date, 'now').mockRestore();
    });

    it('rejects a wrong OTP without revealing the attempt count', async () => {
      await issueOtp();

      await expect(service.register(registerDto('000000'))).rejects.toThrow(
        'Invalid OTP.',
      );
    });

    it('burns the OTP after five wrong attempts', async () => {
      const otp = await issueOtp();
      const wrong = otp === '000000' ? '111111' : '000000';

      for (let attempt = 1; attempt <= 4; attempt++) {
        await expect(service.register(registerDto(wrong))).rejects.toThrow(
          'Invalid OTP.',
        );
      }
      await expect(service.register(registerDto(wrong))).rejects.toThrow(
        /too many/i,
      );

      // The correct OTP no longer works — a new one must be requested.
      await expect(service.register(registerDto(otp))).rejects.toThrow(
        /not found or has expired/i,
      );
    });

    it('rejects a taken username or email with 409', async () => {
      const otp = await issueOtp();
      repository.findOne.mockResolvedValueOnce({ id: 2 } as User);

      await expect(service.register(registerDto(otp))).rejects.toThrow(
        ConflictException,
      );
    });

    it('maps a unique-constraint violation to 409, not 500', async () => {
      // The pre-check and the INSERT are not atomic: a concurrent registration
      // can take the username between them, and the database is the one that
      // catches it.
      const otp = await issueOtp();
      repository.findOne.mockResolvedValueOnce(null);
      repository.save.mockRejectedValueOnce(
        Object.assign(
          new Error('duplicate key value violates unique constraint'),
          {
            code: '23505',
          },
        ),
      );

      await expect(service.register(registerDto(otp))).rejects.toThrow(
        ConflictException,
      );
    });

    it('still reports an unexpected database failure as 500', async () => {
      const otp = await issueOtp();
      repository.findOne.mockResolvedValueOnce(null);
      repository.save.mockRejectedValueOnce(new Error('connection reset'));

      await expect(service.register(registerDto(otp))).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('creates the user with a hashed password and consumes the OTP', async () => {
      const otp = await issueOtp();
      repository.findOne.mockResolvedValueOnce(null);

      const result = await service.register(registerDto(otp));

      expect(result.email).toBe(email);
      expect(result.username).toBe('owner');
      const saved = repository.create.mock.calls[0][0] as User;
      expect(saved.password).not.toBe('sup3r-secret');
      await expect(
        bcrypt.compare('sup3r-secret', saved.password),
      ).resolves.toBe(true);

      // OTP is single-use.
      repository.findOne.mockResolvedValueOnce(null);
      await expect(service.register(registerDto(otp))).rejects.toThrow(
        /not found or has expired/i,
      );
    });
  });

  describe('login', () => {
    const credentials = { username: 'owner', password: 'sup3r-secret' };

    it('rejects an unknown user', async () => {
      repository.findOne.mockResolvedValueOnce(null);

      await expect(service.login(credentials)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects an inactive account', async () => {
      repository.findOne.mockResolvedValueOnce({
        id: 1,
        username: 'owner',
        password: await bcrypt.hash(credentials.password, 10),
        isActive: false,
      } as User);

      await expect(service.login(credentials)).rejects.toThrow(/inactive/i);
    });

    it('rejects a wrong password', async () => {
      repository.findOne.mockResolvedValueOnce({
        id: 1,
        username: 'owner',
        password: await bcrypt.hash('a-different-password', 10),
        isActive: true,
      } as User);

      await expect(service.login(credentials)).rejects.toThrow(
        'Invalid credentials.',
      );
    });

    it('signs a token for valid credentials', async () => {
      repository.findOne.mockResolvedValueOnce({
        id: 1,
        username: 'owner',
        password: await bcrypt.hash(credentials.password, 10),
        isActive: true,
      } as User);

      await expect(service.login(credentials)).resolves.toEqual({
        accessToken: 'signed.jwt.token',
      });
      expect(jwtService.sign).toHaveBeenCalledWith({
        username: 'owner',
        sub: 1,
      });
    });
  });
});
