import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Answer,
  GameSession,
  PlayerAnswer,
  PowerUp,
  Question,
  QuestionPowerUp,
  Quiz,
  SessionPowerUp,
} from '../entities';
import { isPowerUpType, listPowerUpCatalog, QUESTION_CARDS, type PowerUpType } from '../powerups/power-up.registry';
import { CAPITALISM_QUESTIONS, CAPITALISM_QUIZ_DESCRIPTION, CAPITALISM_QUIZ_TITLE } from '../seed/capitalism-quiz';
import { QuestionInputDto } from './dto';

const LETTERS = ['A', 'B', 'C', 'D'];

@Injectable()
export class QuizService {
  constructor(
    @InjectRepository(Quiz) private readonly quizzes: Repository<Quiz>,
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(Answer) private readonly answers: Repository<Answer>,
    @InjectRepository(PowerUp) private readonly powerUps: Repository<PowerUp>,
    @InjectRepository(QuestionPowerUp) private readonly questionPowerUps: Repository<QuestionPowerUp>,
    @InjectRepository(GameSession) private readonly sessions: Repository<GameSession>,
    @InjectRepository(PlayerAnswer) private readonly playerAnswers: Repository<PlayerAnswer>,
    @InjectRepository(SessionPowerUp) private readonly sessionPowerUps: Repository<SessionPowerUp>,
  ) {}

  async ensureDefaultPowerUp() {
    for (const item of listPowerUpCatalog()) {
      const existing = await this.powerUps.findOne({ where: { type: item.type } });
      if (existing) {
        existing.name = item.name;
        existing.description = item.description;
        existing.isActive = true;
        await this.powerUps.save(existing);
        continue;
      }
      await this.powerUps.save(
        this.powerUps.create({
          name: item.name,
          type: item.type,
          description: item.description,
          configuration: {},
          isActive: true,
        }),
      );
    }
  }

  async ensureSampleQuiz() {
    const count = await this.quizzes.count();
    if (count > 0) return;
    const quiz = await this.create('Quantity and Quality Challenge', 'How an accumulation of quantity can turn into a new quality.');
    const samples: QuestionInputDto[] = [
      {
        content: 'Which statement correctly describes the law of quantity and quality?',
        duration: 20,
        explanation: 'Enough quantitative change produces a qualitative leap. Small changes add up until something becomes a new kind of thing.',
        answers: [
          { content: 'Quantity changes never affect quality.', isCorrect: false },
          { content: 'Accumulation of quantitative changes can lead to qualitative changes.', isCorrect: true },
          { content: 'Quality is completely independent of quantity.', isCorrect: false },
          { content: 'Quantity and quality have no relationship.', isCorrect: false },
        ],
        powerUps: [{ type: 'double_points', enabled: true }],
      },
      {
        content: 'Which example best shows quantity turning into quality?',
        duration: 20,
        explanation: 'A heap is not one grain of sand. The new quality appears only after the quantity has accumulated.',
        answers: [
          { content: 'One grain of sand is already called a heap.', isCorrect: false },
          { content: 'Adding grains of sand one by one can eventually produce a heap.', isCorrect: true },
          { content: 'Sand and heaps have nothing to do with each other.', isCorrect: false },
          { content: 'Quality always appears before any quantity exists.', isCorrect: false },
        ],
      },
      {
        content: 'Heating water until it becomes steam is best described as:',
        duration: 20,
        explanation: 'Temperature rises by degrees, which is a quantitative change, until the water changes state.',
        answers: [
          { content: 'A qualitative change after enough quantitative change in temperature.', isCorrect: true },
          { content: 'Proof that temperature and state are unrelated.', isCorrect: false },
          { content: 'A change of color with no change of state.', isCorrect: false },
          { content: 'A permanent loss of all heat.', isCorrect: false },
        ],
      },
      {
        content: 'What is 12 × 8?',
        duration: 15,
        explanation: '12 × 8 = 96. On a Double Points question, a correct answer doubles the score after the speed points.',
        answers: [
          { content: '84', isCorrect: false },
          { content: '96', isCorrect: true },
          { content: '108', isCorrect: false },
          { content: '112', isCorrect: false },
        ],
        powerUps: [{ type: 'double_points', enabled: true }],
      },
      {
        content: 'What do plant leaves release into the air during photosynthesis?',
        duration: 15,
        explanation: 'Photosynthesis uses light, water, and carbon dioxide, and it releases oxygen.',
        answers: [
          { content: 'Oxygen', isCorrect: true },
          { content: 'Helium', isCorrect: false },
          { content: 'Nitrogen only', isCorrect: false },
          { content: 'Carbon monoxide', isCorrect: false },
        ],
      },
    ];
    for (const sample of samples) {
      await this.addQuestion(quiz.id, sample);
    }
  }

