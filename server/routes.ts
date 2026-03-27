import type { Express } from "express";
import { createServer, type Server } from "node:http";
import tmdbRoutes from "./routes/tmdb";
import reviewRoutes from "./routes/reviews";
import syncRoutes from "./routes/sync";
import referralRoutes from "./routes/referrals";
import adminRoutes from "./routes/admin";
import landingRoutes from "./routes/landing";
import priceRoutes from "./routes/prices";
import analyticsRoutes from "./routes/analytics";
import recommendationRoutes from "./routes/recommendations";
import friendRoutes from "./routes/friends";

export async function registerRoutes(app: Express): Promise<Server> {
  app.use(tmdbRoutes);
  app.use(reviewRoutes);
  app.use(syncRoutes);
  app.use(referralRoutes);
  app.use(adminRoutes);
  app.use(landingRoutes);
  app.use(priceRoutes);
  app.use(analyticsRoutes);
  app.use(recommendationRoutes);
  app.use(friendRoutes);

  return createServer(app);
}
