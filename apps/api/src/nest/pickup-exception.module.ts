import { Module, type DynamicModule } from "@nestjs/common";
import { PICKUP_EXCEPTION_OPERATIONS } from "../modules/pickup/prisma-pickup-exception.service.js";
import { TRUSTED_AUTH_PROVIDER, type ApiAppOptions } from "./api-tokens.js";
import { PickupExceptionController } from "./pickup-exception.controller.js";

@Module({})
export class PickupExceptionModule {
  static register(options: ApiAppOptions): DynamicModule {
    return {
      module: PickupExceptionModule,
      controllers: [PickupExceptionController],
      providers: [
        { provide: PICKUP_EXCEPTION_OPERATIONS, useValue: options.pickupExceptionOperations },
        {
          provide: TRUSTED_AUTH_PROVIDER,
          useValue: options.getTrustedAuthResult ?? (() => undefined),
        },
      ],
    };
  }
}
