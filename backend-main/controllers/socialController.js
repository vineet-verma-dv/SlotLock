const mongoose = require("mongoose");
const User = require("../models/userModel");
const Repository = require("../models/repoModel");
const Message = require("../models/messageModel");

async function getSocialStatus(req, res) {
  const { targetUserId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }

  try {
    const [me, target, publicRepoCount] = await Promise.all([
      User.findById(req.userId).select("connections connectionRequests"),
      User.findById(targetUserId).select("username connections connectionRequests createdAt"),
      Repository.countDocuments({
        owner: targetUserId,
        visibility: { $ne: false },
      }),
    ]);

    if (!target) {
      return res.status(404).json({ error: "User not found." });
    }

    let status = "none";
    if (String(req.userId) === String(targetUserId)) {
      status = "self";
    } else if (
      (me?.connections || []).some((id) => String(id) === String(targetUserId))
    ) {
      status = "connected";
    } else if (
      (target.connectionRequests || []).some(
        (r) => String(r.from) === String(req.userId)
      )
    ) {
      status = "pending_sent";
    } else if (
      (me?.connectionRequests || []).some(
        (r) => String(r.from) === String(targetUserId)
      )
    ) {
      status = "pending_received";
    }

    res.json({
      status,
      user: {
        _id: target._id,
        username: target.username,
        createdAt: target.createdAt,
        connectionCount: (target.connections || []).length,
        publicRepoCount,
      },
    });
  } catch (err) {
    console.error("Error getting social status:", err.message);
    res.status(500).send("Server error");
  }
}

async function sendConnectionRequest(req, res) {
  const { targetUserId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }
  if (String(req.userId) === String(targetUserId)) {
    return res.status(400).json({ error: "You cannot connect with yourself." });
  }

  try {
    const [me, target] = await Promise.all([
      User.findById(req.userId),
      User.findById(targetUserId),
    ]);
    if (!me || !target) {
      return res.status(404).json({ error: "User not found." });
    }

    const alreadyConnected = (me.connections || []).some(
      (id) => String(id) === String(targetUserId)
    );
    if (alreadyConnected) {
      return res.json({ status: "connected", message: "Already connected." });
    }

    // If the target already sent a request to me, auto-accept both sides
    const incomingIdx = (me.connectionRequests || []).findIndex(
      (r) => String(r.from) === String(targetUserId)
    );
    if (incomingIdx !== -1) {
      me.connectionRequests.splice(incomingIdx, 1);
      me.connections.addToSet(targetUserId);
      target.connections.addToSet(req.userId);
      await Promise.all([me.save(), target.save()]);
      return res.json({ status: "connected", message: "Connection accepted!" });
    }

    const alreadySent = (target.connectionRequests || []).some(
      (r) => String(r.from) === String(req.userId)
    );
    if (alreadySent) {
      return res.json({ status: "pending_sent", message: "Request already sent." });
    }

    target.connectionRequests.push({
      from: req.userId,
      fromUsername: me.username || "Member",
    });
    await target.save();

    res.status(201).json({ status: "pending_sent", message: "Connect request sent!" });
  } catch (err) {
    console.error("Error sending connect request:", err.message);
    res.status(500).send("Server error");
  }
}

async function acceptConnectionRequest(req, res) {
  const { fromUserId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(fromUserId)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }

  try {
    const [me, sender] = await Promise.all([
      User.findById(req.userId),
      User.findById(fromUserId),
    ]);
    if (!me || !sender) {
      return res.status(404).json({ error: "User not found." });
    }

    const beforeLen = (me.connectionRequests || []).length;
    me.connectionRequests = (me.connectionRequests || []).filter(
      (r) => String(r.from) !== String(fromUserId)
    );
    if (me.connectionRequests.length === beforeLen) {
      return res.status(404).json({ error: "No pending request from this user." });
    }

    me.connections.addToSet(fromUserId);
    sender.connections.addToSet(req.userId);
    await Promise.all([me.save(), sender.save()]);

    res.json({ status: "connected", message: "Connection accepted!" });
  } catch (err) {
    console.error("Error accepting connect request:", err.message);
    res.status(500).send("Server error");
  }
}

