const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/userModel");
const Repository = require("../models/repoModel");
const { canViewRepo } = require("../utils/visibility");

async function signup(req, res) {
  const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  try {
    if (!username || !email || !password) {
      return res
        .status(400)
        .json({ message: "Username, email, and password are required." });
    }

    const existing = await User.findOne({ $or: [{ username }, { email }] });
    if (existing) {
      if (existing.username === username) {
        return res
          .status(409)
          .json({ message: "Username is already taken. Please choose another one." });
      }
      return res
        .status(409)
        .json({ message: "An account with this email already exists. Try signing in instead." });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username,
      email,
      password: hashedPassword,
      repositories: [],
      followedUsers: [],
      starRepos: [],
    });

    const saved = await newUser.save();

    const token = jwt.sign(
      { id: saved._id },
      process.env.JWT_SECRET_KEY,
      { expiresIn: "7d" }
    );
    res.json({ token, userId: saved._id });
  } catch (err) {
    console.error("Error during signup : ", err.message);
    res.status(500).send("Server error");
  }
}

async function login(req, res) {
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials!" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials!" });
    }

    const token = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET_KEY,
      { expiresIn: "7d" }
    );
    res.json({ token, userId: user._id });
  } catch (err) {
    console.error("Error during login : ", err.message);
    res.status(500).send("Server error!");
  }
}

async function getAllUsers(req, res) {
  try {
    const users = await User.find({}).select("-password");
    res.json(users);
  } catch (err) {
    console.error("Error during fetching : ", err.message);
    res.status(500).send("Server error!");
  }
}

async function getUserProfile(req, res) {
  const currentID = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(currentID)) {
    return res.status(400).json({ message: "Invalid user ID!" });
  }

  try {
    const user = await User.findById(currentID).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found!" });
    }
    res.json(user);
  } catch (err) {
    console.error("Error during fetching : ", err.message);
    res.status(500).send("Server error!");
  }
}

async function updateUserProfile(req, res) {
  const currentID = req.params.id;
  if (String(req.userId) !== String(currentID)) {
    return res.status(403).json({ message: "Forbidden." });
  }

  const { email, password } = req.body;
  try {
    const updateFields = {};
    if (email) updateFields.email = email;
    if (password) {
      const salt = await bcrypt.genSalt(10);
      updateFields.password = await bcrypt.hash(password, salt);
    }

    const updated = await User.findByIdAndUpdate(
      currentID,
      { $set: updateFields },
      { new: true }
    ).select("-password");

    if (!updated) {
      return res.status(404).json({ message: "User not found!" });
    }
    res.json(updated);
  } catch (err) {
    console.error("Error during updating : ", err.message);
    res.status(500).send("Server error!");
  }
}

async function deleteUserProfile(req, res) {
  const currentID = req.params.id;
  if (String(req.userId) !== String(currentID)) {
    return res.status(403).json({ message: "Forbidden." });
  }

  try {
    const deleted = await User.findByIdAndDelete(currentID);
    if (!deleted) {
      return res.status(404).json({ message: "User not found!" });
    }
    res.json({ message: "User Profile Deleted!" });
  } catch (err) {
    console.error("Error during deleting : ", err.message);
    res.status(500).send("Server error!");
  }
}

async function getStarredRepositories(req, res) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid user ID!" });
  }

  try {
    const user = await User.findById(id).select("starRepos");
    if (!user) {
      return res.status(404).json({ message: "User not found!" });
    }

    const repositories = await Repository.find({
      _id: { $in: user.starRepos || [] },
    }).select("-slotRequests");

    const visible = repositories.filter((repo) =>
      canViewRepo(repo, req.userId)
    );
    res.json({ repositories: visible });
  } catch (err) {
    console.error("Error during fetching starred repositories : ", err.message);
    res.status(500).send("Server error!");
  }
}

async function starRepository(req, res) {
  const { userId, repoId } = req.params;
  if (String(req.userId) !== String(userId)) {
    return res.status(403).json({ message: "Forbidden." });
  }
  if (
    !mongoose.Types.ObjectId.isValid(userId) ||
    !mongoose.Types.ObjectId.isValid(repoId)
  ) {
    return res.status(400).json({ message: "Invalid user or repository ID!" });
  }

  try {
    const repo = await Repository.findById(repoId);
    if (!repo || !canViewRepo(repo, req.userId)) {
      return res.status(404).json({ message: "Repository not found!" });
    }

    const updated = await User.findByIdAndUpdate(userId, {
      $addToSet: { starRepos: repoId },
    });
    if (!updated) {
      return res.status(404).json({ message: "User not found!" });
    }

    res.json({ message: "Repository starred!" });
  } catch (err) {
    console.error("Error during starring repository : ", err.message);
    res.status(500).send("Server error!");
  }
}

async function unstarRepository(req, res) {
  const { userId, repoId } = req.params;
  if (String(req.userId) !== String(userId)) {
    return res.status(403).json({ message: "Forbidden." });
  }
  if (
    !mongoose.Types.ObjectId.isValid(userId) ||
    !mongoose.Types.ObjectId.isValid(repoId)
  ) {
    return res.status(400).json({ message: "Invalid user or repository ID!" });
  }

  try {
    const updated = await User.findByIdAndUpdate(userId, {
      $pull: { starRepos: repoId },
    });
    if (!updated) {
      return res.status(404).json({ message: "User not found!" });
    }

    res.json({ message: "Repository unstarred!" });
  } catch (err) {
    console.error("Error during unstarring repository : ", err.message);
    res.status(500).send("Server error!");
  }
}

module.exports = {
  getAllUsers,
  signup,
  login,
  getUserProfile,
  updateUserProfile,
  deleteUserProfile,
  getStarredRepositories,
  starRepository,
  unstarRepository,
};
