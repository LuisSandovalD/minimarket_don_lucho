export type MobileUser = {
  id: string;
  name: string;
  email: string;
  imageUrl?: string | null;
  roles: string[];
  permissions: string[];
};

export type MobileSession = {
  token: string;
  expiresAt: string;
  user: MobileUser;
};

export type StoredRow = Record<string, unknown> & { id: string };

export type SyncState = {
  lastSyncAt?: string;
  cursor: string;
  pending: number;
  error?: string;
};
