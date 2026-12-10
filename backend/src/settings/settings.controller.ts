import { Body, Controller, Get, Put } from '@nestjs/common';
import { IsBoolean, IsString, MinLength } from 'class-validator';
import { SettingsService } from './settings.service';

class PublicUrlDto {
  @IsString()
  @MinLength(4)
  url!: string;
}

class ToggleDto {
  @IsBoolean()
  isActive!: boolean;
}

@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  async get() {
    const publicApp = await this.settings.getPublicAppUrl();
    return publicApp;
  }

  @Put('public-url')
  updatePublicUrl(@Body() body: PublicUrlDto) {
    return this.settings.updatePublicAppUrl(body.url);
  }

  @Put('powerups/double-points')
  doublePoints(@Body() body: ToggleDto) {
    return this.settings.setDoublePointsActive(body.isActive);
  }
}