  async ensureCapitalismQuiz() {
    await this.ensureDefaultPowerUp();
    let existing = await this.quizzes.findOne({ where: { title: CAPITALISM_QUIZ_TITLE } });
    if (!existing) {
      const quiz = await this.create(CAPITALISM_QUIZ_TITLE, CAPITALISM_QUIZ_DESCRIPTION);
      for (const item of CAPITALISM_QUESTIONS) {
        await this.addQuestion(quiz.id, item);
      }
      existing = await this.quizzes.findOne({ where: { id: quiz.id } });
    }
    if (!existing) return;
    existing.description = CAPITALISM_QUIZ_DESCRIPTION;
    await this.quizzes.save(existing);
    await this.assignCapitalismCards(existing.id);
  }

  private async assignCapitalismCards(quizId: string) {
    const plan: Record<number, PowerUpType> = {
      0: 'double_points',
      3: 'attack',
      5: 'steal',
      7: 'double_points',
      10: 'attack',
      12: 'steal',
      14: 'double_points',
      17: 'attack',
      19: 'steal',
    };
    const questions = await this.questions.find({ where: { quizId }, order: { order: 'ASC' } });
    for (const question of questions) {
      const type = plan[question.order];
      await this.syncPowerUps(question.id, type ? [{ type, enabled: true }] : []);
    }
  }

  list() {
    return this.quizzes.find({ order: { createdAt: 'DESC' } }).then(async (quizzes) =>
      Promise.all(quizzes.map(async (quiz) => ({
        ...this.quizSummary(quiz),
        questionCount: await this.questions.count({ where: { quizId: quiz.id } }),
      }))),
    );
  }

  async getOne(id: string) {
    const quiz = await this.requireQuiz(id);
    return this.serializeQuiz(quiz.id);
  }

  async create(title: string, description = '') {
    const quiz = await this.quizzes.save(
      this.quizzes.create({
        title: title.trim(),
        description: description.trim(),
        status: 'draft',
      }),
    );
    return this.serializeQuiz(quiz.id);
  }

  async update(id: string, input: { title?: string; description?: string }) {
    const quiz = await this.requireQuiz(id);
    if (input.title !== undefined) quiz.title = input.title.trim();
    if (input.description !== undefined) quiz.description = input.description.trim();
    await this.quizzes.save(quiz);
    return this.serializeQuiz(id);
  }

  async remove(id: string) {
    await this.requireQuiz(id);
    const sessions = await this.sessions.count({ where: { quizId: id } });
    if (sessions > 0) {
      throw new BadRequestException('This quiz already has game sessions and cannot be deleted.');
    }
    await this.quizzes.delete(id);
    return { ok: true };
  }

  async addQuestion(quizId: string, input: QuestionInputDto) {
    await this.requireQuiz(quizId);
    this.assertAnswers(input);
    const order = await this.questions.count({ where: { quizId } });
    const question = await this.questions.save(
      this.questions.create({
        quizId,
        content: input.content.trim(),
        duration: input.duration,
        explanation: input.explanation?.trim() || null,
        order,
      }),
    );
    await this.replaceAnswers(question.id, input.answers);
    await this.syncPowerUps(question.id, input.powerUps ?? []);
    await this.refreshStatus(quizId);
    return this.serializeQuiz(quizId);
  }

