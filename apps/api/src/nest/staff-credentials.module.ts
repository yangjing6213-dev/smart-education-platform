import { Module, type DynamicModule } from "@nestjs/common";
import { StaffCredentialsController } from "./staff-credentials.controller.js";
import { STAFF_CREDENTIALS_OPERATIONS } from "../modules/staff-credentials/prisma-staff-credentials.service.js";
import { TRUSTED_AUTH_PROVIDER, type ApiAppOptions } from "./api-tokens.js";
@Module({})
export class StaffCredentialsModule {
  static register(options: ApiAppOptions): DynamicModule {
    return {
      module: StaffCredentialsModule,
      controllers: [StaffCredentialsController],
      providers: [
        { provide: STAFF_CREDENTIALS_OPERATIONS, useValue: options.staffCredentialsOperations },
        {
          provide: TRUSTED_AUTH_PROVIDER,
          useValue: options.getTrustedAuthResult ?? (() => undefined),
        },
      ],
    };
  }
}
