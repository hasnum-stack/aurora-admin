export type ProfileInput = {
  name: string;
  email: string;
  phone: string;
  bio: string;
  avatar: string;
};

export type Profile = ProfileInput & {
  notifications: boolean;
  username: string;
  department: string;
  jobTitle: string;
  roleNames: string[];
  joinedAt: string | null;
};

export type LoginRecord = {
  id: number;
  loggedAt: string;
  userAgent: string;
};

export type PasswordInput = { currentPassword: string; newPassword: string };
