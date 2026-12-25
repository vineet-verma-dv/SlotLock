const mongoose = require("mongoose");
const { Schema } = mongoose;

const RepositorySchema = new Schema(
  {
    name: {
    type: String,
    required: true,
    unique: true,
  },
  description: {
    type: String,
  },
    content: [
      {
        type: String,
      },
    ],
    files: [
      {
        name: { type: String, required: true },
        content: { type: String, required: true },
        size: { type: Number, default: 0 },
        mimeType: { type: String, default: "text/plain" },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
  visibility: {
    type: Boolean,
  },
  owner: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
    issues: [
      {
        type: Schema.Types.ObjectId,
        ref: "Issue",
      },
    ],
    slots: [
      {
        label: { type: String, required: true },
        purpose: {
          type: String,
          enum: ["Deploy Window", "Code Review", "Pair Programming", "Focus Lock"],
          default: "Focus Lock",
        },
        durationMinutes: { type: Number, default: 30 },
        lockedBy: { type: String, default: "Member" },
        lockedById: { type: Schema.Types.ObjectId, ref: "User" },
        expiresAt: { type: Date, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    slotRequests: [
      {
        requester: { type: Schema.Types.ObjectId, ref: "User", required: true },
        requesterName: { type: String, default: "Member" },
        label: { type: String, default: "" },
        purpose: {
          type: String,
          enum: ["Deploy Window", "Code Review", "Pair Programming", "Focus Lock"],
          default: "Focus Lock",
        },
        durationMinutes: { type: Number, default: 30 },
        note: { type: String, default: "" },
        status: {
          type: String,
          enum: ["pending", "approved", "declined"],
          default: "pending",
        },
        createdAt: { type: Date, default: Date.now },
        decidedAt: { type: Date },
      },
    ],
    commits: [
      {
        hash: { type: String, required: true },
        message: { type: String, required: true },
        author: { type: String, default: "Owner" },
        branch: { type: String, default: "main" },
        filesSnapshot: [
          {
            name: { type: String, required: true },
            content: { type: String, required: true },
            size: { type: Number, default: 0 },
            mimeType: { type: String, default: "text/plain" },
          },
        ],
        createdAt: { type: Date, default: Date.now },
      },
    ],
    forkedFrom: {
      type: Schema.Types.ObjectId,
      ref: "Repository",
      default: null,
    },
    forksCount: {
      type: Number,
      default: 0,
    },
    pullRequests: [
      {
        title: { type: String, required: true },
        description: { type: String, default: "" },
        sourceBranch: { type: String, default: "feature" },
        targetBranch: { type: String, default: "main" },
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
        authorName: { type: String, default: "Member" },
        status: {
          type: String,
          enum: ["open", "merged", "closed"],
          default: "open",
        },
        createdAt: { type: Date, default: Date.now },
        mergedAt: { type: Date },
      },
    ],
  },
  { timestamps: true }
);

const Repository = mongoose.model("Repository", RepositorySchema);
module.exports = Repository;
