const express = require("express");
const chatController = require("../controllers/chatController");
const authMiddleware = require("../middleware/authMiddleware");

const chatRouter = express.Router();

chatRouter.post("/ai-chat", authMiddleware, chatController.chatWithAi);

module.exports = chatRouter;
