import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateSessionDto {
  @IsUUID()
  quizId!: string;
}

export class SetModeDto {
  @IsIn(['classic', 'duel'])
  mode!: 'classic' | 'duel';
}

export class JoinDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  sessionToken?: string;
}
