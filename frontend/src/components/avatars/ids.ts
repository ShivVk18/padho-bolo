export type AvatarId = "lion" | "elephant" | "parrot" | "rabbit" | "monkey" | "cat";
export const AVATAR_IDS: AvatarId[] = ["lion", "elephant", "parrot", "rabbit", "monkey", "cat"];

export function isAvatarId(x: string): x is AvatarId {
  return (AVATAR_IDS as string[]).includes(x);
}
