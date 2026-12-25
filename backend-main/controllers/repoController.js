const mongoose = require("mongoose");
const crypto = require("crypto");
const Repository = require("../models/repoModel");
const User = require("../models/userModel");
const Issue = require("../models/issueModel");
const { canViewRepo, visibleRepoFilter, getOwnerId } = require("../utils/visibility");

const SLOT_PURPOSES = ["Deploy Window", "Code Review", "Pair Programming", "Focus Lock"];

function clampDuration(minutes) {
  return Math.max(5, Math.min(240, Number(minutes) || 30));
}

function makeCommitHash() {
  return crypto.randomBytes(4).toString("hex").slice(0, 7);
}

function snapshotFiles(files) {
  return (files || []).map((f) => ({
    name: f.name,
    content: f.content,
    size: f.size || 0,
    mimeType: f.mimeType || "text/plain",
  }));
}

// Slots booked before holders were recorded belong to the repository owner
function slotHolderId(repo, slot) {
  return slot.lockedById ? String(slot.lockedById) : getOwnerId(repo);
}

function getActiveSlot(repo) {
  const now = Date.now();
  return (
    (repo.slots || []).find((s) => new Date(s.expiresAt).getTime() > now) ||
    null
  );
}

// Returns the active slot only when someone other than userId holds it
function getBlockingSlot(repo, userId) {
  const active = getActiveSlot(repo);
  if (!active) return null;
  return slotHolderId(repo, active) === String(userId) ? null : active;
}

function sendLocked(res, slot) {
  return res.status(423).json({
    error: `Repository is locked by ${slot.lockedBy} for "${slot.label}" (${slot.purpose}). Changes are blocked until the slot ends or the owner releases it.`,
    lockedBy: slot.lockedBy,
    purpose: slot.purpose,
    label: slot.label,
    lockedUntil: slot.expiresAt,
  });
}

// Owners see every slot request; anyone else only sees the ones they sent
function viewForUser(repo, viewerId) {
  const obj = repo.toObject ? repo.toObject() : repo;
  if (viewerId && getOwnerId(obj) === String(viewerId)) return obj;
  return {
    ...obj,
    slotRequests: (obj.slotRequests || []).filter(
      (r) => viewerId && String(r.requester) === String(viewerId)
    ),
  };
}

async function createRepository(req, res) {
  const { name, issues, content, description, visibility } = req.body;
  const owner = req.userId;

  try {
    if (!name) {
      return res.status(400).json({ error: "Repository name is required!" });
    }

    if (!mongoose.Types.ObjectId.isValid(owner)) {
      return res.status(400).json({ error: "Invalid User ID!" });
    }

    const newRepository = new Repository({
      name,
      description,
      visibility,
      owner,
      content,
      issues,
    });

    const result = await newRepository.save();

    res.status(201).json({
      message: "Repository created!",
      repositoryID: result._id,
    });
  } catch (err) {
    console.error("Error during repository creation : ", err.message);
    res.status(500).send("Server error");
  }
}

async function getAllRepositories(req, res) {
  try {
    const repositories = await Repository.find(visibleRepoFilter(req.userId))
      .select("-slotRequests -commits -pullRequests")
      .populate("owner", "-password")
      .populate("issues");

    res.json(repositories);
  } catch (err) {
    console.error("Error during fetching repositories : ", err.message);
    res.status(500).send("Server error");
  }
}

async function fetchRepositoryById(req, res) {
  const { id } = req.params;
  try {
    const repository = await Repository.find({ _id: id })
      .populate("owner", "-password")
      .populate("issues");

    // Private repos look like "not found" to anyone except the owner
    const visible = repository.filter((repo) => canViewRepo(repo, req.userId));
    if (visible.length === 0) {
      return res.status(404).json({ error: "Repository not found!" });
    }

    res.json(visible.map((repo) => viewForUser(repo, req.userId)));
  } catch (err) {
    console.error("Error during fetching repository : ", err.message);
    res.status(500).send("Server error");
  }
}

