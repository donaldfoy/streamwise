import AsyncStorage from "@react-native-async-storage/async-storage";

const FRIENDS_KEY = "streamwise_friends";

export interface Friend {
  code: string;
  displayName: string;
  matchPercent: number;
  lastCompared: string;
  recommendations: FriendRec[];
}

export interface FriendRec {
  id: number;
  title: string;
  poster: string | null;
  mediaType: string;
  rating: number;
}

export async function getFriends(): Promise<Friend[]> {
  try {
    const raw = await AsyncStorage.getItem(FRIENDS_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function saveFriend(friend: Friend): Promise<void> {
  const friends = await getFriends();
  const idx = friends.findIndex((f) => f.code === friend.code);
  if (idx >= 0) {
    friends[idx] = friend;
  } else {
    friends.push(friend);
  }
  await AsyncStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
}

export async function removeFriend(code: string): Promise<void> {
  const friends = await getFriends();
  const filtered = friends.filter((f) => f.code !== code);
  await AsyncStorage.setItem(FRIENDS_KEY, JSON.stringify(filtered));
}
