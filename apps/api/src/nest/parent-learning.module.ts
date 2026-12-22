import { Module, type DynamicModule } from "@nestjs/common";
import {
  PARENT_LEARNING_OPERATIONS,
  PARENT_LEARNING_PRACTICE_ENABLED,
  TRUSTED_AUTH_PROVIDER,
  type ApiAppOptions,
} from "./api-tokens.js";
import { ParentLearningController } from "./parent-learning.controller.js";

@Module({})
export class ParentLearningModule {
  public static register(options: ApiAppOptions): DynamicModule {
    return {
      module: ParentLearningModule,
      controllers: [ParentLearningController],
      providers: [
        {
          provide: PARENT_LEARNING_OPERATIONS,
          useValue: options.parentLearningOperations,
        },
        { provide: PARENT_LEARNING_PRACTICE_ENABLED, useValue: options.parentLearningPracticeEnabled !== false },
        {
          provide: TRUSTED_AUTH_PROVIDER,
          useValue: options.getTrustedAuthResult ?? (() => undefined),
        },
      ],
    };
  }
}