async function fetchRepositoryByName(req, res) {
  const { name } = req.params;
  try {
    const repository = await Repository.find({
      $and: [{ name }, visibleRepoFilter(req.userId)],
    })
      .select("-slotRequests")
      .populate("owner", "-password")
      .populate("issues");

    res.json(repository);
  } catch (err) {
    console.error("Error during fetching repository : ", err.message);
    res.status(500).send("Server error");
  }
}

async function fetchRepositoriesForCurrentUser(req, res) {
  const { userID } = req.params;

  try {
    const repositories = await Repository.find({
      $and: [{ owner: userID }, visibleRepoFilter(req.userId)],
    }).select("-slotRequests");

    if (!repositories || repositories.length == 0) {
      return res.status(404).json({ error: "User Repositories not found!" });
    }
    res.json({ message: "Repositories found!", repositories });
  } catch (err) {
    console.error("Error during fetching user repositories : ", err.message);
    res.status(500).send("Server error");
  }
}

async function updateRepositoryById(req, res) {
  const { id } = req.params;
  const { content, description } = req.body;

  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (String(repository.owner) !== String(req.userId)) {
      return res.status(403).json({ error: "Only the owner can update this repository." });
    }
    const blocking = getBlockingSlot(repository, req.userId);
    if (blocking) return sendLocked(res, blocking);

    if (content) repository.content.push(content);
    repository.description = description;

    const updatedRepository = await repository.save();

    res.json({
      message: "Repository updated successfully!",
      repository: updatedRepository,
    });
  } catch (err) {
    console.error("Error during updating repository : ", err.message);
    res.status(500).send("Server error");
  }
}

async function toggleVisibilityById(req, res) {
  const { id } = req.params;

  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (String(repository.owner) !== String(req.userId)) {
      return res.status(403).json({ error: "Only the owner can change visibility." });
    }

    repository.visibility = !repository.visibility;

    const updatedRepository = await repository.save();

    res.json({
      message: "Repository visibility toggled successfully!",
      repository: updatedRepository,
    });
  } catch (err) {
    console.error("Error during toggling visibility : ", err.message);
    res.status(500).send("Server error");
  }
}

async function deleteRepositoryById(req, res) {
  const { id } = req.params;
  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (String(repository.owner) !== String(req.userId)) {
      return res.status(403).json({ error: "Only the owner can delete this repository." });
    }
    const blocking = getBlockingSlot(repository, req.userId);
    if (blocking) return sendLocked(res, blocking);
    await Repository.findByIdAndDelete(id);

    res.json({ message: "Repository deleted successfully!" });
  } catch (err) {
    console.error("Error during deleting repository : ", err.message);
    res.status(500).send("Server error");
  }
}

async function lockSlot(req, res) {
  const { id } = req.params;
  const { label, purpose, durationMinutes = 30 } = req.body;

  try {
    const repository = await Repository.findById(id);
    if (!repository || !canViewRepo(repository, req.userId)) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (getOwnerId(repository) !== String(req.userId)) {
      return res
        .status(403)
        .json({ error: "Only the repository owner can lock slots." });
    }
    if (getActiveSlot(repository)) {
      return res.status(409).json({
        error:
          "Another slot is active right now. Release it or wait for it to expire before locking a new one.",
      });
    }

    const mins = clampDuration(durationMinutes);
    const expiresAt = new Date(Date.now() + mins * 60 * 1000);
    const holder = await User.findById(req.userId).select("username");

    repository.slots.push({
      label: (label || purpose || "Active Slot").trim(),
      purpose: purpose || "Focus Lock",
      durationMinutes: mins,
      lockedBy: holder?.username || "Owner",
      lockedById: req.userId,
      expiresAt,
    });

    const updated = await repository.save();
    res.status(201).json({ message: "Slot locked!", repository: updated });
  } catch (err) {
    console.error("Error locking slot:", err.message);
    res.status(500).send("Server error");
  }
}

