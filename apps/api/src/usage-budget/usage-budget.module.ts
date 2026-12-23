import { Global, Module } from "@nestjs/common";

import { UsageBudgetService } from "./usage-budget.service.js";

@Global()
@Module({
  providers: [UsageBudgetService],
  exports: [UsageBudgetService],
})
export class UsageBudgetModule {}
