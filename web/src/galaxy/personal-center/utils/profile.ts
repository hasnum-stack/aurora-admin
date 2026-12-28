import type { Profile, ProfileInput } from '../types';

export function profileInput(profile: Profile): ProfileInput {
  const { name, email, phone, bio, avatar } = profile;
  return { name, email, phone, bio, avatar };
}
