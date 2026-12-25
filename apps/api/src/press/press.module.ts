import { Module } from "@nestjs/common";

import { AdminPressController, PressController } from "./press.controller.js";
import { PressService } from "./press.service.js";

@Module({
  controllers: [PressController, AdminPressController],
  providers: [PressService],
})
export class PressModule {}
