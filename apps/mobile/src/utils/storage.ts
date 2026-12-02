/**
 * Everything this phone remembers, in one MMKV instance.
 *
 * No sign-in in v1, so this is the only place a person's choices live. MMKV
 * rather than AsyncStorage because it reads synchronously: the first frame is
 * already in the chosen theme and text size, never the default and then a jump.
 */
import { createMMKV } from "react-native-mmkv";

// v4 is a factory over nitro-modules; `new MMKV()` was the v3 API.
export const mmkv = createMMKV({ id: "dailyhukamnama" });
