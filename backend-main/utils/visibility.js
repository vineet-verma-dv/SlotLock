// Visibility rules shared by repository, star, and issue endpoints.
// A repository is public unless visibility is explicitly false
// (older documents may have no visibility field at all).

function isPublicRepo(repo) {
  return repo.visibility !== false;
}

function getOwnerId(repo) {
  const owner = repo.owner;
  if (!owner) return null;
  return String(owner._id ?? owner);
}

function canViewRepo(repo, viewerId) {
  if (!repo) return false;
  if (isPublicRepo(repo)) return true;
  return Boolean(viewerId) && getOwnerId(repo) === String(viewerId);
}

// Mongo filter equivalent of canViewRepo for list queries
function visibleRepoFilter(viewerId) {
  const publicClause = { visibility: { $ne: false } };
  if (!viewerId) return publicClause;
  return { $or: [publicClause, { owner: viewerId }] };
}

module.exports = { isPublicRepo, getOwnerId, canViewRepo, visibleRepoFilter };