async function releaseSlot(req, res) {
  const { id, slotId } = req.params;

  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (getOwnerId(repository) !== String(req.userId)) {
      return res.status(403).json({ error: "Only the owner can release slots." });
    }

    repository.slots = repository.slots.filter(
      (slot) => String(slot._id) !== String(slotId)
    );

    const updated = await repository.save();
    res.json({ message: "Slot released!", repository: updated });
  } catch (err) {
    console.error("Error releasing slot:", err.message);
    res.status(500).send("Server error");
  }
}

async function requestSlot(req, res) {
  const { id } = req.params;
  const { label = "", purpose = "Focus Lock", durationMinutes = 30, note = "" } = req.body;

  try {
    if (!SLOT_PURPOSES.includes(purpose)) {
      return res.status(400).json({ error: "Invalid slot purpose." });
    }

    const repository = await Repository.findById(id);
    if (!repository || !canViewRepo(repository, req.userId)) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (getOwnerId(repository) === String(req.userId)) {
      return res
        .status(400)
        .json({ error: "Owners can lock slots directly instead of requesting." });
    }

    const alreadyPending = repository.slotRequests.some(
      (r) => String(r.requester) === String(req.userId) && r.status === "pending"
    );
    if (alreadyPending) {
      return res
        .status(409)
        .json({ error: "You already have a pending request for this repository." });
    }

    const requester = await User.findById(req.userId).select("username");

    repository.slotRequests.push({
      requester: req.userId,
      requesterName: requester?.username || "Member",
      label: String(label).trim().slice(0, 120),
      purpose,
      durationMinutes: clampDuration(durationMinutes),
      note: String(note).trim().slice(0, 300),
    });

    await repository.save();
    const created = repository.slotRequests[repository.slotRequests.length - 1];
    res.status(201).json({ message: "Slot request sent!", request: created });
  } catch (err) {
    console.error("Error requesting slot:", err.message);
    res.status(500).send("Server error");
  }
}

async function decideSlotRequest(req, res) {
  const { id, requestId } = req.params;
  const { action } = req.body;

  try {
    if (!["approve", "decline"].includes(action)) {
      return res.status(400).json({ error: "Action must be approve or decline." });
    }

    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (getOwnerId(repository) !== String(req.userId)) {
      return res
        .status(403)
        .json({ error: "Only the repository owner can review slot requests." });
    }

    const request = repository.slotRequests.id(requestId);
    if (!request) {
      return res.status(404).json({ error: "Slot request not found!" });
    }
    if (request.status !== "pending") {
      return res.status(409).json({ error: "This request has already been decided." });
    }

    if (action === "approve") {
      // Slots start the moment they are booked, so any active slot would overlap
      const now = Date.now();
      const hasActiveSlot = repository.slots.some(
        (s) => new Date(s.expiresAt).getTime() > now
      );
      if (hasActiveSlot) {
        return res.status(409).json({
          error:
            "Another slot is active right now. Release it or wait for it to expire before approving.",
        });
      }

      repository.slots.push({
        label: request.label || request.purpose,
        purpose: request.purpose,
        durationMinutes: request.durationMinutes,
        lockedBy: request.requesterName,
        lockedById: request.requester,
        expiresAt: new Date(now + request.durationMinutes * 60 * 1000),
      });
      request.status = "approved";
    } else {
      request.status = "declined";
    }
    request.decidedAt = new Date();

    const updated = await repository.save();
    res.json({
      message: action === "approve" ? "Request approved!" : "Request declined.",
      repository: updated,
    });
  } catch (err) {
    console.error("Error deciding slot request:", err.message);
    res.status(500).send("Server error");
  }
}

