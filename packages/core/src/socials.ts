/**
 * Where to find us and write to us. The day's images are posted on both pages each morning
 * (tools/share-render/post-social.ts). `icon` is a 24×24 outline drawn like Lucide's icons,
 * which no longer include brands.
 */
export const SOCIALS = [
  {
    name: "Instagram",
    url: "https://www.instagram.com/hukamnamaapp/",
    icon: "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zM16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37zM17.5 6.5h.01",
  },
  {
    name: "Facebook",
    url: "https://www.facebook.com/hukamnamaapp/",
    icon: "M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z",
  },
  {
    name: "Email",
    url: "mailto:hukamnama@beejaysoft.com",
    icon: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 7l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7",
  },
] as const;
