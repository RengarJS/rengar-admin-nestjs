import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiController } from './api.controller.js';
import { ApiService } from './api.service.js';
import { ApiEntity } from './entities/api.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([ApiEntity])],
  controllers: [ApiController],
  providers: [ApiService],
})
export class ApiModule {}
