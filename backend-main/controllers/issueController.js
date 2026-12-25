const Issue = require("../models/issueModel");
const Repository = require("../models/repoModel");
const { canViewRepo, getOwnerId } = require("../utils/visibility");

async function createIssue(req, res) {
  const { title, description, repository } = req.body;
  const repoId = req.params.id || repository;

  try {
    if (!title || !description || !repoId) {
      return res
        .status(400)
        .json({ error: "Title, description, and repository are required." });
    }

    const repo = await Repository.findById(repoId);
    if (!repo || !canViewRepo(repo, req.userId)) {
      return res.status(404).json({ error: "Repository not found!" });
    }

    const issue = new Issue({
      title,
      description,
      repository: repoId,
    });

    await issue.save();
    res.status(201).json(issue);
  } catch (err) {
    console.error("Error during issue creation : ", err.message);
    res.status(500).send("Server error");
  }
}

// Loads the issue's repository and returns it only if the requester owns it
async function loadOwnedRepoForIssue(issue, userId) {
  const repo = await Repository.findById(issue.repository);
  if (!repo || getOwnerId(repo) !== String(userId)) return null;
  return repo;
}

async function updateIssueById(req, res) {
  const { id } = req.params;
  const { title, description, status } = req.body;
  try {
    const issue = await Issue.findById(id);
    if (!issue) {
      return res.status(404).json({ error: "Issue not found!" });
    }

    const ownedRepo = await loadOwnedRepoForIssue(issue, req.userId);
    if (!ownedRepo) {
      return res.status(403).json({ error: "Only the repository owner can edit issues." });
    }

    if (title !== undefined) issue.title = title;
    if (description !== undefined) issue.description = description;
    if (status !== undefined) issue.status = status;

    await issue.save();
    res.json({ message: "Issue updated", issue });
  } catch (err) {
    console.error("Error during issue updation : ", err.message);
    res.status(500).send("Server error");
  }
}

async function deleteIssueById(req, res) {
  const { id } = req.params;

  try {
    const issue = await Issue.findById(id);
    if (!issue) {
      return res.status(404).json({ error: "Issue not found!" });
    }

    const ownedRepo = await loadOwnedRepoForIssue(issue, req.userId);
    if (!ownedRepo) {
      return res.status(403).json({ error: "Only the repository owner can delete issues." });
    }

    await Issue.findByIdAndDelete(id);
    res.json({ message: "Issue deleted" });
  } catch (err) {
    console.error("Error during issue deletion : ", err.message);
    res.status(500).send("Server error");
  }
}

async function getAllIssues(req, res) {
  const repoId = req.params.id || req.query.repository;

  try {
    if (!repoId) {
      return res.status(400).json({ error: "Repository ID is required." });
    }

    const repo = await Repository.findById(repoId);
    if (!repo || !canViewRepo(repo, req.userId)) {
      return res.status(404).json({ error: "Repository not found!" });
    }

    const issues = await Issue.find({ repository: repoId }).sort({ createdAt: -1 });
    res.status(200).json(issues);
  } catch (err) {
    console.error("Error during issue fetching : ", err.message);
    res.status(500).send("Server error");
  }
}

async function getIssueById(req, res) {
  const { id } = req.params;
  try {
    const issue = await Issue.findById(id);
    if (!issue) {
      return res.status(404).json({ error: "Issue not found!" });
    }

    const repo = await Repository.findById(issue.repository);
    if (!repo || !canViewRepo(repo, req.userId)) {
      return res.status(404).json({ error: "Issue not found!" });
    }

    res.json(issue);
  } catch (err) {
    console.error("Error during issue fetching : ", err.message);
    res.status(500).send("Server error");
  }
}

module.exports = {
  createIssue,
  updateIssueById,
  deleteIssueById,
  getAllIssues,
  getIssueById,
};