  async updateQuestion(questionId: string, input: QuestionInputDto) {
    const question = await this.questions.findOne({ where: { id: questionId } });
    if (!question) throw new NotFoundException('Question not found.');
    this.assertAnswers(input);
    question.content = input.content.trim();
    question.duration = input.duration;
    question.explanation = input.explanation?.trim() || null;
    await this.questions.save(question);
    await this.replaceAnswers(question.id, input.answers);
    await this.syncPowerUps(question.id, input.powerUps ?? []);
    await this.refreshStatus(question.quizId);
    return this.serializeQuiz(question.quizId);
  }

  async removeQuestion(questionId: string) {
    const question = await this.questions.findOne({ where: { id: questionId } });
    if (!question) throw new NotFoundException('Question not found.');
    const answered = await this.playerAnswers.count({ where: { questionId } });
    if (answered > 0) {
      throw new BadRequestException('This question has already been answered in a game and cannot be deleted.');
    }
    const used = await this.sessionPowerUps.count({ where: { questionId } });
    if (used > 0) {
      throw new BadRequestException('This question is part of a game session and cannot be deleted.');
    }
    await this.questions.delete(questionId);
    const remaining = await this.questions.find({ where: { quizId: question.quizId }, order: { order: 'ASC' } });
    for (let index = 0; index < remaining.length; index += 1) {
      remaining[index].order = index;
    }
    await this.questions.save(remaining);
    await this.refreshStatus(question.quizId);
    return this.serializeQuiz(question.quizId);
  }

  async reorder(quizId: string, questionIds: string[]) {
    const questions = await this.questions.find({ where: { quizId } });
    if (questionIds.length !== questions.length || new Set(questionIds).size !== questionIds.length) {
      throw new BadRequestException('Reorder must include every question exactly once.');
    }
    const known = new Set(questions.map((question) => question.id));
    if (questionIds.some((id) => !known.has(id))) {
      throw new BadRequestException('Reorder must include every question exactly once.');
    }
    for (let index = 0; index < questionIds.length; index += 1) {
      await this.questions.update({ id: questionIds[index] }, { order: index });
    }
    return this.serializeQuiz(quizId);
  }

  async catalog() {
    await this.ensureDefaultPowerUp();
    const stored = await this.powerUps.find();
    return listPowerUpCatalog().map((item) => {
      const row = stored.find((powerUp) => powerUp.type === item.type);
      return {
        ...item,
        id: row?.id ?? null,
        isActive: row?.isActive ?? false,
        formula: item.type === 'double_points' ? '(current score + speed points) × 2' : null,
      };
    });
  }

  private assertAnswers(input: QuestionInputDto) {
    const correct = input.answers.filter((answer) => answer.isCorrect);
    if (correct.length !== 1) {
      throw new BadRequestException('Each question needs exactly one correct answer.');
    }
  }

  private async replaceAnswers(questionId: string, inputs: QuestionInputDto['answers']) {
    const existing = await this.answers.find({ where: { questionId }, order: { position: 'ASC' } });
    const referenced = await this.playerAnswers.count({ where: { questionId } });
    if (referenced > 0 && existing.length === 4) {
      for (let index = 0; index < 4; index += 1) {
        existing[index].content = inputs[index].content.trim();
        existing[index].isCorrect = inputs[index].isCorrect;
        existing[index].position = index;
      }
      await this.answers.save(existing);
      return;
    }
    if (referenced > 0) {
      throw new BadRequestException('Answers that have already been used in a game cannot be replaced.');
    }
    await this.answers.delete({ questionId });
    await this.answers.save(
      inputs.map((answer, position) =>
        this.answers.create({
          questionId,
          content: answer.content.trim(),
          isCorrect: answer.isCorrect,
          position,
        }),
      ),
    );
  }

