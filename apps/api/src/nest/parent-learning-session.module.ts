import { Module, type DynamicModule } from "@nestjs/common";
import {
  PARENT_LEARNING_SESSION_OPERATIONS,
  PARENT_LEARNING_PRACTICE_ENABLED,
  TRUSTED_AUTH_PROVIDER,
  type ApiAppOptions,
} from "./api-tokens.js";
import { ParentLearningSessionController } from "./parent-learning-session.controller.js";

@Module({})
export class ParentLearningSessionModule {
  public static register(options: ApiAppOptions): DynamicModule {
    return {
      module: ParentLearningSessionModule,
      controllers: [ParentLearningSessionController],
      providers: [
        {
          provide: PARENT_LEARNING_SESSION_OPERATIONS,
          useValue: options.parentLearningSessionOperations,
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
