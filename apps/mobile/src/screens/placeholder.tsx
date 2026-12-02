/** A tab that has its place in the app but not its screen yet. */
import { ScrollView, Text, View } from "react-native";

export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="flex-1"
    >
      <View className="flex-1 items-center justify-center gap-2 px-8">
        <Text className="text-2xl font-semibold text-foreground">{title}</Text>
        <Text className="text-center text-base text-muted-foreground">{note}</Text>
      </View>
    </ScrollView>
  );
}
