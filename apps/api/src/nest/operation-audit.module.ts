import { Module, type DynamicModule } from "@nestjs/common";
import { OperationAuditController } from "./operation-audit.controller.js";
import { OPERATION_AUDIT_OPERATIONS } from "../modules/audit/prisma-operation-audit.service.js";
import { TRUSTED_AUTH_PROVIDER, type ApiAppOptions } from "./api-tokens.js";
@Module({})
export class OperationAuditModule {
  static register(options: ApiAppOptions): DynamicModule {
    return {
      module: OperationAuditModule,
      controllers: [OperationAuditController],
      providers: [
        { provide: OPERATION_AUDIT_OPERATIONS, useValue: options.operationAuditOperations },
        {
          provide: TRUSTED_AUTH_PROVIDER,
          useValue: options.getTrustedAuthResult ?? (() => undefined),
        },
      ],
    };
  }
}
