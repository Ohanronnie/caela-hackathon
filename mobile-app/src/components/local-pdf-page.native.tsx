import Pdf from "react-native-pdf";
import { View } from "react-native";

export function LocalPdfPage({
  uri,
  page,
  onError,
}: {
  uri: string;
  page: number;
  onError: () => void;
}) {
  return (
    <View pointerEvents="none" style={{ flex: 1 }}>
      <Pdf
        source={{ uri }}
        page={page}
        singlePage
        scrollEnabled={false}
        fitPolicy={2}
        onError={onError}
        style={{ flex: 1, backgroundColor: "white" }}
      />
    </View>
  );
}