async function getDashboardInbox(req, res) {
  try {
    const ownedRepos = await Repository.find({ owner: req.userId }).select(
      "name slotRequests pullRequests"
    );

    const repoNameById = new Map(
      ownedRepos.map((r) => [String(r._id), r.name])
    );

    const pendingRequests = [];
    const openPullRequests = [];
    for (const repo of ownedRepos) {
      for (const reqItem of repo.slotRequests || []) {
        if (reqItem.status !== "pending") continue;
        pendingRequests.push({
          _id: reqItem._id,
          repoId: repo._id,
          repoName: repo.name,
          requesterName: reqItem.requesterName,
          label: reqItem.label,
          purpose: reqItem.purpose,
          durationMinutes: reqItem.durationMinutes,
          note: reqItem.note,
          createdAt: reqItem.createdAt,
        });
      }
      for (const pr of repo.pullRequests || []) {
        if (pr.status !== "open") continue;
        openPullRequests.push({
          _id: pr._id,
          repoId: repo._id,
          repoName: repo.name,
          title: pr.title,
          description: pr.description,
          sourceBranch: pr.sourceBranch,
          targetBranch: pr.targetBranch,
          authorName: pr.authorName,
          status: pr.status,
          createdAt: pr.createdAt,
        });
      }
    }
    pendingRequests.sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );
    openPullRequests.sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    const ownedIds = ownedRepos.map((r) => r._id);
    const issues =
      ownedIds.length > 0
        ? await Issue.find({ repository: { $in: ownedIds } })
            .sort({ createdAt: -1 })
            .limit(10)
        : [];

    const recentIssues = issues.map((issue) => ({
      _id: issue._id,
      title: issue.title,
      description: issue.description,
      status: issue.status,
      repoId: issue.repository,
      repoName: repoNameById.get(String(issue.repository)) || "Repository",
      createdAt: issue.createdAt,
    }));

    res.json({ pendingRequests, openPullRequests, recentIssues });
  } catch (err) {
    console.error("Error loading dashboard inbox:", err.message);
    res.status(500).send("Server error");
  }
}

async function uploadFiles(req, res) {
  const { id } = req.params;
  const { files } = req.body;

  try {
    if (!Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: "No files provided." });
    }

    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (String(repository.owner) !== String(req.userId)) {
      return res.status(403).json({ error: "Only the owner can upload files." });
    }
    const blocking = getBlockingSlot(repository, req.userId);
    if (blocking) return sendLocked(res, blocking);

    for (const f of files) {
      if (!f?.name || typeof f.content !== "string") continue;
      repository.files.push({
        name: f.name,
        content: f.content,
        size: Number(f.size) || f.content.length,
        mimeType: f.mimeType || "text/plain",
      });
    }

    const author = await User.findById(req.userId).select("username");
    const names = files.map((f) => f?.name).filter(Boolean).slice(0, 3).join(", ");
    repository.commits.push({
      hash: makeCommitHash(),
      message: `Upload ${names || "files"}`,
      author: author?.username || "Owner",
      branch: "main",
      filesSnapshot: snapshotFiles(repository.files),
    });

    const updated = await repository.save();
    res.status(201).json({ message: "Files uploaded!", repository: updated });
  } catch (err) {
    console.error("Error uploading files:", err.message);
    res.status(500).send("Server error");
  }
}

async function deleteFile(req, res) {
  const { id, fileId } = req.params;

  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (String(repository.owner) !== String(req.userId)) {
      return res.status(403).json({ error: "Only the owner can delete files." });
    }
    const blocking = getBlockingSlot(repository, req.userId);
    if (blocking) return sendLocked(res, blocking);

    const removed = repository.files.find(
      (f) => String(f._id) === String(fileId)
    );
    repository.files = repository.files.filter(
      (f) => String(f._id) !== String(fileId)
    );

    const author = await User.findById(req.userId).select("username");
    repository.commits.push({
      hash: makeCommitHash(),
      message: `Delete ${removed?.name || "file"}`,
      author: author?.username || "Owner",
      branch: "main",
      filesSnapshot: snapshotFiles(repository.files),
    });

    const updated = await repository.save();
    res.json({ message: "File deleted!", repository: updated });
  } catch (err) {
    console.error("Error deleting file:", err.message);
    res.status(500).send("Server error");
  }
}

