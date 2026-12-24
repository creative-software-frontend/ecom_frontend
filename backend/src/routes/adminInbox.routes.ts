import { Router } from "express";
import {
  createInboxAgent,
  createInboxChannel,
  createInboxConversation,
  createInboxMessage,
  createInboxTeam,
  deleteInboxAgent,
  deleteInboxChannel,
  deleteInboxTeam,
  getInboxConversationById,
  getInboxReports,
  listInboxAgents,
  listInboxChannels,
  listInboxConversations,
  listInboxTeams,
  updateInboxAgent,
  updateInboxChannel,
  updateInboxConversation,
  updateInboxTeam,
} from "../controllers/adminInbox.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";

export const adminInboxRoutes = Router();

adminInboxRoutes.use(requireAuth);

adminInboxRoutes.get(
  "/channels",
  requirePermission("marketing", "read"),
  listInboxChannels,
);
adminInboxRoutes.post(
  "/channels",
  requirePermission("marketing", "create"),
  createInboxChannel,
);
adminInboxRoutes.patch(
  "/channels/:id",
  requirePermission("marketing", "update"),
  updateInboxChannel,
);
adminInboxRoutes.delete(
  "/channels/:id",
  requirePermission("marketing", "delete"),
  deleteInboxChannel,
);

adminInboxRoutes.get(
  "/conversations",
  requirePermission("marketing", "read"),
  listInboxConversations,
);
adminInboxRoutes.post(
  "/conversations",
  requirePermission("marketing", "create"),
  createInboxConversation,
);
adminInboxRoutes.get(
  "/conversations/:id",
  requirePermission("marketing", "read"),
  getInboxConversationById,
);
adminInboxRoutes.patch(
  "/conversations/:id",
  requirePermission("marketing", "update"),
  updateInboxConversation,
);
adminInboxRoutes.post(
  "/conversations/:id/messages",
  requirePermission("marketing", "create"),
  createInboxMessage,
);

adminInboxRoutes.get(
  "/agents",
  requirePermission("marketing", "read"),
  listInboxAgents,
);
adminInboxRoutes.post(
  "/agents",
  requirePermission("marketing", "create"),
  createInboxAgent,
);
adminInboxRoutes.patch(
  "/agents/:id",
  requirePermission("marketing", "update"),
  updateInboxAgent,
);
adminInboxRoutes.delete(
  "/agents/:id",
  requirePermission("marketing", "delete"),
  deleteInboxAgent,
);

adminInboxRoutes.get(
  "/teams",
  requirePermission("marketing", "read"),
  listInboxTeams,
);
adminInboxRoutes.post(
  "/teams",
  requirePermission("marketing", "create"),
  createInboxTeam,
);
adminInboxRoutes.patch(
  "/teams/:id",
  requirePermission("marketing", "update"),
  updateInboxTeam,
);
adminInboxRoutes.delete(
  "/teams/:id",
  requirePermission("marketing", "delete"),
  deleteInboxTeam,
);

adminInboxRoutes.get(
  "/reports",
  requirePermission("marketing", "read"),
  getInboxReports,
);

export default adminInboxRoutes;
