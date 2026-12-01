import { Module, type DynamicModule } from "@nestjs/common";
import { CAMPUS_STATISTICS_OPERATIONS } from "../modules/statistics/prisma-campus-statistics.service.js";
import { TRUSTED_AUTH_PROVIDER, type ApiAppOptions } from "./api-tokens.js";
import { CampusStatisticsController } from "./campus-statistics.controller.js";

@Module({})
export class CampusStatisticsModule {
  static register(options: ApiAppOptions): DynamicModule {
    return {
      module: CampusStatisticsModule,
      controllers: [CampusStatisticsController],
      providers: [
        { provide: CAMPUS_STATISTICS_OPERATIONS, useValue: options.campusStatisticsOperations },
        {
          provide: TRUSTED_AUTH_PROVIDER,
          useValue: options.getTrustedAuthResult ?? (() => undefined),
        },
      ],
    };
  }
}
