const express = require("express");
const repoController = require("../controllers/repoController");
const authMiddleware = require("../middleware/authMiddleware");
const optionalAuthMiddleware = require("../middleware/optionalAuthMiddleware");

const repoRouter = express.Router();

repoRouter.get("/dashboard/inbox", authMiddleware, repoController.getDashboardInbox);
repoRouter.post("/repo/create", authMiddleware, repoController.createRepository);
repoRouter.get("/repo/all", optionalAuthMiddleware, repoController.getAllRepositories);
repoRouter.get("/repo/:id", optionalAuthMiddleware, repoController.fetchRepositoryById);
repoRouter.get("/repo/name/:name", optionalAuthMiddleware, repoController.fetchRepositoryByName);
repoRouter.get("/repo/user/:userID", optionalAuthMiddleware, repoController.fetchRepositoriesForCurrentUser);
repoRouter.put("/repo/update/:id", authMiddleware, repoController.updateRepositoryById);
repoRouter.delete("/repo/delete/:id", authMiddleware, repoController.deleteRepositoryById);
repoRouter.patch("/repo/toggle/:id", authMiddleware, repoController.toggleVisibilityById);
repoRouter.post("/repo/:id/slot", authMiddleware, repoController.lockSlot);
repoRouter.delete("/repo/:id/slot/:slotId", authMiddleware, repoController.releaseSlot);
repoRouter.post("/repo/:id/slot-requests", authMiddleware, repoController.requestSlot);
repoRouter.patch("/repo/:id/slot-requests/:requestId", authMiddleware, repoController.decideSlotRequest);
repoRouter.post("/repo/:id/files", authMiddleware, repoController.uploadFiles);
repoRouter.delete("/repo/:id/files/:fileId", authMiddleware, repoController.deleteFile);
repoRouter.get("/repo/:id/slot-status", optionalAuthMiddleware, repoController.getSlotStatus);
repoRouter.post("/repo/:id/commits", authMiddleware, repoController.createCommit);
repoRouter.post("/repo/:id/commits/:commitId/revert", authMiddleware, repoController.revertToCommit);
repoRouter.post("/repo/:id/fork", authMiddleware, repoController.forkRepository);
repoRouter.post("/repo/:id/pulls", authMiddleware, repoController.createPullRequest);
repoRouter.patch("/repo/:id/pulls/:prId", authMiddleware, repoController.decidePullRequest);

module.exports = repoRouter;