async function getSlotStatus(req, res) {
  const { id } = req.params;
  try {
    const repository = await Repository.findById(id).select(
      "name visibility owner slots"
    );
    if (!repository || !canViewRepo(repository, req.userId)) {
      return res.status(404).json({ error: "Repository not found!" });
    }

    const active = getActiveSlot(repository);
    const heldByYou = Boolean(
      active && req.userId && slotHolderId(repository, active) === String(req.userId)
    );

    // The slot holder may deploy during their own slot; everyone else waits
    res.json({
      repository: repository.name,
      locked: Boolean(active),
      heldByYou,
      canDeploy: !active || heldByYou,
      activeSlot: active
        ? {
            label: active.label,
            purpose: active.purpose,
            lockedBy: active.lockedBy,
            durationMinutes: active.durationMinutes,
            expiresAt: active.expiresAt,
          }
        : null,
    });
  } catch (err) {
    console.error("Error fetching slot status:", err.message);
    res.status(500).send("Server error");
  }
}

async function createCommit(req, res) {
  const { id } = req.params;
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const branch = typeof req.body?.branch === "string" && req.body.branch.trim()
    ? req.body.branch.trim().slice(0, 40)
    : "main";

  if (!message) {
    return res.status(400).json({ error: "Commit message is required." });
  }

  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (getOwnerId(repository) !== String(req.userId)) {
      return res
        .status(403)
        .json({ error: "Only the repository owner can create commits." });
    }
    const blocking = getBlockingSlot(repository, req.userId);
    if (blocking) return sendLocked(res, blocking);

    const author = await User.findById(req.userId).select("username");
    repository.commits.push({
      hash: makeCommitHash(),
      message: message.slice(0, 200),
      author: author?.username || "Owner",
      branch,
      filesSnapshot: snapshotFiles(repository.files),
    });

    const updated = await repository.save();
    res.status(201).json({
      message: "Commit created!",
      repository: updated,
    });
  } catch (err) {
    console.error("Error creating commit:", err.message);
    res.status(500).send("Server error");
  }
}

async function revertToCommit(req, res) {
  const { id, commitId } = req.params;
  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (getOwnerId(repository) !== String(req.userId)) {
      return res
        .status(403)
        .json({ error: "Only the repository owner can revert commits." });
    }
    const blocking = getBlockingSlot(repository, req.userId);
    if (blocking) return sendLocked(res, blocking);

    const target = repository.commits.id(commitId);
    if (!target) {
      return res.status(404).json({ error: "Commit not found!" });
    }

    repository.files = snapshotFiles(target.filesSnapshot);

    const author = await User.findById(req.userId).select("username");
    repository.commits.push({
      hash: makeCommitHash(),
      message: `Revert to ${target.hash} ("${target.message}")`,
      author: author?.username || "Owner",
      branch: target.branch || "main",
      filesSnapshot: snapshotFiles(repository.files),
    });

    const updated = await repository.save();
    res.json({ message: "Reverted to commit!", repository: updated });
  } catch (err) {
    console.error("Error reverting commit:", err.message);
    res.status(500).send("Server error");
  }
}

async function forkRepository(req, res) {
  const { id } = req.params;
  try {
    const source = await Repository.findById(id);
    if (!source || !canViewRepo(source, req.userId)) {
      return res.status(404).json({ error: "Repository not found!" });
    }

    const user = await User.findById(req.userId).select("username");
    const suffix = crypto.randomBytes(2).toString("hex");
    const forkName = `${source.name}-fork-${suffix}`;

    const forked = new Repository({
      name: forkName,
      description: source.description || `Fork of ${source.name}`,
      visibility: true,
      owner: req.userId,
      content: [...(source.content || [])],
      files: snapshotFiles(source.files),
      commits: [
        {
          hash: makeCommitHash(),
          message: `Forked from ${source.name}`,
          author: user?.username || "Owner",
          branch: "main",
          filesSnapshot: snapshotFiles(source.files),
        },
      ],
      forkedFrom: source._id,
    });

    await forked.save();
    source.forksCount = (source.forksCount || 0) + 1;
    await source.save();

    res.status(201).json({
      message: "Repository forked!",
      repositoryID: forked._id,
    });
  } catch (err) {
    console.error("Error forking repository:", err.message);
    res.status(500).send("Server error");
  }
}

