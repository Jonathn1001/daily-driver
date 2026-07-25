import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { RegisterUserVo } from './vo/register-user.vo';
import { SendOtpDto } from './dto/send-otp.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);
  constructor(private readonly authService: AuthService) {}

  // Each call sends an email: strict cap against email-bombing and SMTP cost.
  @Post('send-otp')
  @Throttle({ default: { limit: 3, ttl: 60 * 60 * 1000 } })
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body() sendOtpDto: SendOtpDto): Promise<{ message: string }> {
    return this.authService.sendRegistrationOtp(sendOtpDto.email);
  }

  // Second line of defence behind the per-OTP attempt cap in AuthService.
  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60 * 60 * 1000 } })
  async register(@Body() register: RegisterDto): Promise<RegisterUserVo> {
    return this.authService.register(register);
  }

  // Brute-force resistance.
  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60 * 1000 } })
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginDto: LoginDto): Promise<{ accessToken: string }> {
    return this.authService.login(loginDto);
  }
}
