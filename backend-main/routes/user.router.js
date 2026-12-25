const express = require("express");
const userController = require("../controllers/userController");
const authMiddleware = require("../middleware/authMiddleware");
const optionalAuthMiddleware = require("../middleware/optionalAuthMiddleware");

const userRouter = express.Router();

userRouter.get("/allUsers", userController.getAllUsers);
userRouter.post("/signup", userController.signup);
userRouter.post("/login", userController.login);
userRouter.get("/userProfile/:id", userController.getUserProfile);
userRouter.put("/updateProfile/:id", authMiddleware, userController.updateUserProfile);
userRouter.delete("/deleteProfile/:id", authMiddleware, userController.deleteUserProfile);
userRouter.get("/userStars/:id", optionalAuthMiddleware, userController.getStarredRepositories);
userRouter.put("/star/:userId/:repoId", authMiddleware, userController.starRepository);
userRouter.delete("/star/:userId/:repoId", authMiddleware, userController.unstarRepository);

module.exports = userRouter;
