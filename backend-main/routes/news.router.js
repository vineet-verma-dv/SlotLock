const express = require("express");
const newsController = require("../controllers/newsController");

const newsRouter = express.Router();

newsRouter.get("/ai-news", newsController.getAiNews);

module.exports = newsRouter;