async function createPullRequest(req, res) {
  const { id } = req.params;
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description =
    typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const sourceBranch =
    typeof req.body?.sourceBranch === "string" && req.body.sourceBranch.trim()
      ? req.body.sourceBranch.trim().slice(0, 40)
      : "feature";
  const targetBranch =
    typeof req.body?.targetBranch === "string" && req.body.targetBranch.trim()
      ? req.body.targetBranch.trim().slice(0, 40)
      : "main";

  if (!title) {
    return res.status(400).json({ error: "Pull request title is required." });
  }

  try {
    const repository = await Repository.findById(id);
    if (!repository || !canViewRepo(repository, req.userId)) {
      return res.status(404).json({ error: "Repository not found!" });
    }

    const author = await User.findById(req.userId).select("username");
    repository.pullRequests.push({
      title: title.slice(0, 150),
      description: description.slice(0, 1000),
      sourceBranch,
      targetBranch,
      author: req.userId,
      authorName: author?.username || "Member",
    });

    const updated = await repository.save();
    res.status(201).json({
      message: "Pull request opened!",
      repository: viewForUser(updated, req.userId),
    });
  } catch (err) {
    console.error("Error creating pull request:", err.message);
    res.status(500).send("Server error");
  }
}

async function decidePullRequest(req, res) {
  const { id, prId } = req.params;
  const { action } = req.body || {};

  if (!["merge", "close"].includes(action)) {
    return res.status(400).json({ error: "Action must be merge or close." });
  }

  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: "Repository not found!" });
    }
    if (getOwnerId(repository) !== String(req.userId)) {
      return res
        .status(403)
        .json({ error: "Only the repository owner can merge or close PRs." });
    }

    const pr = repository.pullRequests.id(prId);
    if (!pr) {
      return res.status(404).json({ error: "Pull request not found!" });
    }
    if (pr.status !== "open") {
      return res.status(409).json({ error: "Pull request is already closed." });
    }

    if (action === "merge") {
      const blocking = getBlockingSlot(repository, req.userId);
      if (blocking) return sendLocked(res, blocking);

      pr.status = "merged";
      pr.mergedAt = new Date();
      const owner = await User.findById(req.userId).select("username");
      repository.commits.push({
        hash: makeCommitHash(),
        message: `Merge PR: ${pr.title} (${pr.sourceBranch} -> ${pr.targetBranch})`,
        author: owner?.username || "Owner",
        branch: pr.targetBranch || "main",
        filesSnapshot: snapshotFiles(repository.files),
      });
    } else {
      pr.status = "closed";
    }

    const updated = await repository.save();
    res.json({
      message: action === "merge" ? "Pull request merged!" : "Pull request closed.",
      repository: updated,
    });
  } catch (err) {
    console.error("Error deciding pull request:", err.message);
    res.status(500).send("Server error");
  }
}

module.exports = {
  createRepository,
  getAllRepositories,
  fetchRepositoryById,
  fetchRepositoryByName,
  fetchRepositoriesForCurrentUser,
  updateRepositoryById,
  toggleVisibilityById,
  deleteRepositoryById,
  lockSlot,
  releaseSlot,
  requestSlot,
  decideSlotRequest,
  getDashboardInbox,
  uploadFiles,
  deleteFile,
  getSlotStatus,
  createCommit,
  revertToCommit,
  forkRepository,
  createPullRequest,
  decidePullRequest,
};
