const express = require("express");
const socialController = require("../controllers/socialController");
const authMiddleware = require("../middleware/authMiddleware");

const socialRouter = express.Router();

socialRouter.get("/social/status/:targetUserId", authMiddleware, socialController.getSocialStatus);
socialRouter.post("/social/connect/:targetUserId", authMiddleware, socialController.sendConnectionRequest);
socialRouter.post("/social/connect/:fromUserId/accept", authMiddleware, socialController.acceptConnectionRequest);
socialRouter.post("/social/connect/:fromUserId/decline", authMiddleware, socialController.declineConnectionRequest);
socialRouter.get("/social/requests", authMiddleware, socialController.getMySocialRequests);

socialRouter.get("/messages/conversations", authMiddleware, socialController.getConversations);
socialRouter.get("/messages/:otherUserId", authMiddleware, socialController.getMessagesWithUser);
socialRouter.post("/messages/:otherUserId", authMiddleware, socialController.sendDirectMessage);

module.exports = socialRouter;
