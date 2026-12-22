import { Module } from "@nestjs/common";

import { AdminFeaturedClientsController, FeaturedClientsController } from "./featured-clients.controller.js";
import { FeaturedClientsService } from "./featured-clients.service.js";

@Module({
  controllers: [FeaturedClientsController, AdminFeaturedClientsController],
  providers: [FeaturedClientsService],
})
export class FeaturedClientsModule {}