async function declineConnectionRequest(req, res) {
  const { fromUserId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(fromUserId)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }

  try {
    const me = await User.findById(req.userId);
    if (!me) {
      return res.status(404).json({ error: "User not found." });
    }

    me.connectionRequests = (me.connectionRequests || []).filter(
      (r) => String(r.from) !== String(fromUserId)
    );
    await me.save();

    res.json({ status: "none", message: "Connection request declined." });
  } catch (err) {
    console.error("Error declining connect request:", err.message);
    res.status(500).send("Server error");
  }
}

async function getMySocialRequests(req, res) {
  try {
    const me = await User.findById(req.userId)
      .select("connections connectionRequests")
      .populate("connections", "username");

    if (!me) {
      return res.status(404).json({ error: "User not found." });
    }

    res.json({
      connectionRequests: me.connectionRequests || [],
      connections: me.connections || [],
    });
  } catch (err) {
    console.error("Error fetching social requests:", err.message);
    res.status(500).send("Server error");
  }
}

async function getConversations(req, res) {
  try {
    const messages = await Message.find({
      $or: [{ sender: req.userId }, { recipient: req.userId }],
    })
      .sort({ createdAt: -1 })
      .populate("sender", "username")
      .populate("recipient", "username");

    const seen = new Map();
    for (const msg of messages) {
      const isSender = String(msg.sender?._id) === String(req.userId);
      const other = isSender ? msg.recipient : msg.sender;
      if (!other?._id) continue;
      const key = String(other._id);
      if (!seen.has(key)) {
        seen.set(key, {
          userId: other._id,
          username: other.username,
          lastMessage: msg.text,
          lastAt: msg.createdAt,
        });
      }
    }

    res.json({ conversations: Array.from(seen.values()) });
  } catch (err) {
    console.error("Error fetching conversations:", err.message);
    res.status(500).send("Server error");
  }
}

async function getMessagesWithUser(req, res) {
  const { otherUserId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(otherUserId)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }

  try {
    const [other, messages] = await Promise.all([
      User.findById(otherUserId).select("username"),
      Message.find({
        $or: [
          { sender: req.userId, recipient: otherUserId },
          { sender: otherUserId, recipient: req.userId },
        ],
      }).sort({ createdAt: 1 }),
    ]);

    if (!other) {
      return res.status(404).json({ error: "User not found." });
    }

    res.json({
      otherUser: { _id: other._id, username: other.username },
      messages,
    });
  } catch (err) {
    console.error("Error fetching messages:", err.message);
    res.status(500).send("Server error");
  }
}

async function sendDirectMessage(req, res) {
  const { otherUserId } = req.params;
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";

  if (!mongoose.Types.ObjectId.isValid(otherUserId)) {
    return res.status(400).json({ error: "Invalid user ID." });
  }
  if (String(req.userId) === String(otherUserId)) {
    return res.status(400).json({ error: "You cannot message yourself." });
  }
  if (!text) {
    return res.status(400).json({ error: "Message text is required." });
  }

  try {
    const recipient = await User.exists({ _id: otherUserId });
    if (!recipient) {
      return res.status(404).json({ error: "User not found." });
    }

    const msg = new Message({
      sender: req.userId,
      recipient: otherUserId,
      text: text.slice(0, 2000),
    });
    await msg.save();

    res.status(201).json({ message: msg });
  } catch (err) {
    console.error("Error sending DM:", err.message);
    res.status(500).send("Server error");
  }
}

module.exports = {
  getSocialStatus,
  sendConnectionRequest,
  acceptConnectionRequest,
  declineConnectionRequest,
  getMySocialRequests,
  getConversations,
  getMessagesWithUser,
  sendDirectMessage,
};
