/** Share: the phone's own share sheet, with the Gurbani and a link, as on the website. */
import { shareContent, SITE, type Day, type DaySearch } from "@dh/core";
import { Share } from "react-native";

/** A day, or one line of it when `verse` is given; `search` is what the link opens at. */
export function share(day: Day, search?: DaySearch, verse?: number) {
  const { text, url } = shareContent(day, search, verse);
  void Share.share({ message: `${text}\n\n${url}` });
}

/** A random shabad, which has no date and no page of its own to link to. */
export function shareShabad(day: Day, verse?: number) {
  const { title, text } = shareContent(day, {}, verse);
  const source = `Sri Guru Granth Sahib Ji · Ang ${day.shabad.ang}`;
  void Share.share({ message: `${text.replace(title, source)}\n\n${SITE}` });
}
