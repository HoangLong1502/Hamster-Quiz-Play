import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { CreateQuizDto, QuestionInputDto, ReorderDto, UpdateQuizDto } from './dto';
import { QuizService } from './quiz.service';

@Controller()
export class QuizController {
  constructor(private readonly quizzes: QuizService) {}

  @Get('quizzes')
  list() {
    return this.quizzes.list();
  }

  @Post('quizzes')
  create(@Body() body: CreateQuizDto) {
    return this.quizzes.create(body.title, body.description);
  }

  @Get('quizzes/:id')
  getOne(@Param('id') id: string) {
    return this.quizzes.getOne(id);
  }

  @Patch('quizzes/:id')
  update(@Param('id') id: string, @Body() body: UpdateQuizDto) {
    return this.quizzes.update(id, body);
  }

  @Delete('quizzes/:id')
  remove(@Param('id') id: string) {
    return this.quizzes.remove(id);
  }

  @Post('quizzes/:id/questions')
  addQuestion(@Param('id') id: string, @Body() body: QuestionInputDto) {
    return this.quizzes.addQuestion(id, body);
  }

  @Patch('questions/:id')
  updateQuestion(@Param('id') id: string, @Body() body: QuestionInputDto) {
    return this.quizzes.updateQuestion(id, body);
  }

  @Delete('questions/:id')
  removeQuestion(@Param('id') id: string) {
    return this.quizzes.removeQuestion(id);
  }

  @Post('quizzes/:id/reorder')
  reorder(@Param('id') id: string, @Body() body: ReorderDto) {
    return this.quizzes.reorder(id, body.questionIds);
  }

  @Get('powerups')
  powerUps() {
    return this.quizzes.catalog();
  }
}
