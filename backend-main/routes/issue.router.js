const express = require("express");
const issueController = require("../controllers/issueController");
const authMiddleware = require("../middleware/authMiddleware");
const optionalAuthMiddleware = require("../middleware/optionalAuthMiddleware");

const issueRouter = express.Router();

issueRouter.post("/issue/create", authMiddleware, issueController.createIssue);
issueRouter.post("/issue/create/:id", authMiddleware, issueController.createIssue);
issueRouter.put("/issue/update/:id", authMiddleware, issueController.updateIssueById);
issueRouter.delete("/issue/delete/:id", authMiddleware, issueController.deleteIssueById);
issueRouter.get("/issue/all/:id", optionalAuthMiddleware, issueController.getAllIssues);
issueRouter.get("/issue/all", optionalAuthMiddleware, issueController.getAllIssues);
issueRouter.get("/issue/:id", optionalAuthMiddleware, issueController.getIssueById);

module.exports = issueRouter;
