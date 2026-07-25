import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from 'src/user/entities/user.entity';
import { Repository } from 'typeorm';
import { RegisterDto } from './dto/register.dto';
import { RegisterUserVo } from './vo/register-user.vo';
import * as bcrypt from 'bcrypt';
import { EmailService } from 'src/email/email.service';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from './dto/login.dto';
import { OTP_STORE, OtpStore } from './otp/otp.store';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

/** Postgres `unique_violation`. TypeORM surfaces the driver code as-is. */
const PG_UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { code, driverError } = error as {
    code?: unknown;
    driverError?: { code?: unknown };
  };
  return (
    code === PG_UNIQUE_VIOLATION || driverError?.code === PG_UNIQUE_VIOLATION
  );
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private emailService: EmailService,
    private jwtService: JwtService,
    // Redis-backed when REDIS_URL is set, process-local otherwise.
    @Inject(OTP_STORE) private otpStore: OtpStore,
  ) {}

  // send otp
  async sendRegistrationOtp(email: string): Promise<void> {
    const existingUser = await this.userRepository.findOneBy({ email });
    if (existingUser) {
      throw new ConflictException('Email already in use.');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = Date.now() + OTP_TTL_MS;

    await this.otpStore.save(email, { otp, expires, attempts: 0 });

    // The caller's message lives on the route's @ResponseMessage, so the
    // envelope carries it instead of burying it inside `data`.
    await this.emailService.sendUserVerification(email, otp);
  }

  async register(registerDto: RegisterDto): Promise<RegisterUserVo> {
    const { email, otp } = registerDto;
    // 0. Verify the OTP
    const storedOtpData = await this.otpStore.find(email);
    if (!storedOtpData) {
      throw new BadRequestException(
        'OTP not found or has expired. Please request a new one.',
      );
    }

    if (storedOtpData.expires < Date.now()) {
      await this.otpStore.remove(email);
      throw new BadRequestException(
        'OTP has expired. Please request a new one.',
      );
    }

    if (storedOtpData.otp !== otp) {
      storedOtpData.attempts += 1;
      if (storedOtpData.attempts >= OTP_MAX_ATTEMPTS) {
        // Burn the code so a guessing run cannot continue against it.
        await this.otpStore.remove(email);
        throw new BadRequestException(
          'Too many invalid attempts. Please request a new OTP.',
        );
      }
      // Persist the counter: `find` may have returned a copy (it does with
      // Redis), and the record keeps its original expiry so rewriting cannot
      // extend the window.
      await this.otpStore.save(email, storedOtpData);
      // Generic message: it must not reveal how many guesses remain.
      throw new BadRequestException('Invalid OTP.');
    }
    // 1. check this acc exist in db
    const existingUser = await this.userRepository.findOne({
      where: [{ username: registerDto.username }, { email: registerDto.email }],
    });

    if (existingUser) {
      throw new ConflictException('Username or email already exists.');
    }

    // 2. hash password
    const hashedPassword = await bcrypt.hash(registerDto.password, 10);

    // 3. new entity
    const newUser = this.userRepository.create({
      username: registerDto.username,
      nickname: registerDto.nickname,
      email: registerDto.email,
      password: hashedPassword,
    });

    try {
      // 4. new user
      const savedUser = await this.userRepository.save(newUser);

      // The OTP is single-use; it survives a failed save so the caller can
      // retry with a different username.
      await this.otpStore.remove(email);

      // 5. reponse vo
      const userVo = new RegisterUserVo();
      userVo.id = savedUser.id;
      userVo.username = savedUser.username;
      userVo.nickname = savedUser.nickname;
      userVo.email = savedUser.email;
      userVo.createdAt = savedUser.createdAt;

      return userVo;
    } catch (error) {
      // The pre-check above and this INSERT are not atomic — a concurrent
      // registration can claim the username in between. The unique constraint
      // is the real guard, so surface it as the 409 the caller expects instead
      // of collapsing it into a 500.
      if (isUniqueViolation(error)) {
        throw new ConflictException('Username or email already exists.');
      }
      throw new InternalServerErrorException(
        'An error occurred while creating the user.',
      );
    }
  }

  async login(loginDto: LoginDto): Promise<{ accessToken: string }> {
    const { username, password } = loginDto;

    // Tìm user bằng username hoặc email
    const user = await this.userRepository.findOne({
      where: [{ username }, { email: username }],
      // Quan trọng: Phải select cả password để so sánh
      select: ['id', 'username', 'password', 'isActive'],
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Your account is inactive.');
    }

    // So sánh mật khẩu
    const isPasswordMatching = await bcrypt.compare(password, user.password);
    if (!isPasswordMatching) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    // Tạo JWT payload
    const payload = { username: user.username, sub: user.id };

    // Tạo token
    const accessToken = this.jwtService.sign(payload);

    return { accessToken };
  }
}
