import { Module, type DynamicModule } from "@nestjs/common";
import { SUPPLY_REQUEST_OPERATIONS } from "../modules/supplies/prisma-supply-request.service.js";
import { TRUSTED_AUTH_PROVIDER, type ApiAppOptions } from "./api-tokens.js";
import { SupplyRequestController } from "./supply-request.controller.js";

@Module({})
export class SupplyRequestModule {
  static register(options: ApiAppOptions): DynamicModule {
    return {
      module: SupplyRequestModule,
      controllers: [SupplyRequestController],
      providers: [
        { provide: SUPPLY_REQUEST_OPERATIONS, useValue: options.supplyOperations },
        {
          provide: TRUSTED_AUTH_PROVIDER,
          useValue: options.getTrustedAuthResult ?? (() => undefined),
        },
      ],
    };
  }
}
