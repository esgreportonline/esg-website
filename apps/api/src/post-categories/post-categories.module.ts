import { Module } from "@nestjs/common";

import { AdminPostCategoriesController, PostCategoriesController } from "./post-categories.controller.js";
import { PostCategoriesService } from "./post-categories.service.js";

@Module({
  controllers: [PostCategoriesController, AdminPostCategoriesController],
  providers: [PostCategoriesService],
})
export class PostCategoriesModule {}
