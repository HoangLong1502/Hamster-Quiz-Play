import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { normalizePublicUrl, publicUrlError } from '../common/public-url';
import { AppSetting, PowerUp } from '../entities';
import { AppEvents } from '../game/app-events';
import { getPowerUpScorer } from '../powerups/power-up.registry';

const PUBLIC_URL_KEY = 'public_app_url';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(AppSetting) private readonly settings: Repository<AppSetting>,
    @InjectRepository(PowerUp) private readonly powerUps: Repository<PowerUp>,
    private readonly config: ConfigService,
    private readonly events: AppEvents,
  ) {}

  async getPublicAppUrl(): Promise<{ url: string | null; error: string | null }> {
    const stored = await this.settings.findOne({ where: { key: PUBLIC_URL_KEY } });
    const candidate = stored?.value || this.config.get<string>('PUBLIC_APP_URL', '');
    if (!candidate) {
      return { url: null, error: 'Set a public application URL before generating a QR code.' };
    }
    const error = publicUrlError(candidate);
    if (error) return { url: null, error };
    return { url: normalizePublicUrl(candidate), error: null };
  }

  async updatePublicAppUrl(input: string) {
    const error = publicUrlError(input);
    if (error) throw new BadRequestException(error);
    const url = normalizePublicUrl(input);
    await this.settings.save({ key: PUBLIC_URL_KEY, value: url });
    return { url, error: null };
  }

  async setDoublePointsActive(isActive: boolean) {
    const scorer = getPowerUpScorer('double_points');
    let powerUp = await this.powerUps.findOne({ where: { type: 'double_points' } });
    if (!powerUp) {
      powerUp = this.powerUps.create({
        name: scorer?.name ?? 'Double Points',
        type: 'double_points',
        description: scorer?.description ?? '',
        configuration: { formula: '(currentScore + speedPoints) * 2' },
        isActive,
      });
    } else {
      powerUp.isActive = isActive;
    }
    await this.powerUps.save(powerUp);
    this.events.emit('powerup.global.changed');
    return { type: 'double_points', isActive: powerUp.isActive };
  }
}
