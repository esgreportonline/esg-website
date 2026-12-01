import { Module } from "@nestjs/common";

import { ReportsModule } from "../reports/reports.module.js";
import { CustomersController } from "./customers.controller.js";
import { CustomersService } from "./customers.service.js";

@Module({
  imports: [ReportsModule],
  controllers: [CustomersController],
  providers: [CustomersService],
})
export class CustomersModule {}
