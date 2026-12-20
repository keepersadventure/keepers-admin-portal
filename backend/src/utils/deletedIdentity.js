const DELETED_FIRST_NAME = 'Deleted';
const DELETED_LAST_NAME = 'Member';
const DELETED_DISPLAY_NAME = 'Deleted Member';

function isDeletedProfile(row) {
  if (!row) return false;
  return Boolean(
    row.deleted_at ||
      row.author_deleted_at ||
      row.seller_deleted_at ||
      row.peer_deleted_at,
  );
}

function deletedDisplayName() {
  return DELETED_DISPLAY_NAME;
}

function anonymizedAuthor(id) {
  return {
    id: id || null,
    firstName: DELETED_FIRST_NAME,
    lastName: DELETED_LAST_NAME,
    username: null,
    avatarUrl: null,
    deleted: true,
  };
}

function anonymizedSender(id) {
  return {
    id: id || null,
    name: DELETED_DISPLAY_NAME,
    avatar: null,
    isAdmin: false,
    deleted: true,
  };
}

function anonymizedSeller(id) {
  return {
    id: id || null,
    firstName: DELETED_FIRST_NAME,
    lastName: DELETED_LAST_NAME,
    displayName: DELETED_DISPLAY_NAME,
    username: null,
    avatarUrl: null,
    membershipLabel: null,
    memberSince: null,
    membershipNumber: null,
    deleted: true,
  };
}

function scrubbedEmail(memberId) {
  return `deleted+${memberId}@keepers.invalid`;
}

function scrubbedUsername(memberId) {
  return `deleted_${String(memberId).slice(0, 8)}`;
}

module.exports = {
  DELETED_FIRST_NAME,
  DELETED_LAST_NAME,
  DELETED_DISPLAY_NAME,
  isDeletedProfile,
  deletedDisplayName,
  anonymizedAuthor,
  anonymizedSender,
  anonymizedSeller,
  scrubbedEmail,
  scrubbedUsername,
};