  private async syncPowerUps(questionId: string, assignments: QuestionInputDto['powerUps']) {
    const wanted = new Set(
      (assignments ?? []).filter((item) => item.enabled && isPowerUpType(item.type)).map((item) => item.type),
    );
    const current = await this.questionPowerUps.find({ where: { questionId }, relations: { powerUp: true } });
    for (const link of current) {
      if (!wanted.has(link.powerUp.type as PowerUpType)) {
        await this.questionPowerUps.delete(link.id);
      } else {
        wanted.delete(link.powerUp.type as PowerUpType);
      }
    }
    for (const type of wanted) {
      const powerUp = await this.powerUps.findOne({ where: { type } });
      if (!powerUp) throw new BadRequestException('That power-up is not available.');
      await this.questionPowerUps.save(
        this.questionPowerUps.create({
          questionId,
          powerUpId: powerUp.id,
          configuration: {},
        }),
      );
    }
  }

  private async refreshStatus(quizId: string) {
    const questions = await this.questions.find({ where: { quizId }, relations: { answers: true } });
    const playable =
      questions.length > 0 &&
      questions.every(
        (question) =>
          question.answers.length === 4 && question.answers.filter((answer) => answer.isCorrect).length === 1,
      );
    await this.quizzes.update({ id: quizId }, { status: playable ? 'ready' : 'draft' });
  }

  private async requireQuiz(id: string) {
    const quiz = await this.quizzes.findOne({ where: { id } });
    if (!quiz) throw new NotFoundException('Quiz not found.');
    return quiz;
  }

  private quizSummary(quiz: Quiz) {
    return {
      id: quiz.id,
      title: quiz.title,
      description: quiz.description,
      status: quiz.status,
      createdAt: quiz.createdAt,
    };
  }

  private async serializeQuiz(id: string) {
    const quiz = await this.requireQuiz(id);
    const questions = await this.questions.find({
      where: { quizId: id },
      relations: { answers: true, powerUps: { powerUp: true } },
      order: { order: 'ASC' },
    });
    const catalog = await this.catalog();
    const globalDouble = catalog.find((item) => item.type === 'double_points');
    const serializedQuestions = questions
      .sort((a, b) => a.order - b.order)
      .map((question) => {
        const doubleLink = question.powerUps.find((link) =>
          link.powerUp?.type === 'double_points' || link.powerUp?.type === 'attack' || link.powerUp?.type === 'steal',
        );
        const answers = [...question.answers].sort((a, b) => a.position - b.position);
        return {
          id: question.id,
          content: question.content,
          duration: question.duration,
          explanation: question.explanation,
          order: question.order,
          answers: answers.map((answer) => ({
            id: answer.id,
            content: answer.content,
            isCorrect: answer.isCorrect,
            position: answer.position,
            label: LETTERS[answer.position] ?? '?',
          })),
          powerUp: doubleLink
            ? {
                type: (doubleLink.powerUp.type === 'attack' || doubleLink.powerUp.type === 'steal'
                  ? doubleLink.powerUp.type
                  : 'double_points') as 'double_points' | 'attack' | 'steal',
                name: QUESTION_CARDS[doubleLink.powerUp.type as PowerUpType]?.name ?? doubleLink.powerUp.name,
                enabled: true,
                globallyEnabled: Boolean(globalDouble?.isActive),
                status: globalDouble?.isActive ? 'Enabled' : 'Disabled',
              }
            : null,
        };
      });
    return {
      ...this.quizSummary(quiz),
      questionCount: serializedQuestions.length,
      powerUps: catalog,
      specialRules: serializedQuestions
        .filter((question) => question.powerUp)
        .map((question) => ({
          questionId: question.id,
          questionNumber: question.order + 1,
          specialFunction: question.powerUp?.name ?? 'Double Points x2',
          status: question.powerUp?.status,
        })),
      questions: serializedQuestions,
    };
  }
}
