import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type { DuelState, LiveQuestion, PlayState } from './game/game.types';

@Entity()
export class AdminUser {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  passwordHash!: string;

  @CreateDateColumn()
  createdAt!: Date;
}

@Entity()
export class AppSetting {
  @PrimaryColumn()
  key!: string;

  @Column({ type: 'text' })
  value!: string;
}

@Entity()
export class PowerUp {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  name!: string;

  @Column({ unique: true })
  type!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  configuration!: Record<string, unknown>;

  @Column({ default: true })
  isActive!: boolean;

  @OneToMany(() => QuestionPowerUp, (link) => link.powerUp)
  questionLinks!: QuestionPowerUp[];
}

@Entity()
export class Quiz {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  title!: string;

  @Column({ type: 'text', default: '' })
  description!: string;

  @Column({ default: 'draft' })
  status!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @OneToMany(() => Question, (question) => question.quiz)
  questions!: Question[];

  @OneToMany(() => GameSession, (session) => session.quiz)
  sessions!: GameSession[];
}

@Entity()
@Index(['quizId', 'order'])
export class Question {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  quizId!: string;

  @ManyToOne(() => Quiz, (quiz) => quiz.questions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quizId' })
  quiz!: Quiz;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'int' })
  duration!: number;

  @Column({ type: 'text', nullable: true })
  explanation!: string | null;

  @Column({ type: 'int' })
  order!: number;

  @OneToMany(() => Answer, (answer) => answer.question)
  answers!: Answer[];

  @OneToMany(() => QuestionPowerUp, (link) => link.question)
  powerUps!: QuestionPowerUp[];
}

@Entity()
@Index(['questionId', 'position'])
export class Answer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  questionId!: string;

  @ManyToOne(() => Question, (question) => question.answers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'questionId' })
  question!: Question;

  @Column({ type: 'text' })
  content!: string;

  @Column({ default: false })
  isCorrect!: boolean;

  @Column({ type: 'int' })
  position!: number;
}

@Entity()
@Unique(['questionId', 'powerUpId'])
export class QuestionPowerUp {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  questionId!: string;

  @ManyToOne(() => Question, (question) => question.powerUps, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'questionId' })
  question!: Question;

  @Column()
  powerUpId!: string;

  @ManyToOne(() => PowerUp, (powerUp) => powerUp.questionLinks, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'powerUpId' })
  powerUp!: PowerUp;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  configuration!: Record<string, unknown>;
}

@Entity()
@Index(['roomCode'], { unique: true })
export class GameSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  quizId!: string;

  @ManyToOne(() => Quiz, (quiz) => quiz.sessions, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'quizId' })
  quiz!: Quiz;

  @Column({ length: 8 })
  roomCode!: string;

  @Column({ default: 'lobby' })
  status!: string;

  @Column({ default: 'classic' })
  mode!: string;

  @Column({ type: 'jsonb', nullable: true })
  duelState!: DuelState | null;

  @Column({ type: 'jsonb', nullable: true })
  playState!: PlayState | null;

  @Column({ type: 'int', default: -1 })
  currentQuestionIndex!: number;

  @Column({ type: 'jsonb', nullable: true })
  questionSnapshot!: LiveQuestion[] | null;

  @Column({ type: 'timestamptz', nullable: true })
  questionEndsAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  revealEndsAt!: Date | null;

  @Column({ type: 'int', nullable: true })
  pausedRemainingMs!: number | null;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt!: Date | null;

  @OneToMany(() => Player, (player) => player.session)
  players!: Player[];
}

@Entity()
@Unique(['sessionId', 'displayNameLower'])
export class Player {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  sessionId!: string;

  @ManyToOne(() => GameSession, (session) => session.players, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session!: GameSession;

  @Column()
  displayName!: string;

  @Column()
  displayNameLower!: string;

  @Column({ unique: true })
  sessionToken!: string;

  @Column({ type: 'int', default: 0 })
  totalScore!: number;

  @Column({ type: 'int', default: 5 })
  lives!: number;

  @Column({ default: 'offline' })
  connectionStatus!: string;

  @CreateDateColumn()
  joinedAt!: Date;

  @OneToMany(() => PlayerAnswer, (answer) => answer.player)
  answers!: PlayerAnswer[];
}

@Entity()
@Unique(['playerId', 'questionId', 'roundIndex'])
@Index(['questionId'])
export class PlayerAnswer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  playerId!: string;

  @ManyToOne(() => Player, (player) => player.answers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'playerId' })
  player!: Player;

  @Column()
  questionId!: string;

  @Column({ type: 'int', default: 0 })
  roundIndex!: number;

  @ManyToOne(() => Question, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'questionId' })
  question!: Question;

  @Column()
  selectedAnswerId!: string;

  @ManyToOne(() => Answer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'selectedAnswerId' })
  selectedAnswer!: Answer;

  @Column()
  isCorrect!: boolean;

  @Column({ type: 'int' })
  basePoints!: number;

  @Column({ type: 'int' })
  multiplier!: number;

  @Column({ type: 'int' })
  awardedPoints!: number;

  @Column({ default: true })
  scoreApplied!: boolean;

  @Column({ type: 'varchar', nullable: true })
  appliedPowerUp!: string | null;

  @Column({ type: 'int' })
  responseTime!: number;

  @CreateDateColumn()
  submittedAt!: Date;
}

@Entity()
@Unique(['sessionId', 'questionId', 'powerUpId'])
export class SessionPowerUp {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  sessionId!: string;

  @ManyToOne(() => GameSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session!: GameSession;

  @Column()
  questionId!: string;

  @ManyToOne(() => Question, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'questionId' })
  question!: Question;

  @Column()
  powerUpId!: string;

  @ManyToOne(() => PowerUp, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'powerUpId' })
  powerUp!: PowerUp;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  configuration!: Record<string, unknown>;

  @Column({ type: 'timestamptz', nullable: true })
  activatedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  deactivatedAt!: Date | null;
}
