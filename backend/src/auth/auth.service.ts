import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { AdminUser } from '../entities';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(AdminUser) private readonly admins: Repository<AdminUser>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async ensureAdmin() {
    const email = this.config.get<string>('ADMIN_EMAIL', 'admin@quizplay.local').trim().toLowerCase();
    const password = this.config.get<string>('ADMIN_PASSWORD', 'admin123');
    const existing = await this.admins.findOne({ where: { email } });
    if (existing) return existing;
    const passwordHash = await bcrypt.hash(password, 10);
    return this.admins.save(this.admins.create({ email, passwordHash }));
  }

  async login(email: string, password: string) {
    const admin = await this.admins.findOne({ where: { email: email.trim().toLowerCase() } });
    const matches = admin ? await bcrypt.compare(password, admin.passwordHash) : false;
    if (!admin || !matches) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    const accessToken = await this.jwt.signAsync({ sub: admin.id, email: admin.email });
    return { accessToken, admin: { id: admin.id, email: admin.email } };
  }

  async me(adminId: string) {
    const admin = await this.admins.findOne({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException('Admin session expired.');
    return { id: admin.id, email: admin.email };
  }
}
